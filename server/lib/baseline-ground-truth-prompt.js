// server/lib/baseline-ground-truth-prompt.js
//
// Sprint 0 — Ground Truth 解析 prompt
// 對應藍圖 SPRINT_0_BLUEPRINT.md §3.2
//
// 讀「老師用紅筆批改過的學生作業」照片,輸出結構化 JSON。
// 用於 baseline 準確度測試的 ground truth 來源。
//
// 注意:此 prompt 不在 Make.com 場景內,純粹是 server 端 baseline 系統的新增邏輯。
//      與 grading-prompt.js 結構刻意對齊:同樣有 *_VERSION / *_MODEL_CONFIG / *_PROMPT_TEXT
//      + buildMessages / callAPI / parseResponse,方便對照閱讀。

/**
 * @deprecated 2026-05-20
 *
 * Ground truth 機制已改為「人類逐題複核」(方案 B),參見 docs/PROJECT_HISTORY.md §7.3。
 *
 * 此檔案保留作為歷史紀錄,但已從批改流程中移除。
 * 不要 import 此檔案。不要試圖修復其準確度問題(策略已轉向)。
 */

export const GROUND_TRUTH_PROMPT_VERSION = 'v1';

export const GROUND_TRUTH_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 4096,
  temperature: 0,
};

export const GROUND_TRUTH_PROMPT_TEXT = `你是一個閱讀手寫批改作業照片的助手。

你會收到一張照片,內容是「老師用紅筆批改過的學生作業」。
你的任務是把老師的批改結果結構化成 JSON。

【閱讀規則】
1. 紅筆通常代表老師的標記:打勾(✓)、打叉(✗)、寫分數
2. 整份作業的總分通常寫在最上面或最下面,用紅筆圈起來
3. 每題的對錯依紅筆標記判斷:
   - 打勾或沒劃記 → 對
   - 打叉、畫線、寫「錯」、寫正確答案 → 錯
4. 如果老師有訂正答案,記下「老師寫的正確答案」

【特別注意】
- 不要批改學生的答案,你不是批改者
- 只記錄老師「已經做出的判斷」
- 如果某題完全看不出老師有改 → mark as "uncertain"

【輸出 JSON 格式】
{
  "total_score": 78,
  "total_score_confidence": "high" | "low" | "uncertain",
  "questions": [
    {
      "question_index": 1,
      "judgment": "correct" | "incorrect" | "uncertain",
      "student_answer_text": "學生寫的內容(從照片讀,可能省略)",
      "teacher_correction": "老師訂正的內容(若有)",
      "confidence": "high" | "medium" | "low"
    }
  ],
  "notes": "整份作業的觀察備註,例如「老師有額外寫評語」"
}

【絕對不可違反】
- 只輸出 JSON,前後不要任何說明
- 不要 markdown code fence
- 看不清楚的就標 uncertain,不要猜`;

/**
 * 組裝給 Anthropic API 的 messages 陣列(紅筆照片 → ground truth JSON)
 *
 * @param {string} imageBase64 - 紅筆改過照片的 base64(不含 prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @returns {Array<Object>}
 */
export function buildGroundTruthMessages(imageBase64, imageMediaType) {
  return [
    {
      role: 'user',
      content: [
        {
          type: 'image',
          source: {
            type: 'base64',
            media_type: imageMediaType,
            data: imageBase64,
          },
        },
        { type: 'text', text: GROUND_TRUTH_PROMPT_TEXT },
      ],
    },
  ];
}

/**
 * 呼叫 Anthropic API 解析紅筆改過照片
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) instance
 * @param {string} imageBase64
 * @param {string} imageMediaType
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callGroundTruthAPI(
  anthropicClient,
  imageBase64,
  imageMediaType
) {
  const messages = buildGroundTruthMessages(imageBase64, imageMediaType);

  const response = await anthropicClient.messages.create({
    ...GROUND_TRUTH_MODEL_CONFIG,
    messages,
  });

  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) {
    throw new Error('Anthropic response has no text block');
  }

  const parsed = parseGroundTruthResponse(textBlock.text);

  return {
    raw: response,
    parsed,
    usage: {
      input_tokens: response.usage?.input_tokens,
      output_tokens: response.usage?.output_tokens,
    },
  };
}

/**
 * 解析 Ground Truth API 回傳的 JSON
 */
export function parseGroundTruthResponse(responseText) {
  let text = responseText.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }
  const firstBrace = text.indexOf('{');
  if (firstBrace > 0) text = text.slice(firstBrace);
  return JSON.parse(text);
}
