// server/lib/pass1-validate.js
//
// Sprint B Day 2 — B1 Pass 1 輸出 validator
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.5 §1.4(C1 / C2 / C3 / C4 / C5 / C5b / C5c / C6)
//
// 設計鎖點:
// - return first error(不收集全部,對齊 v2 validateV2Output pattern)
// - C5 不可硬塞 4 種:unknown 合法但必須在 flagged_items 出現(C5b 強制)
// - C6 防 Pass 1 越權:pos 上不可有 expected 欄位
// - 失敗回傳 { kind, message };通過回傳 null
//
// retry 策略(留呼叫端 Phase 6 route 處理):
//   v0.5 §1.4 全部 C1-C6 retry 1 次(對齊 §5.1 Q5 拍板 A)

// pos_id 規約(對齊 v0.5 §1.3 嚴格規則)
export const PASS1_POS_ID_REGEX = /^Q\d+-\d+-[a-z]$/;

// kind 集合(對齊 v0.5 §1.3 Phase 2 (b);v0.9 additive 加 match_from for matching)
export const PASS1_KIND_SET = new Set(['number', 'checkbox', 'match_from']);

// type 6 種集合(對齊 v0.5 §1.4 C5 + v0.3 拍板 #1 + §5.1 Q2 拍板 A 凍結 + flag 未知;
// v0.9 additive 加 'matching' — 連連看,對齊 docs/SPEC_matching_pipeline.md §2)
export const PASS1_TYPE_SET = new Set([
  'fill_with_printed_hint',
  'fill_blank',
  'fill_then_check',
  'circle_choice',
  'matching',
  'unknown',
]);

// flagged_items reason 集合(v0.7 擴 9 種,對齊 v0.7 §1.2 + §1.4 C5c)
// AI-facing(prompt 內 AI 可主動產出):unknown_type / ambiguous_pos_count / other
// System-generated only(validator / canonicalize / C1c 產出,AI 不可主動使用):
//   - totals_canonicalized (v0.6 C1b)
//   - scoring_not_divisible (v0.7 C1c — 整除防呆)
//   - pos_count_mismatch_with_scoring (v0.7 C1c — Case 1 「格」)
//   - sub_q_count_mismatch_with_scoring (v0.7 C1c — Case 2 「小題」)
//   - single_pos_expected_but_multiple (v0.7 C1c — Case 3 null)
//   - scoring_total_mismatch (v0.7 C1c — 防呆 2 卷面加總對 100)
export const PASS1_FLAG_REASON_SET = new Set([
  'unknown_type',
  'ambiguous_pos_count',
  'totals_canonicalized',
  'scoring_not_divisible',
  'pos_count_mismatch_with_scoring',
  'sub_q_count_mismatch_with_scoring',
  'single_pos_expected_but_multiple',
  'scoring_total_mismatch',
  'driver_fallback_self_check',
  'other',
]);

// flagged_items scope 4 種集合(對齊 v0.5 §1.2 + §1.4 C5c)
export const PASS1_FLAG_SCOPE_SET = new Set([
  'structure',
  'big_question',
  'sub_question',
  'pos',
]);

/**
 * 驗證 Pass 1 AI 輸出對齊 v0.5 §1.4 規則。
 *
 * @param {Object} aiResult - callPass1API() 回傳的 parsed JSON
 * @returns {null | { kind: string, message: string }} null 表示通過;有錯回傳第一個碰到的問題
 *
 * kind 列舉:
 *   'malformed'                    — 整體結構缺欄位 / 不是 object
 *   'ai_error'                     — AI 回傳 error JSON(BLUR / NOT_BLANK_PAPER 等)
 *   'self_check_inconsistent'      — C1 phase_1.detected != structure.totals
 *   'pos_id_invalid'               — C2 pos_id 不符 Q<X>-<Y>-<letter> 規約
 *   'page_number_invalid'          — C3 big_question.page_number 不是 1 或 2
 *   'kind_invalid'                 — C4 pos.kind 不在 number/checkbox/match_from(v0.9 加 match_from)
 *   'type_invalid'                 — C5 sub_question.type 不在 6 種集合(禁硬塞 4 種;v0.9 加 matching)
 *   'unknown_type_missing_flag'    — C5b type=unknown 但未在 flagged_items 出現對應紀錄
 *   'extraction_notes_missing'     — C5b/C5c 前提:extraction_notes / flagged_items 結構缺
 *   'flagged_reason_invalid'       — C5c flagged_items[].reason 不在 3 種集合
 *   'flagged_scope_invalid'        — C5c flagged_items[].scope 不在 4 種集合
 *   'unexpected_expected_field'    — C6 pos 上出現 expected 欄位(Pass 1 越權)
 */
export function validatePass1Output(aiResult) {
  // ---------- 0. 整體結構檢查 ----------
  if (!aiResult || typeof aiResult !== 'object') {
    return { kind: 'malformed', message: 'aiResult is not an object' };
  }

  // 若 AI 回傳 error JSON(對齊 v0.5 §1.3 【error 輸出格式】),caller 自己處理
  if (aiResult.error) {
    return {
      kind: 'ai_error',
      message: `AI returned error: ${aiResult.error} (${aiResult.reason || 'no reason'})`,
    };
  }

  const phase1 = aiResult.phase_1_structure;
  const structure = aiResult.structure;

  if (!phase1 || !phase1.detected || !structure || !structure.totals) {
    return {
      kind: 'malformed',
      message: 'missing phase_1_structure.detected / structure / structure.totals',
    };
  }

  // ---------- C1 self_check_consistent ----------
  const dt = phase1.detected;
  const tt = structure.totals;
  if (
    dt.big_questions !== tt.big_questions ||
    dt.sub_questions !== tt.sub_questions ||
    dt.answer_positions !== tt.answer_positions
  ) {
    return {
      kind: 'self_check_inconsistent',
      message: `phase_1.detected != structure.totals — detected=${JSON.stringify(dt)} totals=${JSON.stringify(tt)}`,
    };
  }

  // ---------- C2 / C3 / C4 / C5 / C6 逐層走 ----------
  const bigQs = structure.big_questions || [];
  for (const bq of bigQs) {
    // C3 page_number_valid
    if (bq.page_number !== 1 && bq.page_number !== 2) {
      return {
        kind: 'page_number_invalid',
        message: `big_question ${bq.big_q_id} page_number=${JSON.stringify(bq.page_number)} (必為 1 或 2)`,
      };
    }

    for (const sq of bq.sub_questions || []) {
      // C5 type_valid(unknown 合法;禁硬塞 4 種)
      if (!PASS1_TYPE_SET.has(sq.type)) {
        return {
          kind: 'type_invalid',
          message: `sub_question ${sq.sub_q_id} type="${sq.type}" 不在 5 種集合 — 禁止硬塞 4 種,遇新題型必標 "unknown"(對齊 v0.3 拍板 #1)`,
        };
      }

      for (const ap of sq.answer_positions || []) {
        // C2 pos_id_regex
        if (typeof ap.pos_id !== 'string' || !PASS1_POS_ID_REGEX.test(ap.pos_id)) {
          return {
            kind: 'pos_id_invalid',
            message: `pos_id=${JSON.stringify(ap.pos_id)} 不符 Q<X>-<Y>-<letter> 規約`,
          };
        }
        // C4 kind_valid
        if (!PASS1_KIND_SET.has(ap.kind)) {
          return {
            kind: 'kind_invalid',
            message: `pos ${ap.pos_id} kind="${ap.kind}" 不在 number/checkbox`,
          };
        }
        // C6 no_expected_field(防 Pass 1 越權)
        if ('expected' in ap) {
          return {
            kind: 'unexpected_expected_field',
            message: `pos ${ap.pos_id} 上有 expected 欄位 — Pass 1 不可抽答案(那是 Pass 2 的工作)`,
          };
        }
      }
    }
  }

  // ---------- C5b / C5c 前提:extraction_notes 必填 ----------
  const notes = aiResult.extraction_notes;
  if (!notes || typeof notes !== 'object') {
    return {
      kind: 'extraction_notes_missing',
      message: 'extraction_notes 必填(對齊 v0.5 §1.3 嚴格規則最末條:即使無 flag 也必填)',
    };
  }
  const flaggedItems = notes.flagged_items;
  if (!Array.isArray(flaggedItems)) {
    return {
      kind: 'extraction_notes_missing',
      message: 'extraction_notes.flagged_items 必須是 array(無 flag 時為空陣列 [])',
    };
  }

  // ---------- C5c flagged_reason_valid / flagged_scope_valid ----------
  for (const fi of flaggedItems) {
    if (!PASS1_FLAG_REASON_SET.has(fi.reason)) {
      return {
        kind: 'flagged_reason_invalid',
        message: `flagged_item reason="${fi.reason}" 不在 3 種集合(unknown_type / ambiguous_pos_count / other)`,
      };
    }
    if (!PASS1_FLAG_SCOPE_SET.has(fi.scope)) {
      return {
        kind: 'flagged_scope_invalid',
        message: `flagged_item scope="${fi.scope}" 不在 4 種集合(structure / big_question / sub_question / pos)`,
      };
    }
  }

  // ---------- C5b unknown_type_has_flag ----------
  // 收集 type="unknown" 的 sub_question
  const unknownSubQs = new Set();
  for (const bq of bigQs) {
    for (const sq of bq.sub_questions || []) {
      if (sq.type === 'unknown') {
        unknownSubQs.add(sq.sub_q_id);
      }
    }
  }
  // 收集 flagged_items 中 reason="unknown_type" + scope="sub_question" 的 sub_q_id
  const flaggedUnknownSubQs = new Set();
  for (const fi of flaggedItems) {
    if (fi.reason === 'unknown_type' && fi.scope === 'sub_question' && fi.sub_q_id) {
      flaggedUnknownSubQs.add(fi.sub_q_id);
    }
  }
  // 每個 unknown sub_q 必須在 flagged_items 出現(失敗要大聲,對齊 v0.3 拍板 #1)
  for (const subQId of unknownSubQs) {
    if (!flaggedUnknownSubQs.has(subQId)) {
      return {
        kind: 'unknown_type_missing_flag',
        message: `sub_question ${subQId} type="unknown" 但 extraction_notes.flagged_items 內未出現對應紀錄(reason="unknown_type", scope="sub_question", sub_q_id="${subQId}")— 失敗要大聲,不可 silent`,
      };
    }
  }

  return null;
}

// ============================================================================
// v0.6 C1b — totals vs leaf 自報誠實度 (FLAG 不 BLOCK,獨立於 validatePass1Output)
// ============================================================================
//
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.6 §1.4 C1b。
//
// 為什麼新增:Day 3 三份樣本 3/3 都 mismatch(AI 自報 totals 跟 emit leaf 對不上)。
// 現有 C1 只查「detected vs totals」(都是 AI 自報內部一致),不查「totals vs leaf」。
// → C1 過但實際 leaf 跟 totals 差好幾條(第 38 回 -11 pos / s2 -6 / s3 -8)。
//
// 設計鎖點:
// - FLAG 不 BLOCK:3/3 都中,BLOCK 會卡死每份卷
// - 純檢查不 mutate;canonicalize 行為由 canonicalizePass1Totals() 落地
// - 以「實際 emit leaf」為 canonical 真實,自動修 totals + 加 system flag
// - reason='totals_canonicalized'(已加進 PASS1_FLAG_REASON_SET → 通過 C5c)

/**
 * 驗證 AI 自報 totals 是否對得上實際 emit leaf 數。純檢查,不 mutate。
 *
 * @param {Object} aiResult
 * @returns {{ ok: boolean, delta: { reported, actual } | null }}
 *          ok=true 表示對得上;ok=false 帶 delta(reported AI 自報 / actual leaf 真實)
 */
export function validateC1b(aiResult) {
  if (!aiResult?.structure?.big_questions || !aiResult.structure.totals) {
    return { ok: true, delta: null };  // 結構缺欄,留 validatePass1Output 的 'malformed' 抓
  }

  let actualSubQ = 0, actualPos = 0;
  for (const bq of aiResult.structure.big_questions) {
    for (const sq of bq.sub_questions || []) {
      actualSubQ++;
      actualPos += (sq.answer_positions || []).length;
    }
  }
  const actualBigQ = aiResult.structure.big_questions.length;

  const totals = aiResult.structure.totals;
  const reportedBigQ = totals.big_questions;
  const reportedSubQ = totals.sub_questions;
  const reportedPos = totals.answer_positions;

  const ok =
    reportedBigQ === actualBigQ &&
    reportedSubQ === actualSubQ &&
    reportedPos === actualPos;
  if (ok) return { ok: true, delta: null };

  return {
    ok: false,
    delta: {
      reported: {
        big_questions: reportedBigQ,
        sub_questions: reportedSubQ,
        answer_positions: reportedPos,
      },
      actual: {
        big_questions: actualBigQ,
        sub_questions: actualSubQ,
        answer_positions: actualPos,
      },
    },
  };
}

/**
 * 修正 detected + totals 為實際 leaf 數(canonical),返回 flag entry 供 caller
 * push 進 extraction_notes.flagged_items[]。對齊 v0.6 §1.4 C1b auto-canonicalize 行為。
 *
 * Mutates aiResult.phase_1_structure.detected + aiResult.structure.totals。
 *
 * @param {Object} aiResult — Pass 1 parsed output,**會被 mutate**
 * @returns {Object | null} flag entry(scope=structure)或 null(若無需 canonicalize)
 */
export function canonicalizePass1Totals(aiResult) {
  const check = validateC1b(aiResult);
  if (check.ok) return null;

  const { reported, actual } = check.delta;

  // Mutate detected + totals → actual leaf(canonical 取 leaf 真實)
  if (aiResult.phase_1_structure) {
    aiResult.phase_1_structure.detected = { ...actual };
  }
  aiResult.structure.totals = { ...actual };

  const fmt = (v) => (v >= 0 ? `+${v}` : `${v}`);
  const dBigQ = actual.big_questions - reported.big_questions;
  const dSubQ = actual.sub_questions - reported.sub_questions;
  const dPos = actual.answer_positions - reported.answer_positions;

  return {
    scope: 'structure',
    sub_q_id: null,
    pos_id: null,
    reason: 'totals_canonicalized',
    detail: `C1b: AI 自報 totals = {big_q: ${reported.big_questions}, sub_q: ${reported.sub_questions}, pos: ${reported.answer_positions}};實際 emit leaf = {big_q: ${actual.big_questions}, sub_q: ${actual.sub_questions}, pos: ${actual.answer_positions}};delta = (big_q ${fmt(dBigQ)}, sub_q ${fmt(dSubQ)}, pos ${fmt(dPos)});canonical totals + detected 已自動修正為 leaf 真實數`,
  };
}

// ============================================================================
// v0.7 C1c — 用 big_question.scoring 反推 pos / sub_q 數,跟 leaf 比對(FLAG 不 BLOCK)
// ============================================================================
//
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.7 §1.4 C1c。
//
// 為什麼新增:Phase G 教訓 — 教 prompt 拆題判斷有天花板。改走客觀路:卷面印的
// 「每格 X 分,共 XX 分」是 ground truth,簡單除法就能反推 pos / sub_q 數。
//
// 設計鎖點:
// - FLAG 不 BLOCK(對齊 C1b/C7b 機制)
// - 純檢查 + 純 flag,**不 canonicalize**(v0.7 先觀察可靠度,Phase 2 留未來)
// - 3 case 分流(per_unit_type = "格" / "小題" / null)+ 3 防呆(整除 / 加總 / 單位分類)
// - 單位分類防呆 = AI 抽取時主動 flag(prompt 內指示),validator 信任 AI 給的 type

const C1C_EXPECTED_PAPER_TOTAL = 100; // 對齊 Sprint A 鎖定 #3「總分 100」

/**
 * v0.7 C1c 純檢查:對每個 big_question 用 scoring 反推 + 跟 leaf 比對。
 * 純函式,不 mutate;return flag entries 供 caller push。
 *
 * @param {Object} aiResult — Pass 1 parsed output(含 big_question.scoring,v0.7 新增)
 * @returns {{ ok: boolean, flags: Array<Object> }}
 *   - ok: 沒任何 C1c flag 觸發
 *   - flags: 每筆是 extraction_notes.flagged_items[] 格式
 *           { scope, sub_q_id, pos_id, reason, detail }
 */
export function validateC1c(aiResult) {
  const flags = [];
  if (!aiResult?.structure?.big_questions) {
    return { ok: true, flags };
  }

  let totalSumPoints = 0;
  let allHaveTotalPoints = true;

  for (const bq of aiResult.structure.big_questions) {
    const scoring = bq.scoring;
    if (!scoring || typeof scoring.total_points !== 'number') {
      // scoring 缺欄 → 跳過該 big_q;C1c 不負責 flag missing scoring(v0.7 spec 範圍外)
      allHaveTotalPoints = false;
      continue;
    }
    totalSumPoints += scoring.total_points;

    const actualSubQ = (bq.sub_questions || []).length;
    let actualPos = 0;
    for (const sq of bq.sub_questions || []) {
      actualPos += (sq.answer_positions || []).length;
    }

    const t = scoring.total_points;
    const u = scoring.per_unit_points;
    const type = scoring.per_unit_type;

    // ---------- Case 1: per_unit_type === "格" ----------
    if (type === '格' && typeof u === 'number' && u > 0) {
      if (t % u !== 0) {
        flags.push({
          scope: 'big_question',
          sub_q_id: null,
          pos_id: null,
          reason: 'scoring_not_divisible',
          detail: `C1c: big_q=${bq.big_q_id} total_points=${t} per_unit_points=${u} (per_unit_type="格") 除不盡(${t}/${u}=${t / u});可能配分讀錯 / 非均一配分(前後格各 X / Y 分);跳過 pos 檢查,退回視覺拆題`,
        });
      } else {
        const derivedPos = t / u;
        if (derivedPos !== actualPos) {
          flags.push({
            scope: 'big_question',
            sub_q_id: null,
            pos_id: null,
            reason: 'pos_count_mismatch_with_scoring',
            detail: `C1c: big_q=${bq.big_q_id} scoring 推導 pos 數 = ${t}/${u} = ${derivedPos};實際 emit leaf pos 數 = ${actualPos};delta = ${actualPos - derivedPos}(AI 拆題跟配分對不上,需人工複核哪個對)`,
          });
        }
      }
    }
    // ---------- Case 2: per_unit_type === "小題" ----------
    else if (type === '小題' && typeof u === 'number' && u > 0) {
      if (t % u !== 0) {
        flags.push({
          scope: 'big_question',
          sub_q_id: null,
          pos_id: null,
          reason: 'scoring_not_divisible',
          detail: `C1c: big_q=${bq.big_q_id} total_points=${t} per_unit_points=${u} (per_unit_type="小題") 除不盡(${t}/${u}=${t / u});跳過 sub_q 檢查`,
        });
      } else {
        const derivedSubQ = t / u;
        if (derivedSubQ !== actualSubQ) {
          flags.push({
            scope: 'big_question',
            sub_q_id: null,
            pos_id: null,
            reason: 'sub_q_count_mismatch_with_scoring',
            detail: `C1c: big_q=${bq.big_q_id} scoring 推導 sub_q 數 = ${t}/${u} = ${derivedSubQ};實際 emit sub_q 數 = ${actualSubQ};delta = ${actualSubQ - derivedSubQ}(可能 AI 幻覺多 sub_q 或漏拆;對應 s3 Q1-5 phantom 案例)`,
          });
        }
      }
    }
    // ---------- Case 3: per_unit_type === null(只給總分) ----------
    else if (type === null || type === undefined) {
      if (actualPos > 1) {
        flags.push({
          scope: 'big_question',
          sub_q_id: null,
          pos_id: null,
          reason: 'single_pos_expected_but_multiple',
          detail: `C1c: big_q=${bq.big_q_id} scoring 只給 total_points=${t}(per_unit_type=null),預期單一 pos;但實際 emit ${actualPos} 個 pos;可能 (a) 該大題實際有分小題但配分未印 (b) AI 抽配分時漏抓 per_unit_points`,
        });
      }
    }
    // ---------- else: per_unit_type 不在 {"格", "小題", null} — 跳過(留 AI flag 或 caller 處理) ----------
  }

  // ---------- 防呆 2: 加總檢查(對齊 Sprint A 鎖定 #3「總分 100」)----------
  if (allHaveTotalPoints && aiResult.structure.big_questions.length > 0) {
    if (totalSumPoints !== C1C_EXPECTED_PAPER_TOTAL) {
      flags.push({
        scope: 'structure',
        sub_q_id: null,
        pos_id: null,
        reason: 'scoring_total_mismatch',
        detail: `C1c 防呆 2: 卷面所有大題 total_points 加總 = ${totalSumPoints},不等於預期滿分 ${C1C_EXPECTED_PAPER_TOTAL}(對齊 Sprint A 鎖定 #3「總分 100」);可能 (a) 某大題配分讀錯 (b) 本卷總分非 100(罕見);需人工確認`,
      });
    }
  }

  return { ok: flags.length === 0, flags };
}

/**
 * 把 C1c 觸發的 flag 結果 push 進 aiResult.extraction_notes.flagged_items[]。
 * Mutates aiResult.extraction_notes。
 *
 * @param {Object} aiResult
 * @returns {number} 推進去的 flag 數(0 表示無觸發)
 */
export function applyC1cFlags(aiResult) {
  const { flags } = validateC1c(aiResult);
  if (flags.length === 0) return 0;
  if (!aiResult.extraction_notes) {
    aiResult.extraction_notes = { summary: '', flagged_items: [] };
  }
  if (!Array.isArray(aiResult.extraction_notes.flagged_items)) {
    aiResult.extraction_notes.flagged_items = [];
  }
  for (const f of flags) {
    aiResult.extraction_notes.flagged_items.push(f);
  }
  return flags.length;
}

// ============================================================================
// v0.7.1 — hasFullC1cEndorsement (driver fallback 閘門)
// ============================================================================
//
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.7.1 spec §2.2 條 4。
//
// 為什麼新增:
// - validateC1c(aiResult).ok === true 只保證「沒任何 flag」(includes mismatch /
//   not_divisible / single_pos / total_mismatch),但**沒覆蓋驗證**的 big_q
//   (缺 scoring / 缺 total_points)被 continue 跳過,仍會回 ok=true。
// - v0.7.1 driver fallback 要求「主動、全覆蓋的背書」:每個 big_q 都被 scoring
//   實際驗證過且全對,沒任何被跳過。
// - 純函式,return boolean,**不 mutate**。
//
// 跟 validateC1c 的關係:
//   validateC1c(p).ok === true  ≢  hasFullC1cEndorsement(p) === true
//   後者更嚴 (需每個 big_q 都被驗 + 整除 + match + sum=100)。

const C1C_PAPER_TOTAL_FOR_ENDORSEMENT = 100; // 對齊 Sprint A 鎖定 #3

/**
 * 檢查 aiResult 是否被 C1c **主動、全覆蓋**背書(每個 big_q 都被 scoring 驗過 + 全對)。
 *
 * @param {Object} aiResult — Pass 1 parsed output
 * @returns {boolean} true 表「全結構背書乾淨」;false 表「至少一個 big_q 沒被驗證 / 或有 mismatch / 或加總不對 100」
 */
export function hasFullC1cEndorsement(aiResult) {
  if (!aiResult?.structure?.big_questions || !Array.isArray(aiResult.structure.big_questions)) {
    return false;
  }
  const bigQs = aiResult.structure.big_questions;
  if (bigQs.length === 0) return false;

  let sumTotal = 0;
  for (const bq of bigQs) {
    const sc = bq.scoring;
    if (!sc || typeof sc.total_points !== 'number') return false; // 缺 scoring 或 total_points
    sumTotal += sc.total_points;

    const actualSubQ = (bq.sub_questions || []).length;
    let actualPos = 0;
    for (const sq of bq.sub_questions || []) {
      actualPos += (sq.answer_positions || []).length;
    }

    const t = sc.total_points;
    const u = sc.per_unit_points;
    const type = sc.per_unit_type;

    if (type === '格') {
      if (typeof u !== 'number' || u <= 0) return false;
      if (t % u !== 0) return false;                  // 除不盡 = 無法驗證
      if (t / u !== actualPos) return false;           // mismatch
    } else if (type === '小題') {
      if (typeof u !== 'number' || u <= 0) return false;
      if (t % u !== 0) return false;
      if (t / u !== actualSubQ) return false;
    } else if (type === null || type === undefined) {
      if (actualPos !== 1) return false;               // single_pos 預期
    } else {
      return false;                                    // unknown type
    }
  }

  // 加總檢查(對齊 Sprint A 鎖定 #3「總分 100」)
  if (sumTotal !== C1C_PAPER_TOTAL_FOR_ENDORSEMENT) return false;

  return true;
}
