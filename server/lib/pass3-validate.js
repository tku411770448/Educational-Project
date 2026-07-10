// server/lib/pass3-validate.js
//
// Pass 3（配分）輸出的後處理驗證器
// 對齊 docs/BLUEPRINT_PASS3_PROMPT.md §4.1（server 後處理職責）
//       docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4（配分下放）+ §4.5（fallback）
//
// 本檔職責：
//   1. validatePass3Output()  — 欄位完整性 + source 合法值驗證（不含 pos 下放）
//   2. checkPosCountVsPoints() — sum_check 後處理：「每格X分共XX分」推算 pos 數，
//      與拆格結果比對，不符輸出 system flag pos_count_vs_points_mismatch
//
// 不負責：
//   - pos 層配分下放（§4.4 案例 1-7 的均分邏輯）— 留 server 後處理主流程
//   - round 層 sum=100 驗證（§4.6）— 留 assessment-level trigger
//   - fallback 算式（§4.5）— 留 server 後處理
//
// 通過回傳 null；失敗回傳 { kind, message }（對齊 pass1-validate.js pattern）。

export const PASS3_VALID_SOURCES = new Set([
  'publisher_explicit',
  'publisher_derived',
]);

/**
 * 加總對帳容差 — derive-subq-points.mjs Math.round((bigTotal / count) * 100) / 100
 * 對不整除值會產生 ±0.01-0.03 浮點漂移(例:14/3 = 4.67 × 3 = 14.01)。
 * 0.05 容差放過浮點誤差,真實算錯(>=0.1 級)仍 fire mismatch flag。
 */
export const POINT_SUM_EPSILON = 0.05;

/**
 * 驗證 Pass 3 prompt 輸出的結構完整性。
 * @param {object} output - parsed Pass 3 JSON
 * @param {object} pass1Structure - Pass 1 structure（用於比對 ID 合法性）
 * @returns {{ kind: string, message: string } | null}
 */
export function validatePass3Output(output, pass1Structure) {
  if (!output || typeof output !== 'object') {
    return { kind: 'pass3_invalid_json', message: 'Pass 3 輸出不是物件' };
  }

  // 三個頂層欄位必存在
  if (!Array.isArray(output.explicit_marks)) {
    return { kind: 'pass3_missing_explicit_marks', message: 'explicit_marks 欄位缺失或非陣列' };
  }
  if (!Array.isArray(output.interpreted_points)) {
    return { kind: 'pass3_missing_interpreted_points', message: 'interpreted_points 欄位缺失或非陣列' };
  }
  if (!output.sum_check || typeof output.sum_check !== 'object') {
    return { kind: 'pass3_missing_sum_check', message: 'sum_check 欄位缺失或非物件' };
  }

  // sum_check 必要欄位
  const { sum_check } = output;
  if (typeof sum_check.sum !== 'number') {
    return { kind: 'pass3_sum_check_invalid', message: 'sum_check.sum 必須是數字' };
  }
  if (!Array.isArray(sum_check.missing_big_q_ids)) {
    return { kind: 'pass3_sum_check_invalid', message: 'sum_check.missing_big_q_ids 必須是陣列' };
  }

  // 收集合法 ID 集合（從 Pass 1 structure）
  const validIds = _collectValidIds(pass1Structure);

  // 驗證 explicit_marks
  for (const mark of output.explicit_marks) {
    if (!mark.location || typeof mark.location !== 'string') {
      return { kind: 'pass3_invalid_explicit_mark', message: `explicit_mark 缺 location: ${JSON.stringify(mark)}` };
    }
    if (!('raw_text' in mark)) {
      return { kind: 'pass3_invalid_explicit_mark', message: `explicit_mark 缺 raw_text: ${JSON.stringify(mark)}` };
    }
    if (!mark.applies_to || typeof mark.applies_to !== 'string') {
      return { kind: 'pass3_invalid_explicit_mark', message: `explicit_mark 缺 applies_to: ${JSON.stringify(mark)}` };
    }
    if (mark.applies_to !== 'page' && !validIds.has(mark.applies_to)) {
      return {
        kind: 'pass3_unknown_id',
        message: `explicit_mark.applies_to "${mark.applies_to}" 不在 structure 內`,
      };
    }
  }

  // 驗證 interpreted_points
  for (const pt of output.interpreted_points) {
    const hasQid = 'big_q_id' in pt || 'sub_q_id' in pt;
    if (!hasQid) {
      return { kind: 'pass3_invalid_interpreted_point', message: `interpreted_point 缺 big_q_id 或 sub_q_id: ${JSON.stringify(pt)}` };
    }
    const id = pt.big_q_id ?? pt.sub_q_id;
    if (!validIds.has(id)) {
      return {
        kind: 'pass3_unknown_id',
        message: `interpreted_point ID "${id}" 不在 structure 內`,
      };
    }
    // source 合法值
    if (pt.source !== null && !PASS3_VALID_SOURCES.has(pt.source)) {
      return {
        kind: 'pass3_invalid_source',
        message: `interpreted_point source "${pt.source}" 非合法值（只允許 publisher_explicit / publisher_derived / null）`,
      };
    }
    // publisher_points null 時 source 必為 null，confidence 必為 "none"
    if (pt.publisher_points === null) {
      if (pt.source !== null) {
        return {
          kind: 'pass3_null_points_source_mismatch',
          message: `ID "${id}"：publisher_points=null 時 source 必為 null，實際為 "${pt.source}"`,
        };
      }
      if (pt.confidence !== 'none') {
        return {
          kind: 'pass3_null_points_confidence_mismatch',
          message: `ID "${id}"：publisher_points=null 時 confidence 必為 "none"，實際為 "${pt.confidence}"`,
        };
      }
    }
  }

  return null; // 通過
}

/**
 * sum_check 後處理：
 * 對 interpreted_points 內每個「(每格 X 分，共 Y 分)」型態的 big_q，
 * 計算 Y ÷ X 推算出版社隱含的 pos 數，與 Pass 1 拆格的實際 pos 數比對。
 * 不符時輸出 system flag pos_count_vs_points_mismatch。
 *
 * 僅在 sum_check.notes 含「pos 層配分」字樣的 big_q 執行（即走過 c' 路徑的 big_q）。
 *
 * @param {object} output - validated Pass 3 output
 * @param {object} pass1Structure - Pass 1 structure
 * @returns {{ flags: Array<{ big_q_id: string, kind: string, detail: string }> }}
 */
export function checkPosCountVsPoints(output, pass1Structure) {
  const flags = [];

  if (!output?.interpreted_points || !pass1Structure?.big_questions) {
    return { flags };
  }

  // 建 big_q → pos 數對照（從 Pass 1）
  const bigQPosCount = {};
  for (const bq of pass1Structure.big_questions) {
    let posCount = 0;
    for (const sq of (bq.sub_questions ?? [])) {
      posCount += (sq.answer_positions ?? []).length;
    }
    bigQPosCount[bq.big_q_id] = posCount;
  }

  // 找走 c' 路徑的 big_q：big_q 有 publisher_points + 所有 sub_q 為 null
  // 依 BLUEPRINT_PASS3_PROMPT §2 規則 (c')，notes 會含「pos 層配分」字樣
  const notes = output.sum_check?.notes ?? '';
  const cPrimeBigQIds = new Set();
  for (const pt of output.interpreted_points) {
    if ('big_q_id' in pt && pt.publisher_points !== null) {
      const id = pt.big_q_id;
      // 確認此 big_q 的所有 sub_q 都是 null（c' 特徵）
      const subQPts = output.interpreted_points.filter(
        (p) => 'sub_q_id' in p && p.sub_q_id.startsWith(id + '-') && p.publisher_points === null
      );
      const hasAnySubQ = output.interpreted_points.some(
        (p) => 'sub_q_id' in p && p.sub_q_id.startsWith(id + '-')
      );
      if (hasAnySubQ && subQPts.length > 0 && notes.includes('pos 層配分')) {
        cPrimeBigQIds.add(id);
      }
    }
  }

  // 對每個 c' 路徑 big_q，從 explicit_marks 找 raw_text 裡的 per_pos 分數
  for (const bigQId of cPrimeBigQIds) {
    const mark = output.explicit_marks.find((m) => m.applies_to === bigQId && m.raw_text);
    if (!mark) continue;

    // 解析「每格 X 分，共 Y 分」或「每個答案 X 分，共 Y 分」等型態
    const match = mark.raw_text.match(/每[格個答案]+\s*(\d+)\s*分[，,、]?\s*共\s*(\d+)\s*分/);
    if (!match) continue;

    const perPos = parseInt(match[1], 10);
    const totalY = parseInt(match[2], 10);

    if (perPos === 0) continue;

    const impliedPos = Math.round(totalY / perPos);
    const actualPos = bigQPosCount[bigQId];

    if (actualPos === undefined) continue;

    if (impliedPos !== actualPos) {
      flags.push({
        big_q_id: bigQId,
        kind: 'pos_count_vs_points_mismatch',
        detail: `出版社標註「每格 ${perPos} 分，共 ${totalY} 分」→ 隱含 pos 數 ${impliedPos}，但 Pass 1 拆格實際 ${actualPos} pos。可能有 pos 不計分（如 checkbox 干擾選項）或拆格有誤，請人工複核。`,
      });
    }
  }

  return { flags };
}

/**
 * Reconcile point sums across pos / sub_q / big_q / page levels.
 *
 * 對齊 docs/SPEC_tr1_accuracy_fixes.md §1（Phase 1a ①）：
 * - Layer 1: Σ pos.points === sub_q.publisher_points（sub 層，非 null 才驗）
 * - Layer 2: Σ sub_q.publisher_points === big_q.publisher_points（big 層，非 null 才驗）
 * - Layer 3: Σ big_q.publisher_points === page_total（page total 已知才驗；不硬性 =100）
 * - 任一層為 null（未知）→ 不對帳該層，改 emit points_unresolved flag
 * - 不符（|delta| > POINT_SUM_EPSILON = 0.05）→ emit point_sum_mismatch + needs_human
 *   （epsilon 容差放過 derive-subq-points 浮點漂移；delta 仍存原值供 audit）
 * - 純讀 + 加 flag，絕不改 blueprint 內容（catch-only；fix 是 §2/§3 的事）
 *
 * 兼容現況：§2 derive-pos-points.mjs 尚未實作 → answer_positions[i].points 不存在
 * → Layer 1 整批 emit points_unresolved（level='pos'），Layer 2/3 仍能驗。
 *
 * page_total 來源：pass3.sum_check.expected（卷面印的「滿分 X」；未知時不視為錯）。
 *
 * @param {object} blueprint - 含 pass1.structure 與 pass3 的物件（本機 R*.json 格式）
 * @returns {{ flags: Array<object>, summary: { checks_run: number, mismatches: number, unresolved: number } }}
 *
 * flag 型別：
 *   { type: 'point_sum_mismatch', level: 'sub_q'|'big_q'|'page', id?, expected, actual, delta, needs_human: true }
 *   { type: 'points_unresolved',  level: 'pos'|'sub_q'|'big_q', id?, reason }
 *   { type: 'page_total_unknown', actual_sum }    （資訊性，非錯）
 */
export function reconcilePointSums(blueprint) {
  const flags = [];
  const summary = { checks_run: 0, mismatches: 0, unresolved: 0 };

  const bqs = blueprint?.pass1?.structure?.big_questions;
  if (!Array.isArray(bqs) || bqs.length === 0) {
    return { flags, summary };
  }

  // 建 Pass 3 publisher_points 對照表
  const points = blueprint?.pass3?.interpreted_points ?? [];
  const bigQPoints = {};   // big_q_id -> publisher_points (number | null | undefined)
  const subQPoints = {};   // sub_q_id -> publisher_points
  for (const pt of points) {
    if ('big_q_id' in pt) bigQPoints[pt.big_q_id] = pt.publisher_points;
    else if ('sub_q_id' in pt) subQPoints[pt.sub_q_id] = pt.publisher_points;
  }

  const pageTotal = blueprint?.pass3?.sum_check?.expected ?? null;

  // ──── Layer 1: pos → sub_q ────
  for (const bq of bqs) {
    for (const sq of (bq.sub_questions ?? [])) {
      const sqId = sq.sub_q_id;
      const sqPts = subQPoints[sqId];
      if (sqPts === null || sqPts === undefined) continue;  // sub_q 未知 → Layer 2 處理

      const positions = sq.answer_positions ?? [];
      const posPts = positions.map(p => p.points);
      const allPosHavePts = posPts.length > 0 && posPts.every(v => typeof v === 'number');

      if (!allPosHavePts) {
        flags.push({
          type: 'points_unresolved',
          level: 'pos',
          id: sqId,
          reason: positions.length === 0
            ? 'no answer_positions'
            : 'answer_positions[*].points missing (待 §2 derive-pos-points)',
        });
        summary.unresolved++;
        continue;
      }

      summary.checks_run++;
      const actual = posPts.reduce((s, v) => s + v, 0);
      const delta = actual - sqPts;
      if (Math.abs(delta) > POINT_SUM_EPSILON) {
        flags.push({
          type: 'point_sum_mismatch',
          level: 'sub_q',
          id: sqId,
          expected: sqPts,
          actual,
          delta,
          needs_human: true,
        });
        summary.mismatches++;
      }
    }
  }

  // ──── Layer 2: sub_q → big_q ────
  for (const bq of bqs) {
    const bqId = bq.big_q_id;
    const bqPts = bigQPoints[bqId];
    if (bqPts === null || bqPts === undefined) {
      flags.push({
        type: 'points_unresolved',
        level: 'big_q',
        id: bqId,
        reason: 'big_q publisher_points is null/missing',
      });
      summary.unresolved++;
      continue;
    }

    const subList = bq.sub_questions ?? [];
    const subPts = subList.map(sq => subQPoints[sq.sub_q_id]);
    const allSubHavePts = subPts.length > 0 && subPts.every(v => typeof v === 'number');

    if (!allSubHavePts) {
      flags.push({
        type: 'points_unresolved',
        level: 'sub_q',
        id: bqId,
        reason: `big_q ${bqId} 內有 sub_q 未知 publisher_points`,
      });
      summary.unresolved++;
      continue;
    }

    summary.checks_run++;
    const actual = subPts.reduce((s, v) => s + v, 0);
    const delta = actual - bqPts;
    if (Math.abs(delta) > POINT_SUM_EPSILON) {
      flags.push({
        type: 'point_sum_mismatch',
        level: 'big_q',
        id: bqId,
        expected: bqPts,
        actual,
        delta,
        needs_human: true,
      });
      summary.mismatches++;
    }
  }

  // ──── Layer 3: big_q → page_total ────
  const allBigPts = bqs.map(bq => bigQPoints[bq.big_q_id]);
  const allBigHavePts = allBigPts.length > 0 && allBigPts.every(v => typeof v === 'number');

  if (allBigHavePts) {
    const actualSum = allBigPts.reduce((s, v) => s + v, 0);
    if (pageTotal === null) {
      flags.push({ type: 'page_total_unknown', actual_sum: actualSum });
    } else {
      summary.checks_run++;
      const delta = actualSum - pageTotal;
      if (Math.abs(delta) > POINT_SUM_EPSILON) {
        flags.push({
          type: 'point_sum_mismatch',
          level: 'page',
          expected: pageTotal,
          actual: actualSum,
          delta,
          needs_human: true,
        });
        summary.mismatches++;
      }
    }
  }
  // 若 big_q 有缺值，Layer 2 已 emit points_unresolved，這裡不重複

  return { flags, summary };
}

/**
 * 收集 Pass 1 structure 內所有合法的 big_q_id / sub_q_id 集合。
 * @param {object} structure
 * @returns {Set<string>}
 */
function _collectValidIds(structure) {
  const ids = new Set();
  if (!structure?.big_questions) return ids;
  for (const bq of structure.big_questions) {
    if (bq.big_q_id) ids.add(bq.big_q_id);
    for (const sq of (bq.sub_questions ?? [])) {
      if (sq.sub_q_id) ids.add(sq.sub_q_id);
    }
  }
  return ids;
}
