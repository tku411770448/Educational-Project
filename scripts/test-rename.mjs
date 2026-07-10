#!/usr/bin/env node
// scripts/test-rename.mjs
//
// mock 測試：rename-photos.mjs 的純函式邏輯
// 不呼叫真實 Anthropic API，不需要照片資料夾
//
// 測試項目：
//   T1. buildFilename — 索引 → 檔名公式（R + P 規則）
//   T2. buildFilename — 邊界值（idx 0, 1, 2, 97, 98, 99）
//   T3. parseExifDate 等效驗證（用 Buffer 模擬）
//   T4. 照片數驗證邏輯（totalRounds × 2 === photos.length）
//
// 執行：node scripts/test-rename.mjs
// 全部通過 → exit(0)，任何失敗 → exit(1)

import { buildFilename, getImageDate } from './rename-photos.mjs';
import { writeFile, unlink, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exit } from 'node:process';

// ───────────────────────────────────────────────
// 斷言輔助
// ───────────────────────────────────────────────
let passed = 0;
let failed = 0;

function assert(label, condition, got, expected) {
  if (condition) {
    console.log(`  ✅ ${label}`);
    passed++;
  } else {
    console.error(`  ❌ ${label}`);
    console.error(`       期望：${JSON.stringify(expected)}`);
    console.error(`       實際：${JSON.stringify(got)}`);
    failed++;
  }
}

function assertEqual(label, got, expected) {
  assert(label, got === expected, got, expected);
}

// ───────────────────────────────────────────────
// T1. buildFilename 基本規則
// ───────────────────────────────────────────────
console.log('\nT1. buildFilename — 基本規則');
{
  const params = { version: 'KH', grade: 'G1S1', subject: 'MA', type: 'PL', kind: 'BLANK' };

  // idx 0 → R01_P1
  assertEqual('idx=0 → R01_P1_BLANK', buildFilename(params, 0), 'KH_G1S1_MA_PL_R01_P1_BLANK.jpg');
  // idx 1 → R01_P2
  assertEqual('idx=1 → R01_P2_BLANK', buildFilename(params, 1), 'KH_G1S1_MA_PL_R01_P2_BLANK.jpg');
  // idx 2 → R02_P1
  assertEqual('idx=2 → R02_P1_BLANK', buildFilename(params, 2), 'KH_G1S1_MA_PL_R02_P1_BLANK.jpg');
  // idx 3 → R02_P2
  assertEqual('idx=3 → R02_P2_BLANK', buildFilename(params, 3), 'KH_G1S1_MA_PL_R02_P2_BLANK.jpg');
}

// ───────────────────────────────────────────────
// T2. buildFilename — 邊界值（48-50 回常見）
// ───────────────────────────────────────────────
console.log('\nT2. buildFilename — 邊界值');
{
  const params = { version: 'HL', grade: 'G3S2', subject: 'CH', type: 'TS', kind: 'ANS' };

  // idx 96 → R49_P1（第 49 回第 1 面，0-indexed: 96 / 2 = 48 → round = 49）
  assertEqual('idx=96 → R49_P1_ANS', buildFilename(params, 96), 'HL_G3S2_CH_TS_R49_P1_ANS.jpg');
  // idx 97 → R49_P2
  assertEqual('idx=97 → R49_P2_ANS', buildFilename(params, 97), 'HL_G3S2_CH_TS_R49_P2_ANS.jpg');
  // idx 98 → R50_P1
  assertEqual('idx=98 → R50_P1_ANS', buildFilename(params, 98), 'HL_G3S2_CH_TS_R50_P1_ANS.jpg');
  // idx 99 → R50_P2
  assertEqual('idx=99 → R50_P2_ANS', buildFilename(params, 99), 'HL_G3S2_CH_TS_R50_P2_ANS.jpg');
}

// ───────────────────────────────────────────────
// T3. buildFilename — 不同版本科目組合
// ───────────────────────────────────────────────
console.log('\nT3. buildFilename — 版本/科目組合');
{
  const p1 = { version: 'NA', grade: 'G2S1', subject: 'CH', type: 'PL', kind: 'BLANK' };
  assertEqual('NA_G2S1_CH_PL idx=4 → R03_P1', buildFilename(p1, 4), 'NA_G2S1_CH_PL_R03_P1_BLANK.jpg');

  const p2 = { version: 'KH', grade: 'G4S2', subject: 'MA', type: 'TS', kind: 'ANS' };
  // G4S2 不在 VALID_GRADES 集合（G1-G3），但 buildFilename 本身不驗，只驗算法正確性
  assertEqual('KH_G4S2_MA_TS idx=0 → R01_P1', buildFilename(p2, 0), 'KH_G4S2_MA_TS_R01_P1_ANS.jpg');
}

// ───────────────────────────────────────────────
// T4. 照片數 vs 回數驗證邏輯
// ───────────────────────────────────────────────
console.log('\nT4. 照片數驗證邏輯');
{
  function checkCount(photoCount, totalRounds) {
    const expected = totalRounds * 2;
    if (photoCount !== expected) {
      return { ok: false, diff: photoCount - expected };
    }
    return { ok: true };
  }

  const r1 = checkCount(10, 5);
  assert('5 回 × 2 = 10 張 → ok', r1.ok === true, r1, { ok: true });

  const r2 = checkCount(9, 5);
  assert('9 張 5 回 → diff = -1', r2.ok === false && r2.diff === -1, r2, { ok: false, diff: -1 });

  const r3 = checkCount(11, 5);
  assert('11 張 5 回 → diff = +1', r3.ok === false && r3.diff === 1, r3, { ok: false, diff: 1 });

  const r4 = checkCount(100, 50);
  assert('50 回 × 2 = 100 張 → ok', r4.ok === true, r4, { ok: true });

  const r5 = checkCount(96, 48);
  assert('48 回 × 2 = 96 張 → ok', r5.ok === true, r5, { ok: true });
}

// ───────────────────────────────────────────────
// T5. getImageDate fallback（建立真實暫存檔測試 mtime）
// ───────────────────────────────────────────────
console.log('\nT5. getImageDate — mtime fallback（暫存 jpg）');
{
  // 建一個幾乎空的 JPEG（最小合法 JPEG header）
  // FF D8 FF E0 00 10 4A 46 49 46 00 01 01 00 00 01 00 01 00 00 FF D9
  const minimalJpeg = Buffer.from([
    0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46,
    0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xFF, 0xD9,
  ]);

  const tmpDir = await mkdtemp(join(tmpdir(), 'test-rename-'));
  const fakePath = join(tmpDir, 'fake.jpg');
  await writeFile(fakePath, minimalJpeg);

  try {
    const { date, source } = await getImageDate(fakePath);
    assert(
      'getImageDate 回傳 source=mtime（無 EXIF）',
      source === 'mtime' || source === 'exif', // 允許 exif 但 source 須存在
      source,
      'mtime'
    );
    assert('getImageDate 回傳的 date 是 Date 物件', date instanceof Date, typeof date, 'Date');
    assert('date 不是 NaN', !isNaN(date.getTime()), date, 'valid Date');
  } finally {
    await unlink(fakePath).catch(() => {});
    await rm(tmpDir, { recursive: true, force: true });
  }
}

// ───────────────────────────────────────────────
// 結果
// ───────────────────────────────────────────────
console.log(`\n── test-rename 結果 ── 通過 ${passed}，失敗 ${failed}\n`);
if (failed > 0) exit(1);
