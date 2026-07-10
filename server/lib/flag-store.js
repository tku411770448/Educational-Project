// server/lib/flag-store.js
//
// Sprint B Day 2 — B1 Flag 儲存層(對齊 v0.5 §4.5)
//
// 設計鎖點:
// - AI 輸出格式不改:Pass 1 用 flagged_items[]、Pass 2 用 flagged_positions[]
// - server 落地時轉成 §4.5 統一 row schema(11 欄)存 JSON 檔
// - JSON 檔每份 blueprint 一個:`logs/sprint-b-b1-flags-<blueprint_id>.json`
// - status 預設 pending;resolution 預設 null
// - page_number / sub_q_id 從 Pass 1 structure 反查(避免 AI 重新填會跟 Pass 1 不一致)
// - v0.3-v0.4 階段先 JSON 檔,通過收尾條件後再評估上 DB(對齊 v0.5 §8.14)
// - 不建跨單元 inbox UI(留 Sprint C)— 本檔只負責「存」,UI 不在此

import { randomUUID } from 'crypto';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

/**
 * Pass 1 flagged_items reason 集合(對齊 v0.5 §1.2 + §1.4 C5c)
 * Pass 2 flagged_positions reason 集合(對齊 v0.5 §2.2 + §2.4 C6)
 * (此處不重複定義,引用 pass1-validate.js / pass2-validate.js 內的常數即可)
 */

/**
 * 攤平 structure 為查表(pos_id → page_number / sub_q_id / big_q_id)
 * Pass 1 / Pass 2 通用
 *
 * @param {Object} structure
 * @returns {{posLookup: Map, subQLookup: Map, bigQLookup: Map}}
 */
function buildStructureLookup(structure) {
  const posLookup = new Map(); // pos_id → { sub_q_id, page_number, big_q_id }
  const subQLookup = new Map(); // sub_q_id → { page_number, big_q_id }
  const bigQLookup = new Map(); // big_q_id → { page_number }
  for (const bq of structure?.big_questions || []) {
    bigQLookup.set(bq.big_q_id, { page_number: bq.page_number });
    for (const sq of bq.sub_questions || []) {
      subQLookup.set(sq.sub_q_id, { page_number: bq.page_number, big_q_id: bq.big_q_id });
      for (const ap of sq.answer_positions || []) {
        posLookup.set(ap.pos_id, {
          sub_q_id: sq.sub_q_id,
          page_number: bq.page_number,
          big_q_id: bq.big_q_id,
        });
      }
    }
  }
  return { posLookup, subQLookup, bigQLookup };
}

/**
 * Pass 1 extraction_notes.flagged_items[] → §4.5 row[]
 *
 * AI 輸出格式:{ scope, sub_q_id, pos_id, reason, detail }
 * Row schema (§4.5):{ flag_id, blueprint_id, page_number, pos_id, sub_q_id, source, reason, detail, status, resolution, created_at }
 *
 * page_number 推導:
 *   scope=structure → null(跨頁 / 整份卷面)
 *   scope=big_question / sub_question / pos → 從 Pass 1 structure 反查對應 big_q.page_number
 *
 * @param {Object} pass1Result - callPass1API() 回傳的 parsed
 * @param {string} blueprintId - 對應 blueprints row 的 logical key
 * @returns {Array<Object>} rows
 */
export function transformPass1Flags(pass1Result, blueprintId) {
  const lookup = buildStructureLookup(pass1Result?.structure);
  const flags = pass1Result?.extraction_notes?.flagged_items || [];
  const now = new Date().toISOString();

  return flags.map((f) => {
    let pageNumber = null;
    let posId = f.pos_id || null;
    let subQId = f.sub_q_id || null;

    if (f.scope === 'pos' && posId) {
      const p = lookup.posLookup.get(posId);
      if (p) {
        pageNumber = p.page_number;
        if (!subQId) subQId = p.sub_q_id;
      }
    } else if (f.scope === 'sub_question' && subQId) {
      const s = lookup.subQLookup.get(subQId);
      if (s) pageNumber = s.page_number;
    } else if (f.scope === 'big_question') {
      // big_q_id 可能在 detail 內;Pass 1 spec 沒明列 big_q_id 欄位,留 null
      pageNumber = null;
    }
    // scope=structure → pageNumber 維持 null

    return {
      flag_id: randomUUID(),
      blueprint_id: blueprintId,
      page_number: pageNumber,
      pos_id: posId,
      sub_q_id: subQId,
      source: 'pass1',
      reason: f.reason,
      detail: f.detail || '',
      status: 'pending',
      resolution: null,
      created_at: now,
    };
  });
}

/**
 * Pass 2 extraction_notes.flagged_positions[] → §4.5 row[]
 *
 * AI 輸出格式:{ pos_id, reason, detail }
 * Row schema:同上
 *
 * page_number / sub_q_id 從 Pass 1 structure 反查(Pass 2 C5 保證 Pass 2 不能改 Pass 1 欄位,
 * 從 Pass 1 反查最可靠;Pass 2 自己的 structure 理論上一樣,但保險用 Pass 1)
 *
 * @param {Object} pass2Result - callPass2API() 回傳的 parsed
 * @param {string} blueprintId
 * @param {Object} pass1Structure - 完整 Pass 1 輸出(含 structure)
 * @returns {Array<Object>} rows
 */
export function transformPass2Flags(pass2Result, blueprintId, pass1Structure) {
  const lookup = buildStructureLookup(pass1Structure?.structure);
  const flags = pass2Result?.extraction_notes?.flagged_positions || [];
  const now = new Date().toISOString();

  return flags.map((f) => {
    const posId = f.pos_id || null;
    const p = posId ? lookup.posLookup.get(posId) : null;
    return {
      flag_id: randomUUID(),
      blueprint_id: blueprintId,
      page_number: p?.page_number ?? null,
      pos_id: posId,
      sub_q_id: p?.sub_q_id ?? null,
      source: 'pass2',
      reason: f.reason,
      detail: f.detail || '',
      status: 'pending',
      resolution: null,
      created_at: now,
    };
  });
}

/**
 * Flag 檔路徑模板:`logs/sprint-b-b1-flags-<blueprint_id>.json`
 * (對齊 v0.5 §4.5「先 JSON 檔,通過收尾後再評估上 DB」)
 */
export function flagFilePath(blueprintId) {
  return `logs/sprint-b-b1-flags-${blueprintId}.json`;
}

/**
 * 把 rows 加進 flag 檔(read-modify-write;檔不存在則建立)
 * 若 rows 為空,什麼都不做(避免建空檔)。
 *
 * @param {string} filePath
 * @param {Array<Object>} rows
 */
export function appendFlagsToFile(filePath, rows) {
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
