#!/usr/bin/env node
// scripts/test-batch.mjs
//
// mock 測試：run-blueprint-batch.mjs 的 runBatch() 邏輯
// 不呼叫真實 Anthropic API
//
// 測試項目：
//   T1. dry-run 模式 — 回傳正確 records，cost = 0
//   T2. mock API 注入 — 3 回批量，records 全部 success
//   T3. 成本觸頂 — 第 2 回後 budget 耗盡 → 硬停，後續回略過
//   T4. 找不到 BLANK 圖片 → record.status = 'error'
//   T5. askConfirm 拒絕 → record.status = 'skipped_cost_gate'
//
// 執行：node scripts/test-batch.mjs
// 全部通過 → exit(0)，任何失敗 → exit(1)

import { runBatch } from './run-blueprint-batch.mjs';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { exit } from 'node:process';

// ───────────────────────────────────────────────
// 斷言輔助
// ───────────────────────────────────────────────
let passed = 0;
let failed = 0;
const scratchRoot = join(tmpdir(), `homework-grader-test-batch-${process.pid}-${Date.now()}`);
process.once('exit', () => rmSync(scratchRoot, { recursive: true, force: true }));

function runTestBatch(options) {
  return runBatch({
    ...options,
    outputRoot: join(scratchRoot, 'output'),
    logsRoot: join(scratchRoot, 'logs'),
  });
}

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
// 建立假圖片資料夾（最小 JPEG）
// ───────────────────────────────────────────────
const MIN_JPEG = Buffer.from([
  0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46,
  0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
  0xFF, 0xD9,
]);

// 只建 P1（不建 P2），避免觸發 stitchTwoPagesVertically（sharp 無法處理最小 JPEG stub）
// 實際使用時圖片是真實照片，stitching 正常運作
async function makeFakeFolder(prefix, rounds, kind) {
  const dir = join(scratchRoot, `input-${prefix}-${Date.now()}`);
  await mkdir(dir, { recursive: true });
  for (let r = 1; r <= rounds; r++) {
    const rStr = String(r).padStart(2, '0');
    await writeFile(join(dir, `KH_G1S1_MA_PL_R${rStr}_P1_${kind}.jpg`), MIN_JPEG);
    // P2 刻意不建 → 走 single-page 路徑，不呼叫 sharp composite
  }
  return dir;
}

// ───────────────────────────────────────────────
// Mock Anthropic client（不打真實 API）
// ───────────────────────────────────────────────
function makeMockClient({ costPerCallTwd = 10 } = {}) {
  // 每次呼叫消耗固定 token（可調整）
  // NT$10/call → input_tokens ≈ 100000（$3/M → 0.3 USD → 9.45 TWD ≈ 10）
  const mockUsage = {
    input_tokens: 100_000,
    output_tokens: 1_000,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  return {
    messages: {
      create: async () => ({
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              big_questions: [],
              totals: { big_questions: 0, sub_questions: 0, answer_positions: 0 },
              // Pass 2/3 相容欄位也一起放（parseGradingResponse 只取 JSON object）
              explicit_marks: [],
              interpreted_points: [],
              sum_check: { sum: 0, expected: null, missing_big_q_ids: [], notes: '' },
            }),
          },
        ],
        usage: mockUsage,
      }),
    },
  };
}

// 高成本 mock client（每次 = 200 TWD，製造觸頂場景）
function makeExpensiveMockClient() {
  const mockUsage = {
    input_tokens: 6_667_000, // 6.667M × $3/M = $20 USD ≈ 630 TWD / call
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };
  return {
    messages: {
      create: async () => ({
        content: [{ type: 'text', text: '{"big_questions":[],"totals":{"big_questions":0,"sub_questions":0,"answer_positions":0},"explicit_marks":[],"interpreted_points":[],"sum_check":{"sum":0,"expected":null,"missing_big_q_ids":[],"notes":""}}' }],
        usage: mockUsage,
      }),
    },
  };
}

// ───────────────────────────────────────────────
// T1. dry-run 模式
// ───────────────────────────────────────────────
console.log('\nT1. dry-run 模式 — 2 回，不呼叫 API');
{
  const blankDir = await makeFakeFolder('t1-blank', 2, 'BLANK');
  const { records, totalCostTwd } = await runTestBatch({
    anthropicClient: null,
    blankFolder: blankDir,
    ansFolder:   '',
    totalRounds: 2,
    bpIdPrefix:  'TEST',
    budgetTwd:   600,
    dryRun:      true,
  });
  await rm(blankDir, { recursive: true }).catch(() => {});

  assertEqual('records 數 = 2', records.length, 2);
  assertEqual('第 1 回 status = dry_run', records[0].status, 'dry_run');
  assertEqual('第 2 回 status = dry_run', records[1].status, 'dry_run');
  assert('totalCostTwd = 0（dry-run 不計費）', totalCostTwd === 0, totalCostTwd, 0);
}

// ───────────────────────────────────────────────
// T2. mock API 注入 — 3 回，全部 success
// ───────────────────────────────────────────────
console.log('\nT2. mock API 注入 — 3 回 Pass 1+2+3 全 success');
{
  const blankDir = await makeFakeFolder('t2-blank', 3, 'BLANK');
  const ansDir   = await makeFakeFolder('t2-ans',   3, 'ANS');

  const { records } = await runTestBatch({
    anthropicClient: makeMockClient(),
    blankFolder: blankDir,
    ansFolder:   ansDir,
    totalRounds: 3,
    bpIdPrefix:  'T2',
    budgetTwd:   600,
    dryRun:      false,
  });
  await Promise.all([
    rm(blankDir, { recursive: true }).catch(() => {}),
    rm(ansDir,   { recursive: true }).catch(() => {}),
  ]);

  assertEqual('records 數 = 3', records.length, 3);
  for (let i = 0; i < 3; i++) {
    assertEqual(`第 ${i + 1} 回 status = success`, records[i].status, 'success');
    assert(`第 ${i + 1} 回 pass1.status = success`, records[i].pass1?.status === 'success', records[i].pass1?.status, 'success');
    assert(`第 ${i + 1} 回 pass2.status = success`, records[i].pass2?.status === 'success', records[i].pass2?.status, 'success');
    assert(`第 ${i + 1} 回 pass3.status = success`, records[i].pass3?.status === 'success', records[i].pass3?.status, 'success');
  }
}

// ───────────────────────────────────────────────
// T3. 成本觸頂 → 硬停（budget = 1 TWD，高成本 mock）
// ───────────────────────────────────────────────
console.log('\nT3. 成本觸頂 — budget=1，第 1 回 Pass 1 後應硬停');
{
  const blankDir = await makeFakeFolder('t3-blank', 3, 'BLANK');

  const { records } = await runTestBatch({
    anthropicClient: makeExpensiveMockClient(),
    blankFolder: blankDir,
    ansFolder:   '',
    totalRounds: 3,
    bpIdPrefix:  'T3',
    budgetTwd:   1,    // 極低上限 → Pass 1 後立即觸頂
    dryRun:      false,
  });
  await rm(blankDir, { recursive: true }).catch(() => {});

  assert('records 數 <= 3（觸頂後硬停）', records.length <= 3, records.length, '<= 3');
  const budgetRecord = records.find((r) => r.status === 'budget_exceeded');
  assert('至少 1 筆 status=budget_exceeded', !!budgetRecord, records.map((r) => r.status), 'contains budget_exceeded');
}

// ───────────────────────────────────────────────
// T4. BLANK 圖片找不到 → record.status = 'error'
// ───────────────────────────────────────────────
console.log('\nT4. 找不到 BLANK 圖片 → error');
{
  // blankDir 只有 Round 1，但 totalRounds = 2 → Round 2 找不到
  const blankDir = await makeFakeFolder('t4-blank', 1, 'BLANK');

  const { records } = await runTestBatch({
    anthropicClient: makeMockClient(),
    blankFolder: blankDir,
    ansFolder:   '',
    totalRounds: 2,
    bpIdPrefix:  'T4',
    budgetTwd:   600,
    dryRun:      false,
  });
  await rm(blankDir, { recursive: true }).catch(() => {});

  assertEqual('records 數 = 2', records.length, 2);
  assertEqual('Round 1 status = success', records[0].status, 'success');
  assertEqual('Round 2 status = error（找不到圖）', records[1].status, 'error');
}

// ───────────────────────────────────────────────
// T5. askConfirm 拒絕 → skipped_cost_gate
// ───────────────────────────────────────────────
console.log('\nT5. askConfirm 拒絕 → skipped_cost_gate');
{
  // 用高成本 mock，預估 > 50 TWD 觸發詢問
  const blankDir = await makeFakeFolder('t5-blank', 2, 'BLANK');

  // 先跑第 1 回填充 prevUsage，第 2 回預估 > 50 → 詢問 → 拒絕
  let callCount = 0;
  const mockClient = {
    messages: {
      create: async () => {
        callCount++;
        return {
          content: [{ type: 'text', text: '{"big_questions":[],"totals":{"big_questions":0,"sub_questions":0,"answer_positions":0},"explicit_marks":[],"interpreted_points":[],"sum_check":{"sum":0,"expected":null,"missing_big_q_ids":[],"notes":""}}' }],
          usage: {
            // 大 token 數讓預估超 NT$50
            input_tokens: 2_000_000,
            output_tokens: 100_000,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0,
          },
        };
      },
    },
  };

  const { records } = await runTestBatch({
    anthropicClient: mockClient,
    blankFolder: blankDir,
    ansFolder:   '',
    totalRounds: 2,
    bpIdPrefix:  'T5',
    budgetTwd:   600,
    dryRun:      false,
    askConfirm:  async () => false, // 永遠拒絕
  });
  await rm(blankDir, { recursive: true }).catch(() => {});

  assert('records 數 = 2', records.length === 2, records.length, 2);
  // Round 1 第一次呼叫還沒有 prevUsage（estimate=0），不觸發詢問 → success
  assertEqual('Round 1 status = success', records[0].status, 'success');
  // Round 2 有 prevUsage → 預估 > 50 → askConfirm 拒絕 → skipped_cost_gate
  assertEqual('Round 2 status = skipped_cost_gate', records[1].status, 'skipped_cost_gate');
}

// ───────────────────────────────────────────────
// 結果
// ───────────────────────────────────────────────
console.log(`\n── test-batch 結果 ── 通過 ${passed}，失敗 ${failed}\n`);
rmSync(scratchRoot, { recursive: true, force: true });
if (failed > 0) exit(1);
