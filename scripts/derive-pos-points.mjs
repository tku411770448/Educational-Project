#!/usr/bin/env node
// scripts/derive-pos-points.mjs
//
// Phase 1b §2 — pos 層配分下放
// 對齊 docs/SPEC_tr1_accuracy_fixes.md §2 + §2.1 amendment(2026-06-26 user invariant):
//   invariant 1: 分數必整數(出版社規則)
//   invariant 2: 同一 sub_q 內,每格分數必相等(出版社規則)
//
// 演算法(對每個 sub_q,P = sub_q.publisher_points,N = answer_positions.length):
//   - 若 P 或 N 缺 → skip(留 §1 reconcilePointSums 處理 points_unresolved)
//   - 若 P % N === 0 → 每 pos.points = P / N + source 'pos_derived_even' + confidence 'medium'
//   - 若 P % N !== 0 → emit pos_points_indivisible(可能 Pass 1 拆格錯,或 all-or-nothing 綁定組),不寫 pos.points
//
// 鐵則:絕不「全倒最後一格」;絕不自編非整數;絕不違反 invariant。
// R14 case(2026-06-26 user 拍板):sub_q 5 分 + 2 格,「兩格全對才給 5 分」是
// 合法 all-or-nothing 綁定組,不算 Pass 1 拆格錯。Pass 4 grader 看 sub_q 層
// 處理(§3 後續落地)。
// 跑完接 §1 reconcilePointSums 對帳:Σ pos === P 必成立(epsilon=0.05 內)。
//
// 用法:
//   node scripts/derive-pos-points.mjs --dry-run    # 列出計畫,不寫檔
//   node scripts/derive-pos-points.mjs              # 實際寫入 pos.points

import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv } from 'node:process';

const DRY_RUN    = argv.includes('--dry-run');
const OUTPUT_DIR = resolve('output');

async function processFile(filePath, fileName) {
  const raw  = await readFile(filePath, 'utf-8');
  const data = JSON.parse(raw);

  const bqs    = data?.pass1?.structure?.big_questions;
  const points = data?.pass3?.interpreted_points ?? [];
  if (!Array.isArray(bqs) || bqs.length === 0) {
    return { changed: false, summary: { writes: 0, skipped_null_P: 0, skipped_zero_N: 0, flag_count: 0 }, flags: [] };
  }

  // 建 sub_q_id → publisher_points 對照
  const subQPoints = {};
  for (const pt of points) {
    if ('sub_q_id' in pt) subQPoints[pt.sub_q_id] = pt.publisher_points;
  }

  let changed = false;
  let writes = 0;
  let skipped_null_P = 0;
  let skipped_zero_N = 0;
  const flags = [];

  for (const bq of bqs) {
    for (const sq of (bq.sub_questions ?? [])) {
      const sqId = sq.sub_q_id;
      const P = subQPoints[sqId];
      const positions = sq.answer_positions ?? [];
      const N = positions.length;

      if (P === null || P === undefined) { skipped_null_P++; continue; }
      if (N === 0) { skipped_zero_N++; continue; }

      // Invariant 1+2 check: P % N === 0 必成立
      // 失敗時兩種可能:(a) Pass 1 拆格錯 N 算錯;(b) all-or-nothing 綁定組(R14 case)
      if (P % N !== 0) {
        flags.push({
          type: 'pos_points_indivisible',
          sub_q_id: sqId,
          publisher_points: P,
          answer_positions_count: N,
          hint: '可能 Pass 1 拆格疑似錯誤,或 all-or-nothing 綁定組(多格全對才給 sub_q 分)',
          needs_human: true,
        });
        continue;
      }

      // 規則 2:P % N === 0 → 每 pos = P / N(必整數)
      const per_pos = P / N;
      for (const pos of positions) {
        pos.points              = per_pos;
        pos.points_source       = 'pos_derived_even';
        pos.points_confidence   = 'medium';
        pos.points_derive_note  = `${P} ÷ ${N} 格`;
        writes++;
      }
      changed = true;
    }
  }

  if (changed && !DRY_RUN) {
    await writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  return {
    changed,
    summary: { writes, skipped_null_P, skipped_zero_N, flag_count: flags.length },
    flags,
  };
}

async function main() {
  console.log(DRY_RUN ? '[dry-run] 不寫入檔案\n' : '[write] 將寫入 pos.points\n');

  if (!existsSync(OUTPUT_DIR)) {
    console.error(`找不到 output dir: ${OUTPUT_DIR}`);
    process.exit(1);
  }

  let totalFiles = 0;
  let totalChanged = 0;
  let totalWrites = 0;
  let totalFlags = 0;
  let totalSkippedNullP = 0;
  const allFlags = [];

  const prefixes = await readdir(OUTPUT_DIR);
  for (const prefix of prefixes) {
    const dir = join(OUTPUT_DIR, prefix);
    let files;
    try {
      files = (await readdir(dir)).filter(f =>
        f.endsWith('.json') && !f.endsWith('_review.json') && f !== 'config.json'
      );
    } catch { continue; }

    for (const f of files) {
      totalFiles++;
      const { changed, summary, flags } = await processFile(join(dir, f), f);
      if (changed) totalChanged++;
      totalWrites += summary.writes;
      totalFlags += summary.flag_count;
      totalSkippedNullP += summary.skipped_null_P;

      const mark = flags.length > 0 ? `  ⚠ ${flags.length} flag(s)` : '';
      console.log(`  ${f.padEnd(36)} writes=${String(summary.writes).padStart(3)} flags=${String(summary.flag_count).padStart(2)} skipNullP=${String(summary.skipped_null_P).padStart(2)}${mark}`);

      for (const fl of flags) {
        allFlags.push({ file: f, ...fl });
        console.log(`      [FLAG] sub_q=${fl.sub_q_id.padEnd(6)} P=${String(fl.publisher_points).padStart(3)} N=${String(fl.answer_positions_count).padStart(2)} → ${fl.hint}`);
      }
    }
  }

  console.log('');
  console.log(`摘要: 處理 ${totalFiles} 檔, ${totalChanged} 檔寫入 pos.points (共 ${totalWrites} 個 pos), ${totalFlags} 個 mismatch flag, ${totalSkippedNullP} 個 sub_q 因 P=null 跳過`);
  if (DRY_RUN) console.log('(dry-run, 未實際寫入)');
}

main().catch(e => { console.error(e); process.exit(1); });
