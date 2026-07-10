#!/usr/bin/env node
// scripts/run-blueprint-batch.mjs
//
// 批量藍圖驅動器（Pass 1 → Pass 2 → Pass 3）
//
// 使用方式：
//   node scripts/run-blueprint-batch.mjs \
//     --blank <BLANK照片資料夾> \
//     --ans   <ANS照片資料夾> \
//     --rounds <回數> \
//     --blueprint-id <前綴，例如 KH_G1S1_MA_PL>
//
// 選項：
//   --budget <NT$>   每週預算上限（預設 600）
//   --dry-run        不呼叫 API，僅印出計劃（用於測試注入）
//
// 成本閘門規則（對齊 docs/TEMPLATE_SPRINT_PLAN.md §3）：
//   - 每消耗 NT$100 回報一次
//   - 單回預估 > NT$50 → 先詢問確認
//   - 週累計達 --budget → 硬停
//
// 本檔不呼叫真實 Anthropic API（測試模式），
// 真實呼叫需設置 ANTHROPIC_API_KEY 環境變數並移除 --dry-run。

import { readFile, readdir, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { argv, exit, stdin as input, stdout as output } from 'node:process';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';

import { callPass1API, PASS1_PROMPT_VERSION, PASS1_MODEL_CONFIG } from '../server/lib/pass1-prompt.js';
import { callPass2API, PASS2_PROMPT_VERSION, PASS2_MODEL_CONFIG } from '../server/lib/pass2-prompt.js';
import { callPass3API, PASS3_PROMPT_VERSION, PASS3_MODEL_CONFIG } from '../server/lib/pass3-prompt.js';
import { computeCost, DEFAULT_TWD_PER_USD } from '../server/lib/run-logger.js';

// ───────────────────────────────────────────────
// CLI flags
// ───────────────────────────────────────────────
const { values: flags } = parseArgs({
  args: argv.slice(2),
  options: {
    blank:           { type: 'string' },
    ans:             { type: 'string' },
    rounds:          { type: 'string' },
    'start-round':   { type: 'string', default: '1' },
    'blueprint-id':  { type: 'string' },
    budget:          { type: 'string', default: '600' },
    'dry-run':       { type: 'boolean', default: false },
    'only-pass2':    { type: 'boolean', default: false },
    'output-root':   { type: 'string', default: 'output' },
    'logs-root':     { type: 'string', default: 'logs' },
  },
  strict: false,
});

const DRY_RUN       = flags['dry-run'];
const ONLY_PASS2    = flags['only-pass2'];
const BUDGET_TWD    = parseFloat(flags.budget ?? '600');
const TOTAL_ROUNDS  = parseInt(flags.rounds ?? '0', 10);
const START_ROUND   = parseInt(flags['start-round'] ?? '1', 10);
const BLANK_FOLDER  = flags.blank ?? '';
const ANS_FOLDER    = flags.ans ?? '';
const BP_ID_PREFIX  = flags['blueprint-id'] ?? 'BATCH';
const OUTPUT_ROOT   = flags['output-root'] ?? 'output';
const LOGS_ROOT     = flags['logs-root'] ?? 'logs';

// ───────────────────────────────────────────────
// 兩頁垂直拼接（對齊 server/index.js stitchTwoPagesVertically）
// ───────────────────────────────────────────────
async function stitchTwoPagesVertically(buf1, buf2) {
  const { default: sharp } = await import('sharp');
  const meta1 = await sharp(buf1).rotate().metadata();
  const meta2 = await sharp(buf2).rotate().metadata();
  const targetWidth = Math.max(meta1.width || 0, meta2.width || 0);
  if (!targetWidth) throw new Error('stitchTwoPagesVertically: 無效寬度');

  const norm1 = meta1.width === targetWidth
    ? await sharp(buf1).rotate().toBuffer()
    : await sharp(buf1).rotate().resize({ width: targetWidth }).toBuffer();
  const norm2 = meta2.width === targetWidth
    ? await sharp(buf2).rotate().toBuffer()
    : await sharp(buf2).rotate().resize({ width: targetWidth }).toBuffer();

  const m1 = await sharp(norm1).metadata();
  const m2 = await sharp(norm2).metadata();

  return sharp({
    create: {
      width: targetWidth,
      height: m1.height + m2.height,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite([
      { input: norm1, top: 0, left: 0 },
      { input: norm2, top: m1.height, left: 0 },
    ])
    .jpeg({ quality: 85 })
    .toBuffer();
}

// ───────────────────────────────────────────────
// 依命名規則找出第 r 回第 p 面的圖片路徑
// 格式：*_R{r:02d}_P{p}_*.jpg（不分大小寫）
// ───────────────────────────────────────────────
function findRoundPageFile(folder, round, page, files) {
  const rStr = String(round).padStart(2, '0');
  const target = `_R${rStr}_P${page}_`;
  const found = files.find((f) => f.includes(target));
  return found ? join(folder, found) : null;
}

// ───────────────────────────────────────────────
// 讀取資料夾，過濾圖片
// ───────────────────────────────────────────────
async function listImageFiles(folder) {
  if (!folder || !existsSync(folder)) return [];
  const IMG_EXTS = new Set(['.jpg', '.jpeg', '.png']);
  const entries = await readdir(folder);
  return entries.filter((e) => IMG_EXTS.has(extname(e).toLowerCase()));
}

// ───────────────────────────────────────────────
// 圖片 → base64
// ───────────────────────────────────────────────
async function toBase64(filepath) {
  const buf = await readFile(filepath);
  return buf.toString('base64');
}

// 從 buffer magic bytes 偵測實際媒體類型
function detectMediaType(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0xFF && buf[1] === 0xD8) return 'image/jpeg';
  if (buf[0] === 0x47 && buf[1] === 0x49) return 'image/gif';
  return 'image/jpeg'; // fallback
}

// ───────────────────────────────────────────────
// 成本追蹤器
// ───────────────────────────────────────────────
function makeCostTracker(budgetTwd) {
  let runningTwd = 0;
  let lastReportThreshold = 0; // 已回報的 NT$100 tier

  return {
    getRunningTwd: () => runningTwd,

    /** 加入一次 API 呼叫的成本，回傳是否超預算 */
    add(usage) {
      const { cost_twd } = computeCost(usage, DEFAULT_TWD_PER_USD);
      runningTwd += cost_twd;

      // 每 NT$100 回報一次
      const tier = Math.floor(runningTwd / 100);
      if (tier > lastReportThreshold) {
        lastReportThreshold = tier;
        console.log(`[成本] 累計 NT$${runningTwd.toFixed(1)}（已達 NT$${tier * 100} 級距）`);
      }

      return runningTwd >= budgetTwd;
    },

    /** 依上一次呼叫的 token 數估算預期成本（保守高估）*/
    estimate(prevUsage) {
      if (!prevUsage) return 0;
      const { cost_twd } = computeCost(prevUsage, DEFAULT_TWD_PER_USD);
      return cost_twd * 1.2; // +20% 保守估
    },
  };
}

// ───────────────────────────────────────────────
// 批量報告
// ───────────────────────────────────────────────
async function writeBatchReport(records, batchId, logsDir = 'logs') {
  if (!existsSync(logsDir)) await mkdir(logsDir, { recursive: true });

  const reportPath = join(logsDir, `batch-${batchId}.jsonl`);
  const lines = records.map((r) => JSON.stringify(r)).join('\n') + '\n';
  await writeFile(reportPath, lines, 'utf-8');

  // 摘要
  const success  = records.filter((r) => r.status === 'success').length;
  const failed   = records.filter((r) => r.status !== 'success').length;
  const totalTwd = records.reduce((s, r) => s + (r.cost_twd ?? 0), 0);

  console.log('\n══════════════════════════════════════════');
  console.log('批量執行報告');
  console.log('══════════════════════════════════════════');
  console.log(`  成功：${success} 回，失敗：${failed} 回`);
  console.log(`  總成本：NT$${totalTwd.toFixed(2)}`);
  console.log(`  報告路徑：${reportPath}`);
  console.log('══════════════════════════════════════════\n');

  return reportPath;
}

// ───────────────────────────────────────────────
// 主流程（可注入 client 供測試）
// ───────────────────────────────────────────────
export async function runBatch({
  anthropicClient,
  blankFolder,
  ansFolder,
  totalRounds,
  startRound = 1,
  bpIdPrefix,
  budgetTwd = 600,
  dryRun = false,
  onlyPass2 = false,
  askConfirm = null, // (message: string) => Promise<boolean>
  outputRoot = 'output',
  logsRoot = 'logs',
  writeReport = true,
}) {
  if (!totalRounds || totalRounds < 1) {
    throw new Error('totalRounds 必須 >= 1');
  }
  if (startRound < 1) {
    throw new Error('startRound 必須 >= 1');
  }

  const blankFiles = onlyPass2 ? [] : await listImageFiles(blankFolder);
  const ansFiles   = await listImageFiles(ansFolder);
  const hasAns     = ansFiles.length > 0;

  const cost    = makeCostTracker(budgetTwd);
  const records = [];
  const batchId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  const endRound = startRound + totalRounds - 1;
  console.log(`\n[批量] 開始 — 第 ${startRound}～${endRound} 回（共 ${totalRounds} 回），前綴 ${bpIdPrefix}`);
  console.log(`[批量] 空白卷資料夾：${blankFolder || '（未指定）'}`);
  console.log(`[批量] 標答資料夾  ：${ansFolder || '（未指定）'}`);
  console.log(`[批量] 預算上限    ：NT$${budgetTwd}`);
  if (dryRun) console.log('[批量] ⚠️  DRY-RUN 模式，不呼叫 API\n');

  let prevUsage = null; // 用於成本預估

  for (let round = startRound; round <= endRound; round++) {
    const blueprintId = `${bpIdPrefix}_R${String(round).padStart(2, '0')}`;
    console.log(`\n──── 第 ${round} 回 / ${totalRounds}（${blueprintId}）────`);

    const record = {
      blueprint_id: blueprintId,
      round,
      started_at:   new Date().toISOString(),
      status:       'pending',
      cost_twd:     0,
      pass1:        null,
      pass2:        null,
      pass3:        null,
      error:        null,
    };

    try {
      // ── onlyPass2 模式：讀現有 JSON 取 Pass 1，只重跑 Pass 2 ──
      if (onlyPass2) {
        const existingPath = join(outputRoot, bpIdPrefix, `${blueprintId}.json`);
        if (!existsSync(existingPath)) {
          throw new Error(`找不到現有結果 JSON：${existingPath}（需要先完成 Pass 1）`);
        }
        const existing = JSON.parse(await readFile(existingPath, 'utf-8'));
        const pass1Structure = existing.pass1;
        if (!pass1Structure) throw new Error('現有 JSON 缺少 pass1 資料');

        const ansP1Path = findRoundPageFile(ansFolder, round, 1, ansFiles);
        if (!ansP1Path) throw new Error(`找不到 Round ${round} 的 ANS 圖片`);

        const ansBuf       = await readFile(ansP1Path);
        const ansBase64    = ansBuf.toString('base64');
        const ansMediaType = detectMediaType(ansBuf);

        const ZERO_USAGE = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
        let pass2Result;
        if (dryRun) {
          pass2Result = { parsed: pass1Structure, usage: ZERO_USAGE };
          console.log('  [dry-run] Pass 2 略過');
        } else {
          console.log('  Pass 2 執行中...');
          pass2Result = await callPass2API(anthropicClient, ansBase64, ansMediaType, pass1Structure);
          console.log(`  Pass 2 完成 — ${pass2Result.usage.input_tokens}in / ${pass2Result.usage.output_tokens}out`);
        }
        prevUsage        = dryRun ? null : pass2Result.usage;
        const budgetHit  = dryRun ? false : cost.add(pass2Result.usage);
        record.pass2     = { status: 'success', usage: pass2Result.usage };
        record.cost_twd += dryRun ? 0 : computeCost(pass2Result.usage).cost_twd;

        if (budgetHit && !dryRun) {
          console.error(`\n⛔ 週預算 NT$${budgetTwd} 已觸頂，硬停。`);
          record.status = 'budget_exceeded';
          records.push(record);
          break;
        }

        if (!dryRun) {
          const updated = { ...existing, pass2: pass2Result.parsed };
          await writeFile(existingPath, JSON.stringify(updated, null, 2), 'utf-8');
          console.log(`  💾 pass2 已更新：${existingPath}`);
        }
        record.status      = dryRun ? 'dry_run' : 'success';
        record.finished_at = new Date().toISOString();
        console.log(`  ✅ ${blueprintId} Pass 2 完成`);
        records.push(record);
        continue;
      }

      // 1. 找 BLANK P1/P2
      const blankP1Path = findRoundPageFile(blankFolder, round, 1, blankFiles);
      const blankP2Path = findRoundPageFile(blankFolder, round, 2, blankFiles);

      if (!blankP1Path && !blankP2Path) {
        throw new Error(`找不到 Round ${round} 的 BLANK 圖片`);
      }

      // 2. 拼接 BLANK（單面或雙面）
      let blankBuf;
      if (blankP1Path && blankP2Path) {
        const b1 = await readFile(blankP1Path);
        const b2 = await readFile(blankP2Path);
        blankBuf = dryRun ? b1 : await stitchTwoPagesVertically(b1, b2);
        console.log(`  BLANK P1+P2 拼接完成`);
      } else {
        const path = blankP1Path ?? blankP2Path;
        blankBuf = await readFile(path);
        console.log(`  BLANK 單面：${basename(path)}`);
      }

      const blankBase64    = blankBuf.toString('base64');
      const blankMediaType = detectMediaType(blankBuf);

      // 3. 預算預估（依上次 token 數）
      const estimatedTwd = cost.estimate(prevUsage);
      if (estimatedTwd > 50 && !dryRun) {
        const msg = `第 ${round} 回預估成本 NT$${estimatedTwd.toFixed(1)} > NT$50，確認繼續？(yes/no)：`;
        if (askConfirm) {
          const ok = await askConfirm(msg);
          if (!ok) {
            record.status = 'skipped_cost_gate';
            records.push(record);
            console.log('  [成本閘] 使用者取消，跳過此回。');
            continue;
          }
        }
      }

      // 4. Pass 1
      const ZERO_USAGE = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
      let pass1Result;
      if (dryRun) {
        pass1Result = { parsed: { big_questions: [] }, usage: ZERO_USAGE };
        console.log('  [dry-run] Pass 1 略過');
      } else {
        console.log('  Pass 1 執行中...');
        pass1Result = await callPass1API(anthropicClient, blankBase64, blankMediaType);
        console.log(`  Pass 1 完成 — ${pass1Result.usage.input_tokens}in / ${pass1Result.usage.output_tokens}out`);
      }
      prevUsage = dryRun ? null : pass1Result.usage;
      const budgetHit1 = dryRun ? false : cost.add(pass1Result.usage);
      record.pass1     = { status: 'success', usage: pass1Result.usage };
      record.cost_twd += dryRun ? 0 : computeCost(pass1Result.usage).cost_twd;

      if (budgetHit1 && !dryRun) {
        console.error(`\n⛔ 週預算 NT$${budgetTwd} 已觸頂，硬停。`);
        record.status = 'budget_exceeded';
        records.push(record);
        break;
      }

      const pass1Structure = pass1Result.parsed;

      // 5. Pass 2（需要 ANS 圖片）
      let pass2Result;
      if (!hasAns) {
        console.log('  Pass 2 略過（無標答資料夾）');
        record.pass2 = { status: 'skipped_no_ans' };
      } else {
        const ansP1Path = findRoundPageFile(ansFolder, round, 1, ansFiles);
        const ansP2Path = findRoundPageFile(ansFolder, round, 2, ansFiles);

        let ansBuf;
        if (ansP1Path && ansP2Path) {
          const a1 = await readFile(ansP1Path);
          const a2 = await readFile(ansP2Path);
          ansBuf = dryRun ? a1 : await stitchTwoPagesVertically(a1, a2);
        } else if (ansP1Path ?? ansP2Path) {
          ansBuf = await readFile(ansP1Path ?? ansP2Path);
        } else {
          console.log(`  Pass 2 略過（Round ${round} 無 ANS 圖片）`);
          ansBuf = null;
        }

        if (ansBuf) {
          const ansBase64    = ansBuf.toString('base64');
          const ansMediaType = detectMediaType(ansBuf);

          if (dryRun) {
            pass2Result = { parsed: pass1Structure, usage: ZERO_USAGE };
            console.log('  [dry-run] Pass 2 略過');
          } else {
            console.log('  Pass 2 執行中...');
            pass2Result = await callPass2API(anthropicClient, ansBase64, ansMediaType, pass1Structure);
            console.log(`  Pass 2 完成 — ${pass2Result.usage.input_tokens}in / ${pass2Result.usage.output_tokens}out`);
          }
          prevUsage = dryRun ? null : pass2Result.usage;
          const budgetHit2 = dryRun ? false : cost.add(pass2Result.usage);
          record.pass2     = { status: 'success', usage: pass2Result.usage };
          record.cost_twd += dryRun ? 0 : computeCost(pass2Result.usage).cost_twd;

          if (budgetHit2 && !dryRun) {
            console.error(`\n⛔ 週預算 NT$${budgetTwd} 已觸頂，硬停。`);
            record.status = 'budget_exceeded';
            records.push(record);
            break;
          }
        }
      }

      const pass1And2Structure = (pass2Result?.parsed) ?? pass1Structure;

      // 6. Pass 3
      let pass3Parsed = null;
      if (dryRun) {
        record.pass3 = { status: 'dry_run_skipped' };
        console.log('  [dry-run] Pass 3 略過');
      } else {
        console.log('  Pass 3 執行中...');
        const pass3Result = await callPass3API(anthropicClient, blankBase64, blankMediaType, pass1And2Structure);
        console.log(`  Pass 3 完成 — ${pass3Result.usage.input_tokens}in / ${pass3Result.usage.output_tokens}out`);
        prevUsage    = pass3Result.usage;
        pass3Parsed  = pass3Result.parsed;
        const budgetHit3 = cost.add(pass3Result.usage);
        record.pass3     = { status: 'success', usage: pass3Result.usage };
        record.cost_twd += computeCost(pass3Result.usage).cost_twd;

        if (budgetHit3) {
          console.error(`\n⛔ 週預算 NT$${budgetTwd} 已觸頂，硬停。`);
          record.status = 'budget_exceeded';
          records.push(record);
          break;
        }
      }

      // 7. 存 output JSON（每回完整結果）
      if (!dryRun && pass3Parsed) {
        const outDir = join(outputRoot, bpIdPrefix);
        await mkdir(outDir, { recursive: true });
        const outPath = join(outDir, `${blueprintId}.json`);
        await writeFile(outPath, JSON.stringify({
          blueprint_id:  blueprintId,
          created_at:    new Date().toISOString(),
          blank_folder:  blankFolder,
          ans_folder:    ansFolder,
          pass1:         pass1Structure,
          pass2:         pass1And2Structure,
          pass3:         pass3Parsed,
        }, null, 2), 'utf-8');
        console.log(`  💾 結果已存：${outPath}`);
      }

      record.status     = dryRun ? 'dry_run' : 'success';
      record.finished_at = new Date().toISOString();
      console.log(`  ✅ ${blueprintId} 完成`);
    } catch (err) {
      record.status = 'error';
      record.error  = err.message;
      record.finished_at = new Date().toISOString();
      console.error(`  ❌ ${blueprintId} 失敗：${err.message}`);
    }

    records.push(record);
  }

  const reportPath = writeReport ? await writeBatchReport(records, batchId, logsRoot) : null;
  return { records, reportPath, totalCostTwd: cost.getRunningTwd() };
}

// ───────────────────────────────────────────────
// CLI 入口（直接執行時）
// ───────────────────────────────────────────────
async function main() {
  if (!TOTAL_ROUNDS || TOTAL_ROUNDS < 1) {
    console.error('用法：node scripts/run-blueprint-batch.mjs --blank <dir> --ans <dir> --rounds <n> [--start-round <n>] --blueprint-id <id>');
    exit(1);
  }

  let anthropicClient = null;

  if (!DRY_RUN) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('❌ 未設置 ANTHROPIC_API_KEY，請設置後重新執行，或加 --dry-run 測試。');
      exit(1);
    }
    // 動態 import，避免 import 時即觸發（乾跑不需要）
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    anthropicClient = new Anthropic({ apiKey });
  }

  const rl = createInterface({ input, output });
  const askConfirm = async (msg) => {
    const ans = (await rl.question(msg)).trim().toLowerCase();
    return ans === 'yes' || ans === 'y';
  };

  try {
    await runBatch({
      anthropicClient,
      blankFolder:  BLANK_FOLDER,
      ansFolder:    ANS_FOLDER,
      totalRounds:  TOTAL_ROUNDS,
      startRound:   START_ROUND,
      bpIdPrefix:   BP_ID_PREFIX,
      budgetTwd:    BUDGET_TWD,
      dryRun:       DRY_RUN,
      askConfirm,
      outputRoot:   OUTPUT_ROOT,
      logsRoot:     LOGS_ROOT,
    });
  } finally {
    rl.close();
  }
}

// 只有直接執行時才呼叫 main()
// import.meta.url 結尾 === argv[1] 路徑 → 是直接執行
if (import.meta.url === pathToFileURL(argv[1]).href) {
  main().catch((e) => {
    console.error('未預期錯誤：', e);
    exit(1);
  });
}
