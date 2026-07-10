// server/lib/run-logger.js
//
// Sprint B Day 2 — B1 量測紀錄(對齊 v0.5 §4.4)
//
// 設計鎖點:
// - JSONL 一行一筆 record,append-only
// - 檔路徑:`logs/sprint-b-b1-runs.jsonl`(對齊 v0.5 §4.4)
// - record schema:15 欄(對齊 v0.5 §4.4 jsonc 區塊)
// - **不含人工時間欄**(對齊 v0.4 §4.4 防呆條款:碼錶非時間戳;Day 3 使用者另記)
// - prompt_version + blueprint_id 必填(對齊 v0.4 §8.9 拍板 #4)
// - cost 公式:Sonnet 4.6 公開單價 $3 input / $15 output / $0.30 cache_read per 1M tokens
//   (對齊 server/index.js 既有 SONNET_INPUT_PRICE_PER_MTOK / SONNET_OUTPUT_PRICE_PER_MTOK)
//   Day 3 真跑時用實際 usage 對(若單價變動,改 SONNET_* 常數)
//
// 不擴 DB schema(對齊 v0.5 §4.4「不動 DB schema」+ Sprint A 禁區「baseline_tests 既有欄位不擴」)

import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';

export const RUN_LOG_FILE_PATH = 'logs/sprint-b-b1-runs.jsonl';

// Sonnet 4.6 公開單價(USD per 1M tokens)
// 與 server/index.js SONNET_INPUT_PRICE_PER_MTOK / SONNET_OUTPUT_PRICE_PER_MTOK 對齊
// 若 Anthropic 改價,改這裡 + server/index.js
export const SONNET_INPUT_PRICE_PER_MTOK = 3;
export const SONNET_OUTPUT_PRICE_PER_MTOK = 15;
export const SONNET_CACHE_READ_PRICE_PER_MTOK = 0.3;
// cache_creation 在 Anthropic 計費上等於 input(實際算 input × 1.25 for 5-min cache writes;
// 此處保守用 input 單價,Day 3 真跑時對齊 Anthropic billing dashboard 再調)
export const SONNET_CACHE_CREATION_PRICE_PER_MTOK = 3;

// 即期匯率(用於 cost_twd 顯示;Day 3 真跑時對齊當下匯率)
export const DEFAULT_TWD_PER_USD = 31.5;

/**
 * 從 Anthropic response.usage 物件算 cost。
 *
 * @param {Object} usage - { input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens }
 * @param {number} [twdPerUsd] - 即期匯率,預設 31.5
 * @returns {{cost_usd: number, cost_twd: number}}
 */
export function computeCost(usage, twdPerUsd = DEFAULT_TWD_PER_USD) {
  const inputTokens = usage?.input_tokens ?? 0;
  const outputTokens = usage?.output_tokens ?? 0;
  const cacheReadTokens = usage?.cache_read_input_tokens ?? 0;
  const cacheCreationTokens = usage?.cache_creation_input_tokens ?? 0;

  const costUsd =
    (inputTokens * SONNET_INPUT_PRICE_PER_MTOK) / 1_000_000 +
    (outputTokens * SONNET_OUTPUT_PRICE_PER_MTOK) / 1_000_000 +
    (cacheReadTokens * SONNET_CACHE_READ_PRICE_PER_MTOK) / 1_000_000 +
    (cacheCreationTokens * SONNET_CACHE_CREATION_PRICE_PER_MTOK) / 1_000_000;

  return {
    cost_usd: costUsd,
    cost_twd: costUsd * twdPerUsd,
  };
}

/**
 * 組裝完整 run record(對齊 v0.5 §4.4 schema 15 欄)
 *
 * @param {Object} opts
 * @param {'pass_1_pos_extraction'|'pass_2_expected_extraction'|'pass_4_grading_transcription'} opts.passName
 * @param {string}  opts.promptVersion       - e.g. 'pass1-v0.5' / 'pass2-v0.5'
 * @param {string}  opts.blueprintId         - 對應 blueprints row / 單元 ID(如 'sprint-b-paper-38')
 * @param {number}  opts.attemptIdx          - 1 起算,含 validator retry
 * @param {Date}    opts.startedAt
 * @param {Date}    opts.finishedAt
 * @param {string}  opts.model               - e.g. 'claude-sonnet-4-6'
 * @param {Object}  opts.usage               - { input_tokens, output_tokens, cache_read_input_tokens, cache_creation_input_tokens }
 * @param {'success'|'retry_success'|'fallback_success'|'validator_fail'|'api_error'} opts.resultStatus
 *   - `fallback_success` (v0.7.1):attempt 1+2 都 validator_fail (self_check_inconsistent),
 *     但 caller 端 hasFullC1cEndorsement=true 觸發 driver fallback,結構放行。
 *     此 record 由 caller 在 runWithRetry 外手動 log,attempt_idx = attempts.length + 1。
 * @param {string|null} opts.validatorFailure - validator 失敗 kind(對齊 pass1-validate.js / pass2-validate.js return 的 kind)或 null。
 *   - fallback_success 時填 'self_check_inconsistent'(保留 audit 軌跡)
 * @returns {Object} record(15 欄,JSON-safe)
 */
export function buildRunRecord(opts) {
  const durationMs = opts.finishedAt.getTime() - opts.startedAt.getTime();
  const cost = computeCost(opts.usage);

  return {
    pass_name: opts.passName,
    prompt_version: opts.promptVersion,
    blueprint_id: opts.blueprintId,
    attempt_idx: opts.attemptIdx,
    started_at: opts.startedAt.toISOString(),
    finished_at: opts.finishedAt.toISOString(),
    duration_ms: durationMs,
    model: opts.model,
    input_tokens: opts.usage?.input_tokens ?? 0,
    output_tokens: opts.usage?.output_tokens ?? 0,
    cache_read_tokens: opts.usage?.cache_read_input_tokens ?? 0,
    cache_creation_tokens: opts.usage?.cache_creation_input_tokens ?? 0,
    cost_usd: cost.cost_usd,
    cost_twd: cost.cost_twd,
    result_status: opts.resultStatus,
    validator_failure: opts.validatorFailure ?? null,
  };
}

/**
 * 把 record append 到 JSONL 檔。
 * 不存在則建立目錄 + 檔。
 *
 * @param {Object} record - 通常是 buildRunRecord() 的回傳
 */
export function logRunRecord(record) {
  const dir = dirname(RUN_LOG_FILE_PATH);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  appendFileSync(RUN_LOG_FILE_PATH, JSON.stringify(record) + '\n', 'utf-8');
}
