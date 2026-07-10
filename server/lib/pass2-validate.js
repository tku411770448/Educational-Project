// server/lib/pass2-validate.js
//
// Sprint B Day 2 — B1 Pass 2 輸出 validator
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.5 §2.4(C1 / C2 / C3 / C4 / C5 / C6 / C7;C8 留人工)
//
// 設計鎖點:
// - return first error(對齊 v2 pattern)
// - C1 pos_id 集合須 ≡ Pass 1(漏題用 expected=null 形式輸出,不可省略)
// - C5 不改 Pass 1 既有欄位(pos_id / kind / notes / type / label / page_number)
// - C6 漏題不掰:expected=null 必須在 flagged_positions 出現 + reason 在 5 種集合(對齊 §2.3 嚴禁幻覺)
// - C7 alignment count 對齊
// - C8 no_hallucination_guard:server 無法自動驗,validate 不檢查,留人工複核 UI 在 Day 3 標記
//
// retry 策略:全部 retry 1 次(對齊 §5.1 Q5 拍板 A);
// 例外:'ai_error' 由 caller 決定(BLUR / NOT_ANSWER_KEY 通常不 retry)。

// expected.mode 合法集合(對齊 spec §2.3 嚴格規則;或整個 expected = null)
// v0.6 (pass2-v0.6) additive 加 'matching' for matching pipeline,對齊 docs/SPEC_matching_pipeline.md §3
export const PASS2_EXPECTED_MODE_SET = new Set(['exact', 'acceptable', 'checkbox', 'matching']);

// flagged_positions reason 集合(v0.6 prompt 擴 7 種,對齊 §2.2 + §2.4 C6)
// 既有 'coverage_canonicalized'(C7b 自動修正後的 system-generated flag)
// pass2-v0.6 additive 加 'matching_ambiguous'(連連看標準配對無法判定),對齊 SPEC §3
export const PASS2_FLAG_REASON_SET = new Set([
  'missing_from_answer_key',
  'blank',
  'illegible',
  'ambiguous',
  'matching_ambiguous',
  'coverage_canonicalized',
  'other',
]);

/**
 * 攤平 structure 為 ordered pos_id list + 對照 map。
 * 內部 helper。
 *
 * @param {Object} structure - { big_questions: [{ big_q_id, label, page_number, sub_questions: [{ sub_q_id, label, type, answer_positions: [{ pos_id, kind, notes }] }] }] }
 * @returns {{ posIds: string[], posMap: Map<string, {ap, sq, bq}> }}
 */
function flattenStructure(structure) {
  const posIds = [];
  const posMap = new Map();
  for (const bq of structure?.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      for (const ap of sq.answer_positions || []) {
        posIds.push(ap.pos_id);
        posMap.set(ap.pos_id, { ap, sq, bq });
      }
    }
  }
  return { posIds, posMap };
}

/**
 * 驗證 Pass 2 AI 輸出對齊 v0.5 §2.4 規則。
 *
 * @param {Object} aiResult - callPass2API() 回傳的 parsed JSON
 * @param {Object} pass1Structure - 完整 Pass 1 輸出(含 structure / extraction_notes 等;通常是人工複核 v1 後的版本)
 * @returns {null | { kind: string, message: string }}
 *
 * kind 列舉:
 *   'malformed'                     — 整體結構缺欄位
 *   'ai_error'                      — AI 回傳 error JSON
 *   'pos_id_set_mismatch'           — C1 Pass 2 pos_id 集合 != Pass 1
 *   'pos_id_order_mismatch'         — C2 順序不一致
 *   'expected_mode_invalid'         — C3 expected.mode 不在 exact/acceptable/checkbox/matching(v0.6 加 matching;且非 null)
 *   'expected_payload_inconsistent' — C4 mode 跟 payload 不一致(含 matching 一對一 target / 多對 targets / matching ↔ match_from 強對應)
 *   'unchanged_field_violated'      — C5 改了 Pass 1 既有欄位
 *   'null_pos_missing_flag'         — C6 expected=null 但未在 flagged_positions 出現
 *   'flagged_reason_invalid'        — C6 flagged_positions[].reason 不在 5 種集合
 *   'extraction_notes_missing'      — C6 前提:extraction_notes / flagged_positions 結構缺
 *   'alignment_count_invalid'       — C7 phase_1_structure_alignment 缺欄位
 *   'alignment_count_inconsistent'  — C7 covered + missing != pass1_totals.answer_positions
 */
export function validatePass2Output(aiResult, pass1Structure) {
  // ---------- 0. 整體結構檢查 ----------
  if (!aiResult || typeof aiResult !== 'object') {
    return { kind: 'malformed', message: 'aiResult is not an object' };
  }
  if (aiResult.error) {
    return {
      kind: 'ai_error',
      message: `AI returned error: ${aiResult.error} (${aiResult.reason || 'no reason'})`,
    };
  }

  const aiStructure = aiResult.structure;
  const aiAlignment = aiResult.phase_1_structure_alignment;
  const aiNotes = aiResult.extraction_notes;

  if (!aiStructure || !aiAlignment || !aiNotes) {
    return {
      kind: 'malformed',
      message: 'missing structure / phase_1_structure_alignment / extraction_notes',
    };
  }

  if (!pass1Structure?.structure?.big_questions) {
    return {
      kind: 'malformed',
      message: 'pass1Structure.structure.big_questions 不存在(無法比對)',
    };
  }

  // ---------- 攤平 Pass 1 / Pass 2 ----------
  const p1 = flattenStructure(pass1Structure.structure);
  const p2 = flattenStructure(aiStructure);

  // ---------- C1 pos_id_set_matches ----------
  const p1Set = new Set(p1.posIds);
  const p2Set = new Set(p2.posIds);

  for (const posId of p1Set) {
    if (!p2Set.has(posId)) {
      return {
        kind: 'pos_id_set_mismatch',
        message: `Pass 2 漏 Pass 1 的 pos_id: ${posId}(應該以 expected=null 形式輸出,不可省略)`,
      };
    }
  }
  for (const posId of p2Set) {
    if (!p1Set.has(posId)) {
      return {
        kind: 'pos_id_set_mismatch',
        message: `Pass 2 新增了 Pass 1 沒有的 pos_id: ${posId}(禁新增;集合須 ≡ Pass 1)`,
      };
    }
  }

  // ---------- C2 pos_id_order_matches ----------
  if (p1.posIds.length !== p2.posIds.length) {
    return {
      kind: 'pos_id_order_mismatch',
      message: `Pass 2 pos 總數=${p2.posIds.length} != Pass 1 pos 總數=${p1.posIds.length}`,
    };
  }
  for (let i = 0; i < p1.posIds.length; i++) {
    if (p1.posIds[i] !== p2.posIds[i]) {
      return {
        kind: 'pos_id_order_mismatch',
        message: `pos_id 順序在 i=${i} 分歧:Pass 1=${p1.posIds[i]} vs Pass 2=${p2.posIds[i]}`,
      };
    }
  }

  // ---------- C3 / C4 / C5(pos 層) ----------
  for (const posId of p1.posIds) {
    const p2Item = p2.posMap.get(posId).ap;
    const p1Item = p1.posMap.get(posId).ap;

    // C5 unchanged_fields(pos 層:kind / notes)
    if (p2Item.kind !== p1Item.kind) {
      return {
        kind: 'unchanged_field_violated',
        message: `pos ${posId} kind 被改:Pass 1=${p1Item.kind} → Pass 2=${p2Item.kind}(應原樣複製)`,
      };
    }
    if (p2Item.notes !== p1Item.notes) {
      return {
        kind: 'unchanged_field_violated',
        message: `pos ${posId} notes 被改(應原樣複製自 Pass 1)`,
      };
    }

    // C3 / C4 expected validation
    const expected = p2Item.expected;
    // expected = null 合法(對齊 §2.3 嚴禁幻覺 + v0.4 §5 Q4 拍板)
    if (expected === null) {
      continue;
    }
    if (!expected || typeof expected !== 'object') {
      return {
        kind: 'expected_mode_invalid',
        message: `pos ${posId} expected=${JSON.stringify(expected)} 不是 object 也不是 null`,
      };
    }
    if (!PASS2_EXPECTED_MODE_SET.has(expected.mode)) {
      return {
        kind: 'expected_mode_invalid',
        message: `pos ${posId} expected.mode="${expected.mode}" 不在 exact/acceptable/checkbox/matching`,
      };
    }
    // C4 payload consistent(對齊 v0.5 §2.3 嚴格規則)
    if (expected.mode === 'exact') {
      if (typeof expected.value !== 'string') {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} mode=exact 但 expected.value 不是 string(got ${typeof expected.value}: ${JSON.stringify(expected.value)})`,
        };
      }
    } else if (expected.mode === 'acceptable') {
      if (
        !Array.isArray(expected.values) ||
        expected.values.length < 2 ||
        !expected.values.every((v) => typeof v === 'string')
      ) {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} mode=acceptable 但 expected.values 不是 ≥ 2 條目 string array(got ${JSON.stringify(expected.values)})`,
        };
      }
    } else if (expected.mode === 'checkbox') {
      if (expected.expected !== 'checked' && expected.expected !== 'unchecked') {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} mode=checkbox 但 expected.expected="${expected.expected}" 不在 checked/unchecked`,
        };
      }
    } else if (expected.mode === 'matching') {
      // v0.6 (matching pipeline §10 第 4 步):一對一 target (string) 或多對 targets (string array ≥ 2);二擇一不可同時填
      const hasTarget = typeof expected.target === 'string';
      const hasTargets =
        Array.isArray(expected.targets) &&
        expected.targets.length >= 2 &&
        expected.targets.every((v) => typeof v === 'string');
      if (hasTarget && hasTargets) {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} mode=matching 同時填 target 與 targets;只可二擇一`,
        };
      }
      if (!hasTarget && !hasTargets) {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} mode=matching 但 expected.target 不是 string 也不是 ≥ 2 條目 string array (target=${JSON.stringify(expected.target)}, targets=${JSON.stringify(expected.targets)})`,
        };
      }
      // matching ↔ match_from 強對應(對齊 §2.3 嚴格規則)
      if (p1Item.kind !== 'match_from') {
        return {
          kind: 'expected_payload_inconsistent',
          message: `pos ${posId} expected.mode=matching 但 Pass 1 kind="${p1Item.kind}" 不是 match_from(matching mode 只能用在 match_from pos)`,
        };
      }
    }
  }

  // ---------- C5 unchanged_fields(big_q / sub_q 層) ----------
  const p1BigQById = new Map(
    (pass1Structure.structure.big_questions || []).map((bq) => [bq.big_q_id, bq])
  );
  for (const bq of aiStructure.big_questions || []) {
    const p1BigQ = p1BigQById.get(bq.big_q_id);
    if (!p1BigQ) {
      // 已由 C1 抓到不對齊;保險
      return {
        kind: 'unchanged_field_violated',
        message: `big_question ${bq.big_q_id} 不在 Pass 1 內(C1 漏抓?)`,
      };
    }
    if (bq.label !== p1BigQ.label) {
      return {
        kind: 'unchanged_field_violated',
        message: `big_question ${bq.big_q_id} label 被改(應原樣複製;Pass 1="${p1BigQ.label}" → Pass 2="${bq.label}")`,
      };
    }
    if (bq.page_number !== p1BigQ.page_number) {
      return {
        kind: 'unchanged_field_violated',
        message: `big_question ${bq.big_q_id} page_number 被改:Pass 1=${p1BigQ.page_number} → Pass 2=${bq.page_number}`,
      };
    }
    const p1SubQById = new Map(
      (p1BigQ.sub_questions || []).map((sq) => [sq.sub_q_id, sq])
    );
    for (const sq of bq.sub_questions || []) {
      const p1SubQ = p1SubQById.get(sq.sub_q_id);
      if (!p1SubQ) {
        return {
          kind: 'unchanged_field_violated',
          message: `sub_question ${sq.sub_q_id} 不在 Pass 1 內(C1 漏抓?)`,
        };
      }
      if (sq.type !== p1SubQ.type) {
        return {
          kind: 'unchanged_field_violated',
          message: `sub_question ${sq.sub_q_id} type 被改:Pass 1=${p1SubQ.type} → Pass 2=${sq.type}`,
        };
      }
      if (sq.label !== p1SubQ.label) {
        return {
          kind: 'unchanged_field_violated',
          message: `sub_question ${sq.sub_q_id} label 被改(應原樣複製;Pass 1="${p1SubQ.label}" → Pass 2="${sq.label}")`,
        };
      }
    }
  }

  // ---------- C6 null_pos_has_flag + flagged_reason_valid ----------
  const flaggedPositions = aiNotes.flagged_positions;
  if (!Array.isArray(flaggedPositions)) {
    return {
      kind: 'extraction_notes_missing',
      message: 'extraction_notes.flagged_positions 必須是 array(無 flag 時為空陣列 [])',
    };
  }
  for (const fp of flaggedPositions) {
    if (!PASS2_FLAG_REASON_SET.has(fp.reason)) {
      return {
        kind: 'flagged_reason_invalid',
        message: `flagged_position pos_id="${fp.pos_id}" reason="${fp.reason}" 不在 7 種集合(missing_from_answer_key / blank / illegible / ambiguous / matching_ambiguous / coverage_canonicalized / other)`,
      };
    }
  }
  const flaggedPosIdSet = new Set(flaggedPositions.map((fp) => fp.pos_id));
  for (const posId of p1.posIds) {
    const p2Item = p2.posMap.get(posId).ap;
    if (p2Item.expected === null && !flaggedPosIdSet.has(posId)) {
      return {
        kind: 'null_pos_missing_flag',
        message: `pos ${posId} expected=null 但未在 extraction_notes.flagged_positions 出現(對齊 §2.3 嚴禁幻覺:漏題要 flag 不可省略;不可掰)`,
      };
    }
  }

  // ---------- C7 alignment_count_consistent ----------
  const cov = aiAlignment.covered_pos_count;
  const miss = aiAlignment.missing_pos_count;
  const total = aiAlignment.pass1_totals?.answer_positions;
  if (typeof cov !== 'number' || typeof miss !== 'number' || typeof total !== 'number') {
    return {
      kind: 'alignment_count_invalid',
      message: `phase_1_structure_alignment 缺欄位 — covered_pos_count=${cov} missing_pos_count=${miss} pass1_totals.answer_positions=${total}`,
    };
  }
  if (cov + miss !== total) {
    return {
      kind: 'alignment_count_inconsistent',
      message: `covered(${cov}) + missing(${miss}) = ${cov + miss} != pass1_totals.answer_positions(${total})`,
    };
  }
  // 再對齊 pass1_totals 跟實際 Pass 1 pos 數
  if (total !== p1.posIds.length) {
    return {
      kind: 'alignment_count_inconsistent',
      message: `pass1_totals.answer_positions(${total}) != 實際 Pass 1 pos 數(${p1.posIds.length})— AI 自報數值跟實際不符`,
    };
  }

  // ---------- C8 no_hallucination_guard ----------
  // server 無法自動驗(留人工複核 UI 在 Day 3 標記)— 此處不檢查,return null 通過
  // 對應 v0.5 §2.4 C8 標 "人工" retry 欄

  return null;
}

// ============================================================================
// v0.6 C7b — covered_pos_count vs 實際 non-null 自報誠實度 (FLAG 不 BLOCK)
// ============================================================================
//
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.6 §2.4 C7b。
//
// 為什麼新增:s3 樣本觀察到 AI 自報 covered=30 / missing=11(內部一致 30+11=41),
// 但實際非 null 數 = 33,差 -3。現有 C7 只查「covered+missing == pass1_totals」(內部一致)
// 跟「pass1_totals == leaf」,**不查 covered vs 實際 non-null**。→ C7 過但 AI 自報 covered 跟實際差。
//
// 設計鎖點:同 C1b(FLAG 不 BLOCK / 純檢查 / canonicalize 為 helper / reason 已加進集合)

/**
 * 驗證 AI 自報 covered_pos_count + missing_pos_count 是否對得上實際 non-null + null 數。
 *
 * @returns {{ ok: boolean, delta: { reported, actual } | null }}
 */
export function validateC7b(aiResult) {
  if (!aiResult?.structure?.big_questions || !aiResult.phase_1_structure_alignment) {
    return { ok: true, delta: null };
  }

  let actualNonNull = 0, actualNull = 0;
  for (const bq of aiResult.structure.big_questions) {
    for (const sq of bq.sub_questions || []) {
      for (const ap of sq.answer_positions || []) {
        if (ap.expected === null) actualNull++;
        else actualNonNull++;
      }
    }
  }

  const align = aiResult.phase_1_structure_alignment;
  const reportedCov = align.covered_pos_count;
  const reportedMiss = align.missing_pos_count;
  if (typeof reportedCov !== 'number' || typeof reportedMiss !== 'number') {
    return { ok: true, delta: null };  // 留 C7 'alignment_count_invalid' 抓
  }

  const ok = reportedCov === actualNonNull && reportedMiss === actualNull;
  if (ok) return { ok: true, delta: null };

  return {
    ok: false,
    delta: {
      reported: { covered: reportedCov, missing: reportedMiss },
      actual: { covered: actualNonNull, missing: actualNull },
    },
  };
}

/**
 * 修正 covered_pos_count + missing_pos_count 為實際 non-null + null(canonical),
 * 返回 flag entry 供 caller push 進 extraction_notes.flagged_positions[]。
 *
 * Mutates aiResult.phase_1_structure_alignment.{covered_pos_count, missing_pos_count}。
 *
 * @param {Object} aiResult — Pass 2 parsed output,**會被 mutate**
 * @returns {Object | null} flag entry(pos_id=null structure-level)或 null
 */
export function canonicalizePass2Coverage(aiResult) {
  const check = validateC7b(aiResult);
  if (check.ok) return null;

  const { reported, actual } = check.delta;

  aiResult.phase_1_structure_alignment.covered_pos_count = actual.covered;
  aiResult.phase_1_structure_alignment.missing_pos_count = actual.missing;

  const fmt = (v) => (v >= 0 ? `+${v}` : `${v}`);
  const dCov = actual.covered - reported.covered;
  const dMiss = actual.missing - reported.missing;

  return {
    pos_id: null,  // structure-level flag(Pass 2 flagged_positions 沒 scope 欄;pos_id=null 表整體層)
    reason: 'coverage_canonicalized',
    detail: `C7b: AI 自報 covered=${reported.covered} / missing=${reported.missing};實際 non-null=${actual.covered} / null=${actual.missing};delta = (cov ${fmt(dCov)}, miss ${fmt(dMiss)});canonical covered + missing 已自動修正為實際數`,
  };
}
