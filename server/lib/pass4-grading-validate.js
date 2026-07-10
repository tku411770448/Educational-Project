// server/lib/pass4-grading-validate.js
//
// Sprint B1-Grade Pass 4 (Grading Transcription) — AI 端 validator
// 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md v0.3 §4(G1 / G2 / G3 / G6a + NEW G8 + grader 端 NEW G9)
//
// 設計鎖點(對齊 v0.3):
// - return first error(對齊 pass1/pass2-validate.js pattern)
// - G1 transcription 條目的 pos_id 集合須 ≡ blueprint(對齊 §2.2「每個 pos 都要有一筆」)
// - G2 順序對齊 blueprint(對齊 Pass 2 C2)
// - G3 每筆 entry shape valid(student_raw 形狀 / 必填欄齊)
// - G6a needs_human_has_flag (AI 端): student_raw=null 必在 flagged_items[] 出現 + reason 在 transcription set 內
// - **G8 NEW v0.3 (F3)**: phase_1_alignment.self_check_notes 含 PASS4_MISMATCH_KEYWORDS → kind='student_paper_mismatch_suspected', caller (driver) exit 1 不 retry (對齊 §0.3 + §7.4 mismatch case)
// - retry 策略: G1/G2/G3/G6a retry 1 次; G8 / 'ai_error' 由 caller 決定不 retry
//
// G4 / G5 / G6b 是 code 端 sanity(在 pass4-grader.js 內 throw,錯=bug);不在這裡
// G9 (transcription_notes hedge keyword 偵測 → grader 端 Step 1.5 強制 needs_human) 在 pass4-grader.js 內;不在這裡

// ============================================================================
// 集合常數
// ============================================================================

// AI 端 transcription flag reason(對齊 v0.3 §4.2 PASS4_TRANSCRIPTION_FLAG_REASON_SET)
export const PASS4_TRANSCRIPTION_FLAG_REASON_SET = new Set([
  'illegible',
  'blank',
  'image_marking_out_of_scope',
  'unknown_type',
  'student_paper_mismatch_suspected', // v0.3 G8: 結構層 mismatch, scope=structure
  'other',
]); // 6 種

// Code 端 comparator flag reason(對齊 §4.2 PASS4_COMPARATOR_FLAG_REASON_SET)
// 含 alias (illegible / blank) — 從 AI 端 transcription flag 帶上來
// v0.4 additive 加 'matching_line_ambiguous'(matching pipeline §10 第 5 步,對齊
// docs/SPEC_matching_pipeline.md §5 (B):match_from pos 學生線追不清 → needs_human)
export const PASS4_COMPARATOR_FLAG_REASON_SET = new Set([
  'ambiguous_match',
  'expected_missing',
  'image_marking_out_of_scope',
  'illegible',
  'blank',
  'sub_q_mixed_verdict',         // v0.2 lock-point #6
  'sorting_high_risk_swap',      // v0.3 F2 主修 = Step 1.6 sorting cascade
  'transcription_uncertain',     // v0.3 F2 輔助 = G9 hedge keyword
  'matching_line_ambiguous',     // v0.4 matching pipeline §5 (B):畫線追蹤不明 → needs_human;絕不猜
  'other',
]); // 10 種

export const PASS4_FLAG_SCOPE_SET = new Set(['structure', 'big_question', 'sub_question', 'pos']);

// ----------------------------------------------------------------------------
// v0.3 NEW keyword sets (對齊 §4.1 G8 / G9 + §4.2)
// ----------------------------------------------------------------------------

// G8 keyword 集 (對齊 user 拍板 2026-06-05 原則「不要收『不是/版本』泛詞」)
// '不是' 拿掉 (正常 paper AI 筆記也常出現「學生不是全部寫完」會誤觸)
// '版本' 收緊成 '不同版本'
// 留下的 6 個都是 AI 講「對齊不對」的具體用詞, 誤觸機率低
// 偵測時 case-insensitive (對 English keyword 'mismatch' 有效;中文無 case)
export const PASS4_MISMATCH_KEYWORDS = new Set([
  '不符',
  '不一致',
  'mismatch',
  '與 pos_list 描述',
  '不同版本',
  '不同回次',
]);

// G9 hedge keyword 集 (對齊 §0.3 v0.3 false positive 防護 — AI 用 hedge 詞表示不確定 → 不該直接 transcribe 進 grading)
export const PASS4_HEDGE_KEYWORDS = new Set([
  '字跡',
  '像',
  '看起來',
  '接近',
  'unclear',
  '不確定',
  '推測',
]);

/**
 * 偵測 text 內是否含 keyword set 任一 (case-insensitive)
 * @returns {string|null} matched keyword (原樣), 或 null
 */
function findKeywordHit(text, keywordSet) {
  if (typeof text !== 'string' || text.length === 0) return null;
  const lower = text.toLowerCase();
  for (const kw of keywordSet) {
    if (lower.includes(kw.toLowerCase())) return kw;
  }
  return null;
}

export { findKeywordHit };

// Verdict 集合(per-pos + per-sub_q 共用)
export const PASS4_POS_VERDICT_SET = new Set(['correct', 'incorrect', 'blank', 'needs_human']);
export const PASS4_SUB_Q_VERDICT_SET = new Set(['correct', 'incorrect', 'needs_human', null]);
// null = per_unit_type='格' / null type (sub_q-level verdict 無意義,計分在 pos 級)

// ============================================================================
// Helpers
// ============================================================================

/**
 * 從 Pass 1 結構抽 ordered pos_id list(對齊 buildPosListFromPass1 順序)
 */
function flattenPass1PosIds(pass1Structure) {
  const ids = [];
  for (const bq of pass1Structure?.structure?.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      for (const pos of sq.answer_positions || []) {
        ids.push(pos.pos_id);
      }
    }
  }
  return ids;
}

// ============================================================================
// validatePass4Transcription
// ============================================================================

/**
 * 驗證 Pass 4 AI 轉錄輸出對齊 v0.2 §4 規則。
 *
 * @param {Object} aiResult - callPass4API() 回傳的 parsed JSON
 * @param {Object} pass1Structure - 已人工核可的 Pass 1 完整輸出
 * @returns {null | { kind: string, message: string }}
 *
 * kind 列舉:
 *   'malformed'                          — 整體結構缺欄位
 *   'ai_error'                           — AI 回傳 error JSON (BLUR / NOT_* 等)
 *   'pos_id_set_mismatch'                — G1 transcription pos_id 集合 != blueprint
 *   'pos_id_order_mismatch'              — G2 順序不一致
 *   'entry_shape_error'                  — G3 某筆 transcription 形狀錯
 *   'extraction_notes_missing'           — G6a 前提: extraction_notes / flagged_items 缺
 *   'needs_human_missing_flag'           — G6a student_raw=null 沒對應 flag
 *   'flagged_reason_invalid'             — G6a flag reason 不在 TRANSCRIPTION set
 *   'flagged_scope_invalid'              — G6a flag scope 不在 4 種集合
 *   'alignment_count_invalid'            — phase_1_alignment 缺欄
 *   'alignment_count_mismatch'           — phase_1_alignment.transcribed_pos_count != transcription.length
 *   'student_paper_mismatch_suspected'   — G8 NEW v0.3 (F3): self_check_notes 含 MISMATCH_KEYWORDS, driver exit 1 不 retry
 */
export function validatePass4Transcription(aiResult, pass1Structure) {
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

  if (aiResult.schema_version !== 'sprint-b-v1') {
    return {
      kind: 'malformed',
      message: `schema_version expected 'sprint-b-v1', got '${aiResult.schema_version}'`,
    };
  }
  if (aiResult.ai_pass !== 'pass_4_grading_transcription') {
    return {
      kind: 'malformed',
      message: `ai_pass expected 'pass_4_grading_transcription', got '${aiResult.ai_pass}'`,
    };
  }

  const transcription = aiResult.transcription;
  const alignment = aiResult.phase_1_alignment;
  const notes = aiResult.extraction_notes;

  if (!transcription || !Array.isArray(transcription)) {
    return { kind: 'malformed', message: 'transcription must be an array' };
  }
  if (!alignment || typeof alignment !== 'object') {
    return { kind: 'alignment_count_invalid', message: 'phase_1_alignment missing' };
  }
  if (!notes || typeof notes !== 'object') {
    return { kind: 'extraction_notes_missing', message: 'extraction_notes missing' };
  }

  // alignment count 欄位
  if (typeof alignment.blueprint_pos_count !== 'number' ||
      typeof alignment.transcribed_pos_count !== 'number') {
    return {
      kind: 'alignment_count_invalid',
      message: 'phase_1_alignment.blueprint_pos_count / transcribed_pos_count must be number',
    };
  }
  if (alignment.transcribed_pos_count !== transcription.length) {
    return {
      kind: 'alignment_count_mismatch',
      message: `phase_1_alignment.transcribed_pos_count=${alignment.transcribed_pos_count} != transcription.length=${transcription.length}`,
    };
  }

  // ---------- G8 student_paper_mismatch_suspected (v0.3 F3) ----------
  // 在 G1 之前偵測 — 即使 AI 強行 fit pos_id 到實際圖片讓 G1 過, self_check_notes
  // 仍會出現「不符 / 不一致 / mismatch 等」mismatch keyword (對齊 Phase J pre-flight
  // paper-38 mismatch story). 偵測到 → exit 1 不 retry, driver 帶解釋
  const selfCheckHit = findKeywordHit(alignment.self_check_notes, PASS4_MISMATCH_KEYWORDS);
  if (selfCheckHit) {
    return {
      kind: 'student_paper_mismatch_suspected',
      message: `G8: phase_1_alignment.self_check_notes 含 mismatch keyword '${selfCheckHit}'; suspected paper ≠ blueprint. self_check_notes (前 200 字): "${(alignment.self_check_notes || '').slice(0, 200)}" — driver 收到此 kind 應 exit 1 不 retry (對齊 spec v0.3 §0.3 + §7.4 mismatch case), 請確認 student paper 確實對應 blueprint, 若是請手動 review 或重新提供照片`,
    };
  }

  // ---------- G1 pos_id_set_matches ----------
  const blueprintPosIds = flattenPass1PosIds(pass1Structure);
  const blueprintSet = new Set(blueprintPosIds);
  const transSet = new Set(transcription.map((t) => t.pos_id));

  if (blueprintSet.size !== transSet.size) {
    return {
      kind: 'pos_id_set_mismatch',
      message: `pos_id set size mismatch: blueprint=${blueprintSet.size} vs transcription=${transSet.size}`,
    };
  }
  for (const id of blueprintSet) {
    if (!transSet.has(id)) {
      return {
        kind: 'pos_id_set_mismatch',
        message: `transcription missing pos_id from blueprint: ${id}`,
      };
    }
  }
  for (const id of transSet) {
    if (!blueprintSet.has(id)) {
      return {
        kind: 'pos_id_set_mismatch',
        message: `transcription has extra pos_id not in blueprint: ${id}`,
      };
    }
  }

  // ---------- G2 pos_id_order_matches ----------
  for (let i = 0; i < blueprintPosIds.length; i++) {
    if (transcription[i].pos_id !== blueprintPosIds[i]) {
      return {
        kind: 'pos_id_order_mismatch',
        message: `pos_id order mismatch at index ${i}: blueprint='${blueprintPosIds[i]}' vs transcription='${transcription[i].pos_id}'`,
      };
    }
  }

  // ---------- G3 entry_shape_valid ----------
  for (let i = 0; i < transcription.length; i++) {
    const t = transcription[i];
    if (typeof t.pos_id !== 'string' ||
        typeof t.sub_q_id !== 'string' ||
        typeof t.big_q_id !== 'string' ||
        typeof t.page_number !== 'number') {
      return {
        kind: 'entry_shape_error',
        message: `transcription[${i}] missing required string/number fields (pos_id / sub_q_id / big_q_id / page_number)`,
      };
    }
    if (t.student_raw !== null && typeof t.student_raw !== 'string') {
      return {
        kind: 'entry_shape_error',
        message: `transcription[${i}].student_raw must be string|null, got ${typeof t.student_raw}`,
      };
    }
    if (t.transcription_notes !== undefined && t.transcription_notes !== null && typeof t.transcription_notes !== 'string') {
      return {
        kind: 'entry_shape_error',
        message: `transcription[${i}].transcription_notes must be string|null|undefined`,
      };
    }
  }

  // ---------- G6a needs_human_has_flag (AI 端) ----------
  const flaggedItems = notes.flagged_items;
  if (!Array.isArray(flaggedItems)) {
    return {
      kind: 'extraction_notes_missing',
      message: 'extraction_notes.flagged_items must be an array',
    };
  }

  // 建 flag 索引: 用 pos_id 為 key(scope=pos 的 flag),sub_q_id / structure scope 另類
  const posFlagSet = new Set();
  for (const f of flaggedItems) {
    if (f.scope === 'pos' && f.pos_id) posFlagSet.add(f.pos_id);
  }

  // 對 student_raw=null 的 pos 檢查 flag 存在
  // (僅 scope=pos 的 flag;sub_question / structure scope 不在此檢查 — 留 G7 人工)
  for (const t of transcription) {
    if (t.student_raw === null) {
      if (!posFlagSet.has(t.pos_id)) {
        // 容忍:若該 pos 對應 sub_q 在 sub_question scope flag 內,也算 covered
        const hasSubQFlag = flaggedItems.some(
          (f) => f.scope === 'sub_question' && f.sub_q_id === t.sub_q_id,
        );
        if (!hasSubQFlag) {
          return {
            kind: 'needs_human_missing_flag',
            message: `transcription pos_id='${t.pos_id}' has student_raw=null but no corresponding flag (scope=pos or scope=sub_question for sub_q_id='${t.sub_q_id}')`,
          };
        }
      }
    }
  }

  // 驗 flag reason / scope 集合
  for (let i = 0; i < flaggedItems.length; i++) {
    const f = flaggedItems[i];
    if (!PASS4_TRANSCRIPTION_FLAG_REASON_SET.has(f.reason)) {
      return {
        kind: 'flagged_reason_invalid',
        message: `flagged_items[${i}].reason='${f.reason}' not in TRANSCRIPTION set (${[...PASS4_TRANSCRIPTION_FLAG_REASON_SET].join('/')})`,
      };
    }
    if (!PASS4_FLAG_SCOPE_SET.has(f.scope)) {
      return {
        kind: 'flagged_scope_invalid',
        message: `flagged_items[${i}].scope='${f.scope}' not in (${[...PASS4_FLAG_SCOPE_SET].join('/')})`,
      };
    }
  }

  // 所有 check 過
  return null;
}
