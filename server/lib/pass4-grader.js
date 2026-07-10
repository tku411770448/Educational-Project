// server/lib/pass4-grader.js
//
// Sprint B1-Grade Pass 4 (Grading) — code 端比對 + 給分(感知/判斷分離的判斷側)
// 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md §2.3 + §3.2 + §5
//
// 共用 module 核心 — driver / route 都呼這支(pure function, 同 input 同 output)
//
// 設計鎖點(對齊 v0.3):
// - 完全 deterministic, 無 AI 介入(判斷層)
// - Step 1: per-pos verdict(type=unknown 旁路 / expected=null 旁路 / student_raw=null 旁路 / else compare)
// - **Step 1.5 NEW v0.3 (F2 輔助 = G9)**: 對 Step 1 已判定的 pos, 若 transcription_notes 含 PASS4_HEDGE_KEYWORDS → 強制 verdict='needs_human' (對齊 §2.3 + §0.3 false positive 防護)
// - **Step 1.6 NEW v0.3 (F2 主修)**: sorting sub_q 偵測 (純結構, **不綁 per_unit_type** — 因 s2 Q4 是 '格' 卻是 sorting, Finding E 主要威脅; 純結構 isSorting = type=fill_blank AND ≥3 pos AND every pos.kind=number AND every expected single-digit 1-9 AND {expected.value} == {1..N}) + 內部任一 ambiguous → 整 sub_q cascade needs_human
// - Step 2: per-sub_q aggregate(per_unit_type='格' / '小題' / null 三分流;'小題' 混合才 needs_human, 對齊 lock-point #6)
// - normalize 3 條從最小開始:trim / 全形數字+標點 → 半形 / 整數 leading zero 去除
// - **v0.3 F1=1c**: compareCheckbox 加 ○/× alias + ambiguous fallthrough → needs_human (不判 incorrect, 對齊 §5.1 #4 + §0.3 false negative 防護)
// - normalize 不確定 → needs_human + ambiguous_match flag(對齊 §0.3 非對稱保守)
// - G4 / G5 / G6b code-side sanity throw(錯=bug, 不 retry)
// - flag detail 帶 upstream_pass2_reason(lock-point #5)
// - grader_version: 'grader-v0.3' (v0.4 spec; v0.3 Phase D 是 'grader-v0.2')
//
// v0.3 → v0.4 新增(2026-06-27 matching 題型管線 §10 第 5 步;對齊 docs/SPEC_matching_pipeline.md §5):
// - compareMatching(expected, studentRaw):
//   * 一對一: expected.target string === studentRaw → correct / 不等 → incorrect
//   * 多對 edge case: expected.targets array → needs_human + reason='ambiguous_match'
//     (對齊 SPEC §3「本期只 flag,不保證準」+ §0.3 非對稱保守;不展開保證)
// - gradePos() 旁路 3 (student_raw=null) 對 kind="match_from" 升級 reason:
//   * AI 標 illegible 或 other → reason='matching_line_ambiguous'(對齊 SPEC §5 (B):畫線追蹤不明)
//   * AI 標 blank → 維持 verdict='blank'(對齊 SPEC §5 (D):未作答)
// - gradePos() compare 階段加 expected.mode='matching' 分支
// - 移除「matching → unknown → 一律 needs_human」舊 fallback(本 commit 起 type='matching' 不再走 sq.type==='unknown' 旁路 1;sub_q.type='matching' 由 compare path 處理)
// - precondition 額外驗:matching ↔ match_from 強對應(Pass 2 validate.js C4 已驗;此處 sanity throw 以防呼錯)

import { PASS4_COMPARATOR_FLAG_REASON_SET, PASS4_POS_VERDICT_SET, PASS4_SUB_Q_VERDICT_SET, PASS4_HEDGE_KEYWORDS, findKeywordHit } from './pass4-grading-validate.js';
import { hasFullC1cEndorsement } from './pass1-validate.js';

// ============================================================================
// Normalize(從最小開始 3 條, baseline)
// ============================================================================

const FULLWIDTH_PUNCT_MAP = {
  '，': ',', '。': '.', '！': '!', '？': '?', '：': ':', '；': ';',
  '（': '(', '）': ')', '「': '"', '」': '"', '『': '"', '』': '"',
};

/**
 * normalize 學生原始字串(從最小開始 3 條, baseline)
 *  1) trim leading + trailing whitespace
 *  2) 全形數字 → 半形 + 全形基本標點 → 半形
 *  3) 純整數字串去 leading zero(如 "05" → "5";但 "0" 不動;非純數字不動)
 * 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md §5.1
 *
 * @param {string|null|undefined} s
 * @returns {string|null} normalized;input null/undefined → null
 */
export function normalizeRaw(s) {
  if (s === null || s === undefined) return null;
  let r = String(s);
  // 1) trim
  r = r.trim();
  // 2) 全形數字 → 半形
  r = r.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  // 全形基本標點 → 半形(explicit map, 不碰中文)
  for (const [f, h] of Object.entries(FULLWIDTH_PUNCT_MAP)) {
    r = r.split(f).join(h);
  }
  // 3) leading zero(純整數字串才動)
  if (/^0\d+$/.test(r)) {
    r = r.replace(/^0+(\d+)$/, '$1');
  }
  return r;
}

// ============================================================================
// 3 種 comparator 函式(per-pos level)
// ============================================================================

/**
 * @returns {{ matched: 'correct'|'incorrect', notes: string }}
 */
function compareExact(expected, studentRaw) {
  const normExp = normalizeRaw(expected.value);
  const normStu = normalizeRaw(studentRaw);
  if (normStu === normExp) {
    return { matched: 'correct', notes: `exact: norm('${studentRaw}') == norm('${expected.value}')` };
  }
  return { matched: 'incorrect', notes: `exact: norm('${studentRaw}')='${normStu}' != norm('${expected.value}')='${normExp}'` };
}

function compareAcceptable(expected, studentRaw) {
  const normStu = normalizeRaw(studentRaw);
  const normValues = (expected.values || []).map(normalizeRaw);
  if (normValues.includes(normStu)) {
    return { matched: 'correct', notes: `acceptable: norm('${studentRaw}')='${normStu}' ∈ ${JSON.stringify(normValues)}` };
  }
  return { matched: 'incorrect', notes: `acceptable: norm('${studentRaw}')='${normStu}' ∉ ${JSON.stringify(normValues)}` };
}

// v0.3 F1=1c: 最小 alias 集 + ambiguous fallthrough → needs_human (對齊 spec v0.3 §5.1 #4)
// '○' (U+25CB whole-circle) / '〇' (U+3007 ideographic-circle) 都接受 = checked (台灣國小慣例)
// 全形 '×' (U+00D7) / '╳' (U+2573 box-drawing) 接受 = unchecked
// 不擴大涵蓋(如 '對/錯'、'正/反') — 對齊 F1 否決 1b 大涵蓋擴張
const CHECKED_ALIASES = ['checked', '✓', 'v', 'yes', 'y', '已勾', '○', '〇'];
const UNCHECKED_ALIASES = ['unchecked', '✗', 'x', 'no', 'n', '未勾', '×', '╳'];

function compareCheckbox(expected, studentRaw) {
  // Pass 2 checkbox schema: expected.expected ∈ {'checked', 'unchecked'}
  const rawStr = String(studentRaw || '').trim();
  const normStu = rawStr.toLowerCase();
  let studentState;
  if (CHECKED_ALIASES.map(a => a.toLowerCase()).includes(normStu)) {
    studentState = 'checked';
  } else if (UNCHECKED_ALIASES.map(a => a.toLowerCase()).includes(normStu)) {
    studentState = 'unchecked';
  } else {
    // v0.3 F1=1c: ambiguous fallthrough → needs_human (不判 incorrect, 對齊 spec v0.3 §0.3 false negative 防護)
    // Phase J 跨 stu 11/24 (45.8%) Q3 false negative 都從這條 fallthrough 漏出來 (v0.2 之前是 incorrect)
    return {
      matched: 'needs_human',
      reason: 'ambiguous_match',
      notes: `checkbox: ambiguous state from raw='${studentRaw}' (不在 v0.3 alias 集); v0.3 改 needs_human 不判 incorrect (對齊 §0.3 v0.3 非對稱保守 false negative 防護)`,
    };
  }
  const expectedState = expected.expected;  // Pass 2 schema 是 expected.expected
  if (studentState === expectedState) {
    return { matched: 'correct', notes: `checkbox: ${studentState} == expected ${expectedState}` };
  }
  return { matched: 'incorrect', notes: `checkbox: ${studentState} != expected ${expectedState}` };
}

/**
 * v0.4 (matching pipeline §10 第 5 步) compareMatching: 比對 student_raw (label) 與 expected.target / expected.targets
 *
 * Pass 2 matching expected schema (對齊 docs/SPEC_matching_pipeline.md §3):
 *   { mode: 'matching', target: '<label>' }                ← 一對一(預設)
 *   { mode: 'matching', targets: ['<L1>', '<L2>', ...] }   ← 多對 edge case(本期只 flag,不保證準)
 *
 * student_raw 預期是 right_options.label string(由 Pass 4 prompt §2.2 (i) 指示 AI 必須輸出 label;
 * AI 線追不清時應 student_raw=null,不會走到這支 compareMatching)
 *
 * 設計鎖點(對齊 SPEC §5 + §0.3 非對稱保守):
 * - 一對一 target 路徑:string equality(label 已經是 normalize 過的 ABCD,不再過 normalizeRaw,避免動到 label)
 * - 多對 targets 路徑:本期不展開保證 → needs_human + reason='ambiguous_match'(對齊 SPEC §3 「本期只 flag」)
 * - 缺 target / 缺 targets / 兩者都有 → 不該發生(Pass 2 validate.js C4 已驗);此處保守 needs_human
 *
 * @returns {{ matched: 'correct'|'incorrect'|'needs_human', reason?: string, notes: string }}
 */
function compareMatching(expected, studentRaw) {
  const stu = String(studentRaw || '').trim();
  if (typeof expected.target === 'string') {
    // 一對一
    if (stu === expected.target) {
      return { matched: 'correct', notes: `matching: student_raw='${stu}' == expected.target='${expected.target}'` };
    }
    return { matched: 'incorrect', notes: `matching: student_raw='${stu}' != expected.target='${expected.target}'` };
  }
  if (Array.isArray(expected.targets)) {
    // 多對 edge case:本期不展開保證(對齊 SPEC §3「本期只 flag」+ §0.3 非對稱保守)
    return {
      matched: 'needs_human',
      reason: 'ambiguous_match',
      notes: `matching: expected.targets=${JSON.stringify(expected.targets)} 多對 edge case 本期不保證準,student_raw='${stu}' → needs_human (對齊 SPEC §3 + §0.3 v0.3 非對稱保守)`,
    };
  }
  // Pass 2 validate.js C4 已擋,理論上走不到;保守處理
  return {
    matched: 'needs_human',
    reason: 'ambiguous_match',
    notes: `matching: expected 缺 target 也缺 targets (Pass 2 validate 漏抓?) — 保守 needs_human`,
  };
}

// ============================================================================
// 從 Pass 2 結果建 expected map + flag map
// ============================================================================

/**
 * @returns {{ expectedMap: Map<pos_id, expectedObj|null>, pass2FlagMap: Map<pos_id, flagObj> }}
 */
function buildPass2Maps(pass2Result) {
  const expectedMap = new Map();
  const pass2FlagMap = new Map();
  const bigQs = pass2Result?.structure?.big_questions || [];
  for (const bq of bigQs) {
    for (const sq of bq.sub_questions || []) {
      for (const pos of sq.answer_positions || []) {
        expectedMap.set(pos.pos_id, pos.expected || null);
      }
    }
  }
  // 帶 Pass 2 原 flag(lock-point #5: expected=null 時 grading flag 帶 upstream)
  const flagged = pass2Result?.extraction_notes?.flagged_positions || [];
  for (const f of flagged) {
    if (f.pos_id) pass2FlagMap.set(f.pos_id, f);
  }
  return { expectedMap, pass2FlagMap };
}

// ============================================================================
// 從 Pass 1 結構建 blueprint map(pos_id → metadata 含 sub_q.type / scoring 等)
// ============================================================================

function buildBlueprintMaps(pass1Structure) {
  // posMeta: pos_id → { pos, sq, bq }
  // bigQs: 直接 array
  const posMeta = new Map();
  const bigQs = pass1Structure?.structure?.big_questions || [];
  for (const bq of bigQs) {
    for (const sq of bq.sub_questions || []) {
      for (const pos of sq.answer_positions || []) {
        posMeta.set(pos.pos_id, { pos, sq, bq });
      }
    }
  }
  return { posMeta, bigQs };
}

// ============================================================================
// Step 1: per-pos verdict
// ============================================================================

/**
 * @returns {{
 *   pos_id, sub_q_id, big_q_id, page_number,
 *   expected_mode, expected_repr, student_raw, student_raw_normalized,
 *   verdict, points_awarded, comparator_path, comparator_notes,
 *   flag: null | {scope, pos_id, sub_q_id, reason, detail, upstream_pass2_reason}
 * }}
 *
 * 注意: points_awarded 此 step 暫填 null;Step 2 / aggregate 階段才設定最終值
 *        (per_unit_type='格' → step 2 後設;'小題' → 永 null(在 sub_q 級);null type → step 2 後設)
 */
function gradePos(transcriptionEntry, blueprintMeta, expected, pass2Flag) {
  const { pos, sq, bq } = blueprintMeta;
  const base = {
    pos_id: transcriptionEntry.pos_id,
    sub_q_id: transcriptionEntry.sub_q_id,
    big_q_id: transcriptionEntry.big_q_id,
    page_number: transcriptionEntry.page_number,
    expected_mode: expected ? expected.mode : null,
    expected_repr: expected ? exprRepr(expected) : null,
    student_raw: transcriptionEntry.student_raw,
    student_raw_normalized: null,
    points_awarded: null,
    flag: null,
  };

  // ---- 旁路 1: type=unknown(圖標記題)----
  if (sq.type === 'unknown') {
    return {
      ...base,
      verdict: 'needs_human',
      comparator_path: 'image_marking',
      comparator_notes: 'sub_q.type=unknown(圖標記題), 本 pass 不批改',
      flag: {
        scope: 'pos',
        pos_id: pos.pos_id,
        sub_q_id: sq.sub_q_id,
        reason: 'image_marking_out_of_scope',
        detail: `sub_q.type=unknown(blueprint sub_q='${sq.sub_q_id}'); 留 Sprint C 圖標記能力`,
        upstream_pass2_reason: null,
      },
    };
  }

  // ---- 旁路 2: expected=null(Pass 2 標 missing/blank/illegible/...)----
  if (expected === null || expected === undefined) {
    const upstream = pass2Flag ? pass2Flag.reason : null;
    return {
      ...base,
      verdict: 'needs_human',
      comparator_path: 'expected_missing',
      comparator_notes: `Pass 2 expected=null${upstream ? `(upstream reason: ${upstream})` : '(無 upstream flag, 可能 Pass 2 未跑)'}`,
      flag: {
        scope: 'pos',
        pos_id: pos.pos_id,
        sub_q_id: sq.sub_q_id,
        reason: 'expected_missing',
        detail: `Pass 2 expected=null, 無標準答案可比對${upstream ? `; Pass 2 原 flag reason: ${upstream}` : ''}`,
        upstream_pass2_reason: upstream,
      },
    };
  }

  // ---- 旁路 3: student_raw=null(AI 轉錄為 null)----
  if (transcriptionEntry.student_raw === null) {
    // 依 AI flag 區分 blank vs needs_human(若無 AI flag, 保守 needs_human)
    // (G6a 已驗 student_raw=null 必有 AI flag, 走到這應該有 flag,但若無也不 crash)
    // 注意: AI flag 在 transcription extraction_notes,不在 entry 內;此處由 caller 傳 flag map 進來?
    //       為簡化,從 transcriptionEntry 加 _aiFlag (caller side 注入,gradeWithBlueprint 內處理)
    const aiFlag = transcriptionEntry._aiFlag || null;
    const aiReason = aiFlag ? aiFlag.reason : null;

    if (aiReason === 'blank') {
      return {
        ...base,
        verdict: 'blank',
        comparator_path: 'blank',
        comparator_notes: `AI 自報 blank(學生空白)`,
        flag: {
          scope: 'pos',
          pos_id: pos.pos_id,
          sub_q_id: sq.sub_q_id,
          reason: 'blank',
          detail: `AI 標 blank: ${aiFlag.detail || ''}`,
          upstream_pass2_reason: null,
        },
      };
    }
    // illegible / unknown_type / image_marking_out_of_scope / other / 無 flag → needs_human
    // v0.4 matching pipeline §5 (B):match_from pos 的 illegible / other / 無 flag 升級成 matching_line_ambiguous
    // (對齊 SPEC §5 (B):畫線追蹤不明 → reason 'matching_line_ambiguous';比起泛用 illegible 更具體)
    let upgradedReason;
    if (pos.kind === 'match_from' && aiReason !== 'image_marking_out_of_scope') {
      upgradedReason = 'matching_line_ambiguous';
    } else if (aiReason === 'illegible') {
      upgradedReason = 'illegible';
    } else if (aiReason === 'image_marking_out_of_scope') {
      upgradedReason = 'image_marking_out_of_scope';
    } else {
      upgradedReason = 'other';
    }
    return {
      ...base,
      verdict: 'needs_human',
      comparator_path: pos.kind === 'match_from' && upgradedReason === 'matching_line_ambiguous' ? 'matching_line_ambiguous' : 'needs_human',
      comparator_notes: pos.kind === 'match_from'
        ? `match_from pos: AI 自報 student_raw=null(reason=${aiReason || 'unknown'}), 升級成 matching_line_ambiguous(SPEC §5 (B):畫線追蹤不明 → needs_human, 絕不猜)`
        : `AI 自報 student_raw=null(reason=${aiReason || 'unknown'})`,
      flag: {
        scope: 'pos',
        pos_id: pos.pos_id,
        sub_q_id: sq.sub_q_id,
        reason: upgradedReason,
        detail: `AI 標 ${aiReason || 'unknown'}: ${aiFlag?.detail || ''}${pos.kind === 'match_from' && upgradedReason === 'matching_line_ambiguous' ? ' [match_from 升級]' : ''}`,
        upstream_pass2_reason: null,
      },
    };
  }

  // ---- 比對 ----
  const mode = expected.mode;
  let result;
  if (mode === 'exact') {
    result = compareExact(expected, transcriptionEntry.student_raw);
  } else if (mode === 'acceptable') {
    result = compareAcceptable(expected, transcriptionEntry.student_raw);
  } else if (mode === 'checkbox') {
    result = compareCheckbox(expected, transcriptionEntry.student_raw);
  } else if (mode === 'matching') {
    // v0.4 matching pipeline §10 第 5 步:matching ↔ match_from 強對應(Pass 2 validate.js C4 已驗)
    // 此處 sanity:理論上 mode='matching' 必對應 kind='match_from';若 Pass 2 漏抓 → 保守 needs_human
    if (pos.kind !== 'match_from') {
      return {
        ...base,
        verdict: 'needs_human',
        comparator_path: 'expected_missing',
        comparator_notes: `expected.mode='matching' 但 Pass 1 kind='${pos.kind}' 不是 match_from (Pass 2 validate 漏抓?) — 保守 needs_human`,
        flag: {
          scope: 'pos',
          pos_id: pos.pos_id,
          sub_q_id: sq.sub_q_id,
          reason: 'expected_missing',
          detail: `mode-kind mismatch: expected.mode='matching' vs pos.kind='${pos.kind}'`,
          upstream_pass2_reason: null,
        },
      };
    }
    result = compareMatching(expected, transcriptionEntry.student_raw);
  } else {
    return {
      ...base,
      verdict: 'needs_human',
      comparator_path: 'expected_missing',
      comparator_notes: `unknown expected.mode='${mode}', 視為 expected_missing`,
      flag: {
        scope: 'pos',
        pos_id: pos.pos_id,
        sub_q_id: sq.sub_q_id,
        reason: 'expected_missing',
        detail: `expected.mode='${mode}' 未知, 不在 exact/acceptable/checkbox/matching 內`,
        upstream_pass2_reason: null,
      },
    };
  }

  // v0.3 NEW: comparator 可 return matched='needs_human' (compareCheckbox ambiguous fallthrough = F1=1c)
  if (result.matched === 'needs_human') {
    return {
      ...base,
      verdict: 'needs_human',
      student_raw_normalized: normalizeRaw(transcriptionEntry.student_raw),
      comparator_path: 'ambiguous_match',
      comparator_notes: result.notes,
      flag: {
        scope: 'pos',
        pos_id: pos.pos_id,
        sub_q_id: sq.sub_q_id,
        reason: result.reason || 'ambiguous_match',
        detail: result.notes,
        upstream_pass2_reason: null,
      },
    };
  }

  return {
    ...base,
    verdict: result.matched,  // 'correct' | 'incorrect'
    student_raw_normalized: normalizeRaw(transcriptionEntry.student_raw),
    comparator_path: mode,
    comparator_notes: result.notes,
    flag: null,
  };
}

function exprRepr(expected) {
  if (!expected) return null;
  if (expected.mode === 'exact') return `exact: "${expected.value}"`;
  if (expected.mode === 'acceptable') return `acceptable: [${(expected.values || []).join('|')}]`;
  if (expected.mode === 'checkbox') return `checkbox: ${expected.expected}`;
  if (expected.mode === 'matching') {
    if (typeof expected.target === 'string') return `matching: target="${expected.target}"`;
    if (Array.isArray(expected.targets)) return `matching: targets=[${expected.targets.join('|')}]`;
    return `matching: (no target/targets)`;
  }
  return JSON.stringify(expected);
}

// ============================================================================
// Step 1.5 (NEW v0.3, F2 輔助 = G9): G9 hedge keyword detection
// 對 Step 1 已判定的 pos, 若 transcription_notes 含 PASS4_HEDGE_KEYWORDS
// → 強制改 verdict='needs_human' + reason='transcription_uncertain'
// 對齊 spec v0.3 §2.3 Step 1.5 + §0.3 v0.3 false positive 防護
// ============================================================================

function applyG9HedgeDetection(gradingPos, transcription) {
  const transByPos = new Map();
  for (const t of (transcription.transcription || [])) transByPos.set(t.pos_id, t);
  for (const gp of gradingPos) {
    if (gp.verdict === 'needs_human') continue;  // 已 needs_human, 不動
    const t = transByPos.get(gp.pos_id);
    if (!t || !t.transcription_notes) continue;
    const hit = findKeywordHit(t.transcription_notes, PASS4_HEDGE_KEYWORDS);
    if (!hit) continue;
    const origVerdict = gp.verdict;
    gp.verdict = 'needs_human';
    gp.comparator_path = 'transcription_uncertain';
    gp.comparator_notes = `G9: transcription_notes 含 hedge keyword '${hit}'; AI 用 hedge 詞表示不確定 → 強制改 needs_human (原 verdict='${origVerdict}', 對齊 spec v0.3 §0.3 + §2.3 Step 1.5)`;
    gp.flag = {
      scope: 'pos',
      pos_id: gp.pos_id,
      sub_q_id: gp.sub_q_id,
      reason: 'transcription_uncertain',
      detail: `transcription_notes 含 hedge keyword '${hit}': "${t.transcription_notes.slice(0, 100)}${t.transcription_notes.length > 100 ? '...' : ''}"`,
      upstream_pass2_reason: null,
    };
  }
}

// ============================================================================
// Step 1.6 (NEW v0.3, F2 主修): sorting sub_q 偵測 + ambiguous cascade
// 對齊 spec v0.3 §2.3 Step 1.6 — **純結構偵測, 不綁 per_unit_type**
// (Phase J Finding E 主威脅: s2 Q4 是 per_unit_type='格' 卻是 sorting; 若綁 '小題' s2 Q4 漏網)
//
// isSorting(sub_q, expectedMap):
//   sub_q.type === 'fill_blank'
//   AND sub_q.answer_positions.length >= 3
//   AND every pos.kind === 'number'
//   AND every expected.mode === 'exact' AND expected.value is single-digit 1-9
//   AND { expected.value } as integer set == { 1, 2, ..., N }
// ============================================================================

export function isSorting(sub_q, expectedMap) {
  if (!sub_q || sub_q.type !== 'fill_blank') return false;
  const positions = sub_q.answer_positions || [];
  if (positions.length < 3) return false;
  for (const pos of positions) {
    if (pos.kind !== 'number') return false;
    const exp = expectedMap.get(pos.pos_id);
    if (!exp || exp.mode !== 'exact') return false;
    if (typeof exp.value !== 'string') return false;
    if (!/^[1-9]$/.test(exp.value)) return false;
  }
  // Check { expected.value as int } == { 1, 2, ..., N }
  const values = positions.map((p) => parseInt(expectedMap.get(p.pos_id).value, 10));
  const sortedValues = [...values].sort((a, b) => a - b);
  for (let i = 0; i < sortedValues.length; i++) {
    if (sortedValues[i] !== i + 1) return false;
  }
  return true;
}

function applySortingCascade(gradingPos, blueprintMaps, expectedMap) {
  const { bigQs } = blueprintMaps;
  for (const bq of bigQs) {
    for (const sq of (bq.sub_questions || [])) {
      if (!isSorting(sq, expectedMap)) continue;
      const sqPosGrades = gradingPos.filter((gp) => gp.sub_q_id === sq.sub_q_id);
      const ambiguousIdx = sqPosGrades.findIndex((gp) => gp.verdict === 'needs_human');
      if (ambiguousIdx === -1) continue;  // 沒 ambiguous 不 cascade
      const triggeringPos = sqPosGrades[ambiguousIdx].pos_id;
      const triggeringReason = sqPosGrades[ambiguousIdx].flag?.reason || 'unknown';
      const N = sqPosGrades.length;
      for (const gp of sqPosGrades) {
        const origVerdict = gp.verdict;
        const origReason = gp.flag?.reason || null;
        gp.verdict = 'needs_human';
        gp.comparator_path = 'sorting_high_risk_swap';
        gp.comparator_notes = `Step 1.6 sorting cascade: sub_q='${sq.sub_q_id}' is sorting (fill_blank, ${N} pos, 連填 1-${N}) + 該 sub_q 內 pos '${triggeringPos}' 觸發 ambiguous (reason='${triggeringReason}') → 整 sub_q cascade needs_human (原 verdict='${origVerdict}'${origReason ? ` reason='${origReason}'` : ''}, 對齊 spec v0.3 §0.3 + §2.3 Step 1.6 Finding E 防護)`;
        gp.flag = {
          scope: 'pos',
          pos_id: gp.pos_id,
          sub_q_id: gp.sub_q_id,
          reason: 'sorting_high_risk_swap',
          detail: gp.comparator_notes,
          upstream_pass2_reason: null,
        };
      }
    }
  }
}

// ============================================================================
// Step 2: per-sub_q aggregate(per_unit_type 分流)
// ============================================================================

/**
 * @returns {Array<grading_sub_q_row>}
 */
function aggregateSubQs(gradingPos, blueprintMaps) {
  const { posMeta, bigQs } = blueprintMaps;
  // 用 sub_q_id 把 pos verdicts 集合
  const subQGroups = new Map();  // sub_q_id → { bq, sq, posVerdicts: [v1, v2, ...] }
  for (const gp of gradingPos) {
    const meta = posMeta.get(gp.pos_id);
    if (!meta) continue;
    const key = meta.sq.sub_q_id;
    if (!subQGroups.has(key)) {
      subQGroups.set(key, { bq: meta.bq, sq: meta.sq, posEntries: [] });
    }
    subQGroups.get(key).posEntries.push(gp);
  }

  const result = [];
  // 對齊 blueprint 順序(big_q → sub_q)迭代
  for (const bq of bigQs) {
    const perUnitType = bq.scoring?.per_unit_type || null;
    const perUnitPoints = bq.scoring?.per_unit_points || null;
    const totalPoints = bq.scoring?.total_points || null;

    for (const sq of bq.sub_questions || []) {
      const group = subQGroups.get(sq.sub_q_id);
      if (!group) continue;
      const posVerdicts = group.posEntries.map((p) => p.verdict);
      const correctCount = posVerdicts.filter((v) => v === 'correct').length;
      const incorrectCount = posVerdicts.filter((v) => v === 'incorrect').length;
      const blankCount = posVerdicts.filter((v) => v === 'blank').length;
      const needsHumanCount = posVerdicts.filter((v) => v === 'needs_human').length;
      const posCount = posVerdicts.length;

      let subVerdict, points, aggregationPath, aggregationNotes, flag = null;

      if (perUnitType === '小題') {
        // sub_q-level binary aggregate
        if (needsHumanCount > 0) {
          subVerdict = 'needs_human';
          points = null;
          aggregationPath = 'sub_q_binary';
          aggregationNotes = `needs_human pos count=${needsHumanCount}, 整 sub_q needs_human(非對稱保守)`;
        } else if (correctCount === posCount) {
          subVerdict = 'correct';
          points = perUnitPoints;
          aggregationPath = 'sub_q_binary';
          aggregationNotes = `全 ${posCount} pos correct → 整 sub_q ${perUnitPoints} 分`;
        } else if (correctCount === 0) {
          // 全 incorrect/blank
          subVerdict = 'incorrect';
          points = 0;
          aggregationPath = 'sub_q_binary';
          aggregationNotes = `全 ${posCount} pos incorrect/blank → 0 分`;
        } else {
          // 混合 correct + incorrect/blank
          subVerdict = 'needs_human';
          points = null;
          aggregationPath = 'sub_q_binary';
          aggregationNotes = `混合: correct=${correctCount}, incorrect=${incorrectCount}, blank=${blankCount} → needs_human(非對稱保守, lock-point #6)`;
          flag = {
            scope: 'sub_question',
            pos_id: null,
            sub_q_id: sq.sub_q_id,
            reason: 'sub_q_mixed_verdict',
            detail: aggregationNotes,
            upstream_pass2_reason: null,
          };
        }
      } else if (perUnitType === '格') {
        // per-pos 計分,sub_q-level verdict 無意義
        subVerdict = null;
        points = null;
        aggregationPath = 'per_pos_格';
        aggregationNotes = `per_unit_type='格', sub_q 不 aggregate, 每 pos 獨立 ${perUnitPoints} 分`;
      } else {
        // null type: 大題 1 pos = total_points
        subVerdict = null;
        points = null;
        aggregationPath = 'single_pos_null';
        aggregationNotes = `per_unit_type=null, 大題唯一 pos = total_points ${totalPoints} 分`;
      }

      result.push({
        sub_q_id: sq.sub_q_id,
        big_q_id: bq.big_q_id,
        per_unit_type: perUnitType,
        per_unit_points: perUnitPoints,
        pos_count: posCount,
        pos_verdicts_summary: {
          correct: correctCount,
          incorrect: incorrectCount,
          blank: blankCount,
          needs_human: needsHumanCount,
        },
        verdict: subVerdict,
        points_awarded: points,
        aggregation_path: aggregationPath,
        aggregation_notes: aggregationNotes,
        _flag: flag,  // 內部用,後續 collect 進 grading_notes
      });
    }
  }
  return result;
}

// ============================================================================
// per-pos points 設定(在 sub_q aggregate 完成後)
// ============================================================================

function setPosPoints(gradingPos, gradingSubQ, blueprintMaps) {
  const { posMeta } = blueprintMaps;
  const subQByKey = new Map(gradingSubQ.map((s) => [s.sub_q_id, s]));

  for (const gp of gradingPos) {
    const meta = posMeta.get(gp.pos_id);
    if (!meta) continue;
    const perUnitType = meta.bq.scoring?.per_unit_type || null;
    const perUnitPoints = meta.bq.scoring?.per_unit_points || null;
    const totalPoints = meta.bq.scoring?.total_points || null;

    if (perUnitType === '格') {
      // per-pos 計分
      if (gp.verdict === 'correct') {
        gp.points_awarded = perUnitPoints;
      } else if (gp.verdict === 'incorrect' || gp.verdict === 'blank') {
        gp.points_awarded = 0;
      } else {
        gp.points_awarded = null;  // needs_human
      }
    } else if (perUnitType === '小題') {
      // sub_q-level: per-pos points 永 null
      gp.points_awarded = null;
    } else {
      // null type: 大題唯一 pos = total_points
      if (gp.verdict === 'correct') {
        gp.points_awarded = totalPoints;
      } else if (gp.verdict === 'incorrect' || gp.verdict === 'blank') {
        gp.points_awarded = 0;
      } else {
        gp.points_awarded = null;
      }
    }
  }
}

// ============================================================================
// Aggregate per-big_q + total
// ============================================================================

function aggregateBigQAndTotal(gradingPos, gradingSubQ, blueprintMaps) {
  const { bigQs } = blueprintMaps;
  const perBigQ = [];
  let totalPoints = 0;
  let totalNeedsHuman = 0;
  let maxPossiblePoints = 0;

  for (const bq of bigQs) {
    const perUnitType = bq.scoring?.per_unit_type || null;
    const totalP = bq.scoring?.total_points || 0;
    maxPossiblePoints += totalP;

    let pointsAwarded = 0;
    let needsHumanCount = 0;
    let incorrectCount = 0, blankCount = 0, correctCount = 0;

    if (perUnitType === '小題') {
      // 加總 sub_q 的 points
      for (const sq of bq.sub_questions || []) {
        const sqGrade = gradingSubQ.find((s) => s.sub_q_id === sq.sub_q_id);
        if (!sqGrade) continue;
        if (sqGrade.verdict === 'correct') {
          pointsAwarded += sqGrade.points_awarded || 0;
          correctCount += sqGrade.pos_verdicts_summary.correct;
        } else if (sqGrade.verdict === 'needs_human') {
          needsHumanCount++;
        } else {
          incorrectCount++;
          blankCount += sqGrade.pos_verdicts_summary.blank;
        }
      }
    } else {
      // 格 / null: 加總 pos 的 points
      for (const sq of bq.sub_questions || []) {
        for (const pos of sq.answer_positions || []) {
          const gp = gradingPos.find((g) => g.pos_id === pos.pos_id);
          if (!gp) continue;
          if (gp.verdict === 'correct') {
            pointsAwarded += gp.points_awarded || 0;
            correctCount++;
          } else if (gp.verdict === 'needs_human') {
            needsHumanCount++;
          } else if (gp.verdict === 'blank') {
            blankCount++;
          } else {
            incorrectCount++;
          }
        }
      }
    }

    perBigQ.push({
      big_q_id: bq.big_q_id,
      max_possible: totalP,
      points_awarded: pointsAwarded,
      needs_human_count: needsHumanCount,
      incorrect_count: incorrectCount,
      blank_count: blankCount,
      correct_count: correctCount,
    });

    totalPoints += pointsAwarded;
    totalNeedsHuman += needsHumanCount;
  }

  return {
    per_big_q: perBigQ,
    total_points_awarded: totalPoints,
    total_needs_human_count: totalNeedsHuman,
    max_possible_points: maxPossiblePoints,
  };
}

// ============================================================================
// G4 / G5 / G6b code-side sanity checks(throw on fail, 錯=bug)
// ============================================================================

function sanityG4(gradingPos, blueprintMaps) {
  const { posMeta } = blueprintMaps;
  for (const gp of gradingPos) {
    const meta = posMeta.get(gp.pos_id);
    if (!meta) throw new Error(`G4 sanity: pos_id='${gp.pos_id}' not in blueprint`);
    const perUnitType = meta.bq.scoring?.per_unit_type || null;
    const perUnitPoints = meta.bq.scoring?.per_unit_points || null;
    const totalPoints = meta.bq.scoring?.total_points || null;

    if (gp.verdict === 'correct') {
      if (perUnitType === '格' && gp.points_awarded !== perUnitPoints) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' correct + 格 expect points=${perUnitPoints}, got ${gp.points_awarded}`);
      }
      if (perUnitType === '小題' && gp.points_awarded !== null) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' correct + 小題 expect points=null, got ${gp.points_awarded}`);
      }
      if (perUnitType === null && gp.points_awarded !== totalPoints) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' correct + null-type expect points=${totalPoints}, got ${gp.points_awarded}`);
      }
    } else if (gp.verdict === 'incorrect' || gp.verdict === 'blank') {
      if (perUnitType === '格' && gp.points_awarded !== 0) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' ${gp.verdict} + 格 expect points=0, got ${gp.points_awarded}`);
      }
      if (perUnitType === '小題' && gp.points_awarded !== null) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' ${gp.verdict} + 小題 expect points=null, got ${gp.points_awarded}`);
      }
    } else if (gp.verdict === 'needs_human') {
      if (gp.points_awarded !== null) {
        throw new Error(`G4 sanity: pos='${gp.pos_id}' needs_human expect points=null, got ${gp.points_awarded}`);
      }
    } else {
      throw new Error(`G4 sanity: pos='${gp.pos_id}' verdict='${gp.verdict}' not in ${[...PASS4_POS_VERDICT_SET].join('/')}`);
    }
  }
}

function sanityG5(aggregate) {
  // total_points_awarded == Σ per_big_q.points_awarded
  const sumPerBigQ = aggregate.per_big_q.reduce((s, b) => s + b.points_awarded, 0);
  if (sumPerBigQ !== aggregate.total_points_awarded) {
    throw new Error(`G5 sanity: Σ per_big_q.points_awarded=${sumPerBigQ} != aggregate.total_points_awarded=${aggregate.total_points_awarded}`);
  }
  // total_points_awarded <= max_possible_points
  if (aggregate.total_points_awarded > aggregate.max_possible_points) {
    throw new Error(`G5 sanity: total_points_awarded=${aggregate.total_points_awarded} > max_possible=${aggregate.max_possible_points}`);
  }
  // max_possible_points 應對齊 Sprint A 鎖定 #3 (= 100;hasFullC1cEndorsement 必驗)
  // 不在這 throw(因為 endorsement 已驗;這裡只警告若 != 100 但不 throw)
}

function sanityG6b(gradingPos, gradingSubQ, gradingNotes) {
  // 對每個 verdict='needs_human' 的 pos / sub_q,在 grading_notes.flagged_items[] 必有對應
  const flaggedPosIds = new Set(
    gradingNotes.flagged_items.filter((f) => f.scope === 'pos').map((f) => f.pos_id),
  );
  const flaggedSubQIds = new Set(
    gradingNotes.flagged_items.filter((f) => f.scope === 'sub_question').map((f) => f.sub_q_id),
  );

  for (const gp of gradingPos) {
    if (gp.verdict === 'needs_human') {
      // 容忍: 該 pos 對應 sub_q 在 sub_question flag 內也算 covered
      if (!flaggedPosIds.has(gp.pos_id) && !flaggedSubQIds.has(gp.sub_q_id)) {
        throw new Error(`G6b sanity: pos='${gp.pos_id}' needs_human but no flag (scope=pos or scope=sub_question for sub_q_id='${gp.sub_q_id}')`);
      }
    }
  }
  for (const sq of gradingSubQ) {
    if (sq.verdict === 'needs_human') {
      // sub_q-level needs_human 必有 sub_question flag 或 至少 1 個對應 pos flag
      const hasOwnFlag = flaggedSubQIds.has(sq.sub_q_id);
      const hasPosFlag = gradingPos.some(
        (gp) => gp.sub_q_id === sq.sub_q_id && gp.verdict === 'needs_human' && flaggedPosIds.has(gp.pos_id),
      );
      if (!hasOwnFlag && !hasPosFlag) {
        throw new Error(`G6b sanity: sub_q='${sq.sub_q_id}' needs_human but no flag (scope=sub_question or any pos)`);
      }
    }
  }

  // 驗 flag reason 在 COMPARATOR set
  for (let i = 0; i < gradingNotes.flagged_items.length; i++) {
    const f = gradingNotes.flagged_items[i];
    if (!PASS4_COMPARATOR_FLAG_REASON_SET.has(f.reason)) {
      throw new Error(`G6b sanity: flagged_items[${i}].reason='${f.reason}' not in COMPARATOR set`);
    }
  }
}

// ============================================================================
// Main: gradeWithBlueprint
// ============================================================================

/**
 * 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md v0.2 §2.3 + §3.2。
 *
 * Precondition: caller 必先驗 hasFullC1cEndorsement(pass1Structure) === true(已 throw 在 caller)
 * (本函式內也驗一次, 防呼錯)
 *
 * @param {Object} transcription - validatePass4Transcription 過的 AI 結果
 * @param {Object} pass1Structure - 已人工核可的 Pass 1
 * @param {Object} pass2Result - 已人工核可的 Pass 2(含 structure.big_questions[].sub_questions[].answer_positions[].expected)
 * @returns {Object} GradingResult(對齊 §3.2 schema)
 */
export function gradeWithBlueprint(transcription, pass1Structure, pass2Result) {
  // ---- Precondition ----
  if (!hasFullC1cEndorsement(pass1Structure)) {
    throw new Error('gradeWithBlueprint: precondition failed — hasFullC1cEndorsement(pass1Structure) = false; blueprint 不可靠, 拒絕 grading');
  }

  const blueprintMaps = buildBlueprintMaps(pass1Structure);
  const { expectedMap, pass2FlagMap } = buildPass2Maps(pass2Result);

  // 建 AI flag 索引(pos_id → flag)讓 student_raw=null 旁路能讀
  const aiFlagMap = new Map();
  for (const f of transcription.extraction_notes?.flagged_items || []) {
    if (f.scope === 'pos' && f.pos_id) aiFlagMap.set(f.pos_id, f);
  }

  // ---- Step 1: per-pos verdict ----
  const gradingPos = [];
  for (const t of transcription.transcription) {
    const meta = blueprintMaps.posMeta.get(t.pos_id);
    if (!meta) {
      // 不該發生(G1 已驗 set 對齊)
      throw new Error(`gradeWithBlueprint: pos_id='${t.pos_id}' not in blueprint`);
    }
    // 注入 _aiFlag 給 gradePos 旁路 3 用
    const enriched = { ...t, _aiFlag: aiFlagMap.get(t.pos_id) || null };
    const gp = gradePos(enriched, meta, expectedMap.get(t.pos_id), pass2FlagMap.get(t.pos_id));
    gradingPos.push(gp);
  }

  // ---- Step 1.5 (NEW v0.3 F2 輔助): G9 hedge keyword detection ----
  // 對 Step 1 已判定的 pos, 若 transcription_notes 含 hedge keyword → 強制 needs_human
  // (對齊 spec v0.3 §2.3 Step 1.5 + §0.3 false positive 防護)
  applyG9HedgeDetection(gradingPos, transcription);

  // ---- Step 1.6 (NEW v0.3 F2 主修): sorting sub_q cascade ----
  // 對純結構偵測為 sorting 的 sub_q, 內部任一 pos ambiguous → 整 sub_q cascade needs_human
  // (對齊 spec v0.3 §2.3 Step 1.6 + Finding E 從 Phase J stu-3 Q4-1-c/d 對調 抽出 — Q4 是 per_unit_type='格' 但本來就 sorting, 故 isSorting 不綁 per_unit_type)
  applySortingCascade(gradingPos, blueprintMaps, expectedMap);

  // ---- Step 2: per-sub_q aggregate ----
  const gradingSubQ = aggregateSubQs(gradingPos, blueprintMaps);

  // ---- Step 3: per-pos points 設定(在 sub_q aggregate 完成後)----
  setPosPoints(gradingPos, gradingSubQ, blueprintMaps);

  // ---- Step 4: aggregate per-big_q + total ----
  const aggregate = aggregateBigQAndTotal(gradingPos, gradingSubQ, blueprintMaps);

  // ---- Step 5: collect grading_notes.flagged_items(pos-level + sub_q-level)----
  const flaggedItems = [];
  for (const gp of gradingPos) {
    if (gp.flag) flaggedItems.push(gp.flag);
  }
  for (const sq of gradingSubQ) {
    if (sq._flag) flaggedItems.push(sq._flag);
  }
  // 從 sub_q 結果剝 _flag(對外 schema 不含)
  const cleanGradingSubQ = gradingSubQ.map(({ _flag, ...rest }) => rest);

  const gradingNotes = {
    summary: `Grading completed: ${aggregate.total_points_awarded} / ${aggregate.max_possible_points} points (needs_human: ${aggregate.total_needs_human_count})`,
    flagged_items: flaggedItems,
  };

  // 從 grading_pos 剝 flag(對外 schema 不含;flag 已聚集在 grading_notes)
  const cleanGradingPos = gradingPos.map(({ flag, ...rest }) => rest);

  // ---- Step 6: G4 / G5 / G6b code-side sanity throw ----
  sanityG4(gradingPos, blueprintMaps);
  sanityG5(aggregate);
  sanityG6b(gradingPos, gradingSubQ, gradingNotes);

  return {
    schema_version: 'sprint-b-v1',
    result_type: 'pass_4_grading_result',
    grader_version: 'grader-v0.3',  // v0.4 spec (matching pipeline §10 第 5 步): compareMatching + match_from null upgrade to matching_line_ambiguous + gradePos mode='matching' branch (SPEC §5 (B) 主路徑)
    grading_pos: cleanGradingPos,
    grading_sub_q: cleanGradingSubQ,
    aggregate,
    grading_notes: gradingNotes,
  };
}
