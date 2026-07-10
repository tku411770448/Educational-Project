// server/lib/grading-flag-store.js
//
// Sprint B1-Grade Pass 4 — Grading flag store(**獨立 schema, 不擴 flag-store.js 既有 11 keys**)
// 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md v0.2 §3.3 + lock-point #4 / E
//
// 設計鎖點(對齊 v0.2):
// - 跟 Pass 1/2 flag-store.js 完全 separate(不同 helper / 不同 path / 不同 schema)
// - 13~15 keys 含 grading_flag_id / blueprint_id / student_id / upstream_pass2_reason 等 grading-specific 欄
// - 跨 student namespace by file path(blueprint_id + student_id)
// - 不沾 transformPass1Flags / transformPass2Flags(分離 audit 軌跡)

import { randomUUID } from 'crypto';
import { dirname } from 'path';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { PASS4_TRANSCRIPTION_FLAG_REASON_SET, PASS4_COMPARATOR_FLAG_REASON_SET } from './pass4-grading-validate.js';

// ============================================================================
// source 推斷:依 flag.reason 決定 source 是 transcription 還是 comparator
// ============================================================================
function inferSource(flagReason) {
  // 共用 alias (illegible / blank / image_marking_out_of_scope / unknown_type):
  // 在 grading 階段這些都由 code 端推斷出來(從 AI flag 帶過來 + comparator 旁路),
  // 一律標 source='pass4_grading_comparator'(grading 落地後,flag 在 grading_notes 內)
  // pure comparator-only reasons:
  //   ambiguous_match / expected_missing / sub_q_mixed_verdict / other (含 alias)
  if (PASS4_COMPARATOR_FLAG_REASON_SET.has(flagReason)) {
    return 'pass4_grading_comparator';
  }
  if (PASS4_TRANSCRIPTION_FLAG_REASON_SET.has(flagReason)) {
    return 'pass4_grading_transcription';
  }
  return 'pass4_grading_other';
}

// ============================================================================
// transformGradingFlags
// ============================================================================

/**
 * 從 grading_result(對齊 §3.2 schema)轉成獨立 §3.3 schema 的 flag row 陣列。
 *
 * 對齊 lock-point #4 + #5:
 * - 13~15 keys 獨立 schema(不擴 flag-store.js 11 keys)
 * - upstream_pass2_reason 從 flag.upstream_pass2_reason 帶上來(若有)
 *
 * @param {Object} gradingResult - gradeWithBlueprint() 回傳
 * @param {string} blueprintId
 * @param {string} studentId
 * @param {Object} [pass1Structure] - 可選, 用來補 page_number / big_q_id 等(若 flag 內已有則優先用 flag 的)
 * @returns {Array<Object>} grading flag rows
 */
export function transformGradingFlags(gradingResult, blueprintId, studentId, pass1Structure = null) {
  if (!gradingResult || !blueprintId || !studentId) {
    throw new Error('transformGradingFlags: gradingResult / blueprintId / studentId all required');
  }
  const flags = gradingResult.grading_notes?.flagged_items || [];
  const nowIso = new Date().toISOString();

  // 建 pos → metadata index(用來補 big_q_id / page_number 若 flag 沒帶)
  const posMeta = new Map();  // pos_id → { big_q_id, sub_q_id, page_number }
  for (const bq of pass1Structure?.structure?.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      for (const pos of sq.answer_positions || []) {
        posMeta.set(pos.pos_id, {
          big_q_id: bq.big_q_id,
          sub_q_id: sq.sub_q_id,
          page_number: bq.page_number,
        });
      }
    }
  }
  // sub_q → big_q_id index
  const subQToBigQ = new Map();
  for (const bq of pass1Structure?.structure?.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      subQToBigQ.set(sq.sub_q_id, { big_q_id: bq.big_q_id, page_number: bq.page_number });
    }
  }

  return flags.map((f) => {
    let bigQId = f.big_q_id || null;
    let pageNumber = f.page_number || null;
    if (f.pos_id && posMeta.has(f.pos_id)) {
      const m = posMeta.get(f.pos_id);
      if (bigQId === null) bigQId = m.big_q_id;
      if (pageNumber === null) pageNumber = m.page_number;
    } else if (f.sub_q_id && subQToBigQ.has(f.sub_q_id)) {
      const m = subQToBigQ.get(f.sub_q_id);
      if (bigQId === null) bigQId = m.big_q_id;
      if (pageNumber === null) pageNumber = m.page_number;
    }

    return {
      grading_flag_id: randomUUID(),
      blueprint_id: blueprintId,
      student_id: studentId,
      scope: f.scope,
      big_q_id: bigQId,
      sub_q_id: f.sub_q_id || null,
      pos_id: f.pos_id || null,
      page_number: pageNumber,
      source: inferSource(f.reason),
      reason: f.reason,
      detail: f.detail || '',
      upstream_pass2_reason: f.upstream_pass2_reason || null,
      status: 'pending',
      resolution: null,
      created_at: nowIso,
    };
  });
}

// ============================================================================
// 檔路徑 + append
// ============================================================================

/**
 * Grading flag 檔路徑模板:`logs/sprint-b-b1-grading-flags-<blueprint_id>-<student_id>.json`
 * 對齊 §3.3 v0.2:namespace by blueprint + student
 */
export function gradingFlagFilePath(blueprintId, studentId) {
  return `logs/sprint-b-b1-grading-flags-${blueprintId}-${studentId}.json`;
}

/**
 * 把 grading flag rows 加進檔(read-modify-write;檔不存在則建立)。
 * 若 rows 為空, 什麼都不做(避免建空檔)。
 *
 * @param {string} filePath
 * @param {Array<Object>} rows
 */
export function appendGradingFlagsToFile(filePath, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const dir = dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  let existing = [];
  if (existsSync(filePath)) {
    try {
      const raw = readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }
  const merged = [...existing, ...rows];
  writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf-8');
}
