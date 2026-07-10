// server/lib/pass2-remap-helper.js
//
// Sprint B1-Grade Pass 2 v0.5 → v0.7 hybrid remap helper (NEW v0.3 spec Phase E, F5=5b semi-auto + 兩 guard)
// 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md v0.3 §6.3 + §7.1 caveat
//
// 設計鎖點(對齊 user 2026-06-05 拍板 F5):
// - 5b semi-auto 機制: code 用相似度找「候選」 → user 逐筆 CLI yes/no 確認 (不在本 module 內 — CLI 在 build_hybrid_pass2.mjs 一次性 script)
// - Guard 1 (語意 1:1 配對失敗 → 拒絕 remap):
//     任一 sub_q / pos 對不上 (某版多一個 / 配對 sub_q 內 pos 數不同 / 跨 big_q 才配得上) → blocker, 拒絕產 hybrid
// - Guard 2 (hybrid 縫好仍要過人工核可 expected): 由 caller 流程強制, 本 module 在 audit note 內提醒
// - 明確不做: label 相似度自動套用 (相似度只當「找候選」幫手不當權威; 自動套用錯了 = blueprint 靜默 misalign 全盤錯分)
//
// API:
//   buildHybridPass2Candidate(p1, p2): { proposed_remaps[], blockers[], summary }
//   applyRemaps(p2, approvedRemaps, auditMeta): hybridPass2 (deep clone w/ pos_id remapped + audit note)

// ============================================================================
// Helpers
// ============================================================================

/**
 * Normalize label for similarity comparison.
 * Strips brackets / punctuation / whitespace; case insensitive.
 */
function normalizeLabel(label) {
  return String(label || '')
    .replace(/[（）()「」【】《》〔〕\[\]\s,，。.、:;:;！!？?～~—\-]/g, '')
    .toLowerCase();
}

/**
 * Compute label similarity (character set Jaccard index).
 * Returns 1.0 if exact match after normalize; else intersection/union of unique chars.
 * 注: 相似度只當「找候選」幫手, 不當權威 — F5 拍板明確不做相似度自動套用
 */
function labelSimilarity(a, b) {
  const na = normalizeLabel(a);
  const nb = normalizeLabel(b);
  if (na === nb && na.length > 0) return 1.0;
  if (na.length === 0 || nb.length === 0) return 0;
  const sa = new Set(na);
  const sb = new Set(nb);
  let intersection = 0;
  for (const c of sa) if (sb.has(c)) intersection++;
  const union = new Set([...sa, ...sb]).size;
  return union === 0 ? 0 : intersection / union;
}

function countAllPos(pass2) {
  let n = 0;
  for (const bq of pass2?.structure?.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      n += (sq.answer_positions || []).length;
    }
  }
  return n;
}

// ============================================================================
// buildHybridPass2Candidate
// ============================================================================

/**
 * 用 p1 (Pass 1 v0.7, target structure) + p2 (Pass 2 v0.5-final, source expected map)
 * 跑語意 1:1 配對, 找出 remap 候選. 任一 Guard 1 violation → blockers.
 *
 * **不會自動套用任何 remap** — 只回 candidates 給 caller (CLI script) 逐筆 prompt user 確認.
 *
 * @param {Object} p1 - Pass 1 v0.7 完整 parsed output (target structure)
 * @param {Object} p2 - Pass 2 v0.5 完整 parsed output (source expected map)
 * @param {Object} [opts]
 * @param {number} [opts.similarityThreshold=0.5] - label similarity 取候選的最低門檻 (寬鬆 — user 還要逐筆確認)
 * @returns {{
 *   proposed_remaps: Array<{
 *     from_pos_id: string,        // p2 原 pos_id
 *     to_pos_id: string,          // p1 新 pos_id (target)
 *     sub_q_label: string,        // p1 sub_q label (給 user 看的 context)
 *     similarity: number,         // label 相似度 (0-1)
 *     kind: 'identity_within_subq' | 'cross_subq_within_bigq',
 *     from_sub_q_id?: string,
 *     to_sub_q_id?: string,
 *     expected: Object,           // p2 的 expected (要搬到 hybrid 的內容)
 *   }>,
 *   blockers: Array<{ type: string, detail: string }>,
 *   summary: {
 *     total_p1_pos: number,
 *     total_p2_pos: number,
 *     proposed_remap_count: number,
 *     identity_remap_count: number,
 *     cross_subq_remap_count: number,
 *     blocker_count: number,
 *     can_proceed: boolean,       // blockers.length === 0
 *   }
 * }}
 */
export function buildHybridPass2Candidate(p1, p2, opts = {}) {
  const threshold = opts.similarityThreshold ?? 0.5;
  const remaps = [];
  const blockers = [];

  const p1BigQs = p1?.structure?.big_questions || [];
  const p2BigQs = p2?.structure?.big_questions || [];

  // Index big_qs by big_q_id
  const p1BigQById = new Map(p1BigQs.map((bq) => [bq.big_q_id, bq]));
  const p2BigQById = new Map(p2BigQs.map((bq) => [bq.big_q_id, bq]));

  // Guard 1 sub-check: missing big_q (任一邊有對方沒有 → 拒絕)
  for (const bq of p1BigQs) {
    if (!p2BigQById.has(bq.big_q_id)) {
      blockers.push({
        type: 'missing_big_q',
        detail: `p1 (Pass 1 v0.7) 有 big_q='${bq.big_q_id}' (label='${bq.label || ''}') 但 p2 (Pass 2 v0.5) 缺 — Guard 1: 結構分歧, 拒絕 remap`,
      });
    }
  }
  for (const bq of p2BigQs) {
    if (!p1BigQById.has(bq.big_q_id)) {
      blockers.push({
        type: 'missing_big_q',
        detail: `p2 (Pass 2 v0.5) 有 big_q='${bq.big_q_id}' (label='${bq.label || ''}') 但 p1 (Pass 1 v0.7) 缺 — Guard 1: 結構分歧, 拒絕 remap`,
      });
    }
  }

  // 對每個 p1 big_q, 配對 sub_qs 跟對應 p2 big_q 內的 sub_qs
  // 只考慮 answer_positions.length > 0 的 sub_q (沒 pos 的不需要 expected, 不參與配對)
  for (const p1Bq of p1BigQs) {
    const p2Bq = p2BigQById.get(p1Bq.big_q_id);
    if (!p2Bq) continue; // 已記為 missing_big_q blocker

    const p1SubQs = (p1Bq.sub_questions || []).filter(
      (sq) => (sq.answer_positions || []).length > 0,
    );
    const p2SubQs = (p2Bq.sub_questions || []).filter(
      (sq) => (sq.answer_positions || []).length > 0,
    );

    const p1ById = new Map(p1SubQs.map((sq) => [sq.sub_q_id, sq]));
    const p2ById = new Map(p2SubQs.map((sq) => [sq.sub_q_id, sq]));

    const matchedP1Ids = new Set();
    const matchedP2Ids = new Set();

    // Pass A: 直接 sub_q_id match (最常見 — 結構大部分相同, 只有少數 sub_q 名字換)
    for (const p1Sq of p1SubQs) {
      if (!p2ById.has(p1Sq.sub_q_id)) continue;
      const p2Sq = p2ById.get(p1Sq.sub_q_id);
      const p1PosLen = (p1Sq.answer_positions || []).length;
      const p2PosLen = (p2Sq.answer_positions || []).length;
      if (p1PosLen !== p2PosLen) {
        blockers.push({
          type: 'pos_count_mismatch',
          detail: `${p1Bq.big_q_id}.${p1Sq.sub_q_id} (label='${p1Sq.label || ''}'): p1 has ${p1PosLen} pos, p2 has ${p2PosLen} pos — Guard 1: 配對 sub_q 內 pos 數不同, 拒絕 remap`,
        });
        matchedP1Ids.add(p1Sq.sub_q_id);
        matchedP2Ids.add(p2Sq.sub_q_id);
        continue;
      }
      // pos count match — pair pos by index (assume positional alignment within sub_q)
      for (let i = 0; i < p1PosLen; i++) {
        const p1Pos = p1Sq.answer_positions[i];
        const p2Pos = p2Sq.answer_positions[i];
        if (p1Pos.pos_id !== p2Pos.pos_id) {
          // sub_q_id same, pos_id different — 罕見, 仍記 remap candidate
          remaps.push({
            from_pos_id: p2Pos.pos_id,
            to_pos_id: p1Pos.pos_id,
            sub_q_label: p1Sq.label || '',
            similarity: 1.0,
            kind: 'identity_within_subq',
            from_sub_q_id: p2Sq.sub_q_id,
            to_sub_q_id: p1Sq.sub_q_id,
            expected: p2Pos.expected,
          });
        }
        // else: pos_id match — no remap needed (will copy expected as-is from p2)
      }
      matchedP1Ids.add(p1Sq.sub_q_id);
      matchedP2Ids.add(p2Sq.sub_q_id);
    }

    // Pass B: 剩下的 p1 sub_q 用相似度找候選 (cross sub_q_id, within same big_q)
    const remainingP1 = p1SubQs.filter((sq) => !matchedP1Ids.has(sq.sub_q_id));
    const remainingP2 = p2SubQs.filter((sq) => !matchedP2Ids.has(sq.sub_q_id));

    for (const p1Sq of remainingP1) {
      let best = null;
      for (const p2Sq of remainingP2) {
        if (matchedP2Ids.has(p2Sq.sub_q_id)) continue;
        const sim = labelSimilarity(p1Sq.label, p2Sq.label);
        if (sim >= threshold && (!best || sim > best.sim)) {
          best = { p2Sq, sim };
        }
      }
      if (!best) {
        blockers.push({
          type: 'unpaired_sub_q',
          detail: `${p1Bq.big_q_id}.${p1Sq.sub_q_id} (p1, label='${p1Sq.label || ''}'): 在 p2 同 big_q 內找不到 label 相似度 ≥${threshold} 的候選 — Guard 1: 某版多一個 sub_q 對方沒有, 拒絕 remap (跨 big_q 配對被 Guard 1 涵蓋禁止)`,
        });
        matchedP1Ids.add(p1Sq.sub_q_id);
        continue;
      }
      // pos count must match
      const p1PosLen = (p1Sq.answer_positions || []).length;
      const p2PosLen = (best.p2Sq.answer_positions || []).length;
      if (p1PosLen !== p2PosLen) {
        blockers.push({
          type: 'pos_count_mismatch',
          detail: `${p1Bq.big_q_id}.${p1Sq.sub_q_id} (p1, '${p1Sq.label || ''}') ↔ ${best.p2Sq.sub_q_id} (p2, '${best.p2Sq.label || ''}', sim=${best.sim.toFixed(2)}): pos 數不同 (p1=${p1PosLen}, p2=${p2PosLen}) — Guard 1: 配對 sub_q 內 pos 數不同, 拒絕 remap`,
        });
        matchedP1Ids.add(p1Sq.sub_q_id);
        matchedP2Ids.add(best.p2Sq.sub_q_id);
        continue;
      }
      // Build remap candidates
      for (let i = 0; i < p1PosLen; i++) {
        const p1Pos = p1Sq.answer_positions[i];
        const p2Pos = best.p2Sq.answer_positions[i];
        remaps.push({
          from_pos_id: p2Pos.pos_id,
          to_pos_id: p1Pos.pos_id,
          sub_q_label: p1Sq.label || '',
          similarity: best.sim,
          kind: 'cross_subq_within_bigq',
          from_sub_q_id: best.p2Sq.sub_q_id,
          to_sub_q_id: p1Sq.sub_q_id,
          expected: p2Pos.expected,
        });
      }
      matchedP1Ids.add(p1Sq.sub_q_id);
      matchedP2Ids.add(best.p2Sq.sub_q_id);
    }

    // Pass C: 剩下的 p2 sub_q (沒 p1 對應) → unpaired blocker
    for (const p2Sq of p2SubQs) {
      if (matchedP2Ids.has(p2Sq.sub_q_id)) continue;
      blockers.push({
        type: 'unpaired_sub_q',
        detail: `${p2Bq.big_q_id}.${p2Sq.sub_q_id} (p2, label='${p2Sq.label || ''}'): p1 同 big_q 內找不到 label 相似度 ≥${threshold} 的對應 — Guard 1: 某版多一個 sub_q 對方沒有, 拒絕 remap`,
      });
    }
  }

  const identityCount = remaps.filter((r) => r.kind === 'identity_within_subq').length;
  const crossCount = remaps.filter((r) => r.kind === 'cross_subq_within_bigq').length;

  return {
    proposed_remaps: remaps,
    blockers,
    summary: {
      total_p1_pos: countAllPos(p1),
      total_p2_pos: countAllPos(p2),
      proposed_remap_count: remaps.length,
      identity_remap_count: identityCount,
      cross_subq_remap_count: crossCount,
      blocker_count: blockers.length,
      can_proceed: blockers.length === 0,
    },
  };
}

// ============================================================================
// applyRemaps
// ============================================================================

/**
 * 對 p2 (Pass 2 v0.5) 深拷貝, 套 user-approved remap list, 加 audit note.
 *
 * **Guard 2 reminder**: 縫好的 hybrid 仍需 user 對每個 expected 人工核可
 * (round 2 finalized) 才能進 Grading — 本 helper 不繞過 Guard 2, audit
 * note 內提醒 caller / 後續 phase 必走 Guard 2 流程.
 *
 * @param {Object} p2 - Pass 2 v0.5 完整 parsed output (source)
 * @param {Array<Object>} approvedRemaps - user 逐筆 CLI yes 過的 remap list
 *   (subset of buildHybridPass2Candidate().proposed_remaps)
 * @param {Object} auditMeta - audit metadata (e.g., { source_p1: 'path/...', source_p2: 'path/...', operator: 'user', script: 'build_hybrid_pass2.mjs' })
 * @returns {Object} hybridPass2 (Pass 2 結構, 但 pos_id remapped + extraction_notes.hybrid_remap_audit 加上)
 */
export function applyRemaps(p2, approvedRemaps, auditMeta = {}) {
  const hybrid = JSON.parse(JSON.stringify(p2));
  const remapById = new Map(approvedRemaps.map((r) => [r.from_pos_id, r]));

  for (const bq of hybrid.structure.big_questions || []) {
    for (const sq of bq.sub_questions || []) {
      for (const pos of sq.answer_positions || []) {
        const r = remapById.get(pos.pos_id);
        if (r) pos.pos_id = r.to_pos_id;
      }
    }
  }

  hybrid.extraction_notes = hybrid.extraction_notes || {};
  const isoDate = new Date().toISOString().slice(0, 10);
  hybrid.extraction_notes.hybrid_remap_audit = {
    built_at: isoDate,
    built_by_helper: 'server/lib/pass2-remap-helper.js applyRemaps()',
    remaps_applied_count: approvedRemaps.length,
    remaps_applied: approvedRemaps.map((r) =>
      `${r.from_pos_id} → ${r.to_pos_id}${r.sub_q_label ? ` (sub_q label: '${r.sub_q_label}')` : ''} [${r.kind}, sim=${(r.similarity || 0).toFixed(2)}]`,
    ),
    guard1_status: 'PASSED (語意 1:1 配對全 ok; 任一 mismatch 應該已在 buildHybridPass2Candidate blockers, 沒進到 applyRemaps)',
    guard2_required: 'YES — hybrid 縫好仍需 user 對每個 expected 人工核可 (round 2 finalized) 才能進 Grading; Guard 2 不可繞過 (對齊 spec v0.3 §7.1 caveat)',
    guard2_evidence_target: 'logs/sprint-b-b1-grade-{blueprint_id}-guard2-expected-review.filled.md (參考 s2 為先例 commit 5aedfb0)',
    ...auditMeta,
  };

  return hybrid;
}

// 內部 helper export (testing only)
export { labelSimilarity, normalizeLabel, countAllPos };
