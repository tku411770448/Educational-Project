import { runBatch } from './run-blueprint-batch.mjs';
import Anthropic from '@anthropic-ai/sdk';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('❌ 請先設定 ANTHROPIC_API_KEY');
  process.exit(1);
}

const client = new Anthropic({ apiKey });
const rl = createInterface({ input, output });
const askConfirm = async (msg) => {
  const ans = (await rl.question(msg)).trim().toLowerCase();
  return ans === 'yes' || ans === 'y';
};

const blank = process.env.GRADE1_BLANK_FOLDER;
const ans   = process.env.GRADE1_ANSWER_KEY_FOLDER;
const id    = 'KH_G1S2_MA_PL';
const outputRoot = 'grades/grade-01/math/artifacts';

if (!blank || !ans) {
  console.error('請設定 GRADE1_BLANK_FOLDER 與 GRADE1_ANSWER_KEY_FOLDER；不可把個人絕對路徑寫入 repo。');
  process.exit(1);
}

// 設為 true → 只重跑 Pass 2（ANS 重新命名後使用）
// 設為 false → 完整跑 Pass 1+2+3
const ONLY_PASS2 = true;

const batches = [
  { startRound: 1,  totalRounds: 10 },
  { startRound: 11, totalRounds: 10 },
  { startRound: 21, totalRounds: 10 },
  { startRound: 31, totalRounds: 12 },
];

for (const { startRound, totalRounds } of batches) {
  console.log(`\n${'='.repeat(50)}`);
  console.log(`Batch R${String(startRound).padStart(2,'0')}~R${String(startRound+totalRounds-1).padStart(2,'0')}${ONLY_PASS2 ? ' [only-pass2]' : ''}`);
  console.log('='.repeat(50));
  await runBatch({
    anthropicClient: client,
    blankFolder: blank,
    ansFolder: ans,
    totalRounds,
    startRound,
    bpIdPrefix: id,
    budgetTwd: 600,
    onlyPass2: ONLY_PASS2,
    askConfirm,
    outputRoot,
  });
}

rl.close();
console.log('\n===== ALL DONE =====');
