// scripts/derive-subq-points.mjs
//
// 對 output/ 下所有回合 JSON 的 pass3.interpreted_points：
// 如果大題有明確 publisher_points，但某小題 publisher_points=null，
// 自動補入「大題總分 ÷ 該大題小題數」，source 標為 "auto_derived"。
//
// 對齊 docs/SPEC_tr1_accuracy_fixes.md §2.1 amendment (2026-06-26 user invariant):
//   - 分數必為整數;若 bigTotal % subq_count !== 0,不強行 round (違反 invariant)
//   - 改 emit flag subq_count_mismatch_with_big_q,publisher_points 仍留 null
//   - 由 §1 reconcilePointSums emit points_unresolved
//
// 使用：node scripts/derive-subq-points.mjs [--dry-run]

import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv } from 'node:process';

const DRY_RUN   = argv.includes('--dry-run');
const OUTPUT_DIR = resolve('output');

async function processFile(filePath) {
  const raw  = await readFile(filePath, 'utf-8');
  const data = JSON.parse(raw);

  const points = data.pass3?.interpreted_points;
  const bqs    = data.pass1?.structure?.big_questions;
  if (!points || !bqs) return { changed: false };

  // 建立 big_q_id → 該大題小題數 的對照表
  const subqCount = {};
  for (const bq of bqs) {
    subqCount[bq.big_q_id] = (bq.sub_questions ?? []).length;
  }

  // 找出各大題的 publisher_points（已知的）
  const bigQPoints = {};
  for (const pt of points) {
    if (pt.big_q_id && pt.publisher_points != null) {
      bigQPoints[pt.big_q_id] = pt.publisher_points;
    }
  }

  let changed = false;
  const flags = [];
  let cleanedFloats = 0;
  for (const pt of points) {
    if (!pt.sub_q_id) continue;                      // 大題列不處理

    // §2.1 amendment 規則 (a):cleanup 既有非整數 publisher_points
    // (過去 buggy round 留下的 7.5/6.25/4.67 等違反 invariant 1)
    if (pt.publisher_points != null && !Number.isInteger(pt.publisher_points)) {
      const origValue = pt.publisher_points;
      pt.publisher_points = null;
      pt.source = null;
      pt.confidence = 'none';
      pt.cleaned_note = `cleaned from non-integer ${origValue} (invariant 1: 分數必整數)`;
      cleanedFloats++;
      changed = true;
      // fallthrough → 進入下面補算邏輯,嘗試重新算出整數;失敗則 emit flag
    }

    if (pt.publisher_points != null) continue;        // 已有(整數)值,不覆蓋

    // 找出這個小題屬於哪個大題
    const bigQId = pt.sub_q_id.match(/^(Q\d+)/)?.[1];
    if (!bigQId) continue;

    const bigTotal = bigQPoints[bigQId];
    const count    = subqCount[bigQId];
    if (bigTotal == null || !count) continue;

    // §2.1 amendment 規則 (b): 整數 invariant — 不整除時 emit flag,不強行 round
    if (bigTotal % count !== 0) {
      flags.push({
        type: 'subq_count_mismatch_with_big_q',
        sub_q_id: pt.sub_q_id,
        big_q_id: bigQId,
        big_q_points: bigTotal,
        subq_count: count,
        hint: '可能 Pass 1 sub_q 拆題錯誤,或出版社不均分小題配分(需人工拍)',
        needs_human: true,
      });
      continue;  // publisher_points 留 null
    }

    // §2.1 amendment 規則 (c): 正常補算
    const derived = bigTotal / count;  // 必整數(invariant 1)
    pt.publisher_points = derived;
    pt.source           = 'auto_derived';
    pt.confidence       = 'medium';
    pt.auto_derive_note = `${bigTotal} ÷ ${count} 小題`;
    changed = true;
  }

  if (changed && !DRY_RUN) {
    await writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  return { changed, flags, cleanedFloats };
}

async function main() {
  console.log(DRY_RUN ? '[dry-run] 不寫入檔案\n' : '');
  let total = 0, updated = 0, totalFlags = 0;

  const prefixes = await readdir(OUTPUT_DIR);
  for (const prefix of prefixes) {
    const dir   = join(OUTPUT_DIR, prefix);
    const files = await readdir(dir);
    const jsons = files.filter(f =>
      f.endsWith('.json') && !f.endsWith('_review.json') && f !== 'config.json'
    );

    let totalCleaned = 0;
    for (const f of jsons) {
      total++;
      const { changed, flags, cleanedFloats } = await processFile(join(dir, f));
      if (changed) updated++;
      if (cleanedFloats > 0) {
        totalCleaned += cleanedFloats;
        console.log(`  🧹 ${f.padEnd(36)} cleaned ${cleanedFloats} 個非整數 publisher_points (invariant 1 違反)`);
      }
      if (changed && cleanedFloats === 0) {
        console.log(`  ✅ 已補算：${f}`);
      }
      if (flags && flags.length > 0) {
        totalFlags += flags.length;
        for (const fl of flags) {
          console.log(`  ⚠ ${f.padEnd(36)} sub_q=${fl.sub_q_id} bigQ=${fl.big_q_id}(${fl.big_q_points}) subq_count=${fl.subq_count} → ${fl.hint}`);
        }
      }
    }
    console.log(`\n[${prefix}] cleaned ${totalCleaned} 個非整數 publisher_points`);
  }

  console.log(`\n完成：共 ${total} 個 JSON，補算 ${updated} 個，flag ${totalFlags} 個。`);
  if (DRY_RUN) console.log('（dry-run，未實際寫入）');
}

main().catch(e => { console.error(e); process.exit(1); });
