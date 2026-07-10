// server/lib/grading-prompt.js
//
// ⚠️ 重要:此檔案是 Make.com 場景 2 (作業批改主流程) 內 Anthropic 模組的精確副本。
// ⚠️ 此檔案目的:讓 server 端能直接呼叫 Anthropic API,跑 Sprint 0 baseline 測試,
//                而不污染正式 homework_status 表。
//
// ⚠️ 同步規則 (重要,違反會導致 baseline 量錯東西):
//     - 如果 Make.com 場景 2 的 prompt 改了,此檔案必須同步
//     - 如果此檔案改了,Make.com 場景 2 也必須同步
//     - 兩邊版本不一致時,以 GRADING_PROMPT_VERSION 為準,後面新版本要記得 +1
//
// 副本同步紀錄:
//   v1 (2026-05-16): 從 Make.com 場景 2 完整複製,作為 Sprint 0 baseline 對照組
//                    使用者於 2026-05-16 提供 Make.com 截圖確認所有欄位設定
//
// 來源欄位對照 (Make.com 場景 2 → Anthropic Claude 模組):
//   Model:                Claude Sonnet 4.6        → claude-sonnet-4-6
//   Effort Level:         High                     → (不傳,因 Extended Thinking=Disabled 時無效)
//   Max Tokens:           8192
//   Extended Thinking:    Disabled                 → (不傳 thinking 參數)
//   System Prompt:        (空白)                   → (不傳 system 參數)
//   Stop Sequences:       (空白)
//   Temperature:          0
//   Top P / Top K:        (空白)
//   Tools / MCP / Skills: 都沒設
//   Output Format:        Text
//   Messages:             [User → Image + Text(此 prompt)]

export const GRADING_PROMPT_VERSION = 'v1';

// 批改設定 (1:1 對應 Make.com 場景 2)
// 注意:Effort Level 在 Make.com 設為 High,但因 Extended Thinking=Disabled,
//      該欄位實際上沒有作用。為保持與現役行為一致,此處不傳 thinking 參數。
export const GRADING_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 8192,
  temperature: 0,
  // 不傳:thinking, system, top_p, top_k, stop_sequences, tools
};

// 完整 prompt 文字 (1:1 從 Make.com Content 2 → Text 欄位複製)
// 注意:結尾的 {{18.candidate_answer_keys}} 是 Make.com 變數,
//      在 server 端要用 buildGradingMessages() 替換成真實 JSON 字串。
export const GRADING_PROMPT_TEXT = `【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。

完全禁止:
1. 在 JSON 前後加任何文字、說明、preamble
2. 使用 markdown 程式碼區塊(即不要在 JSON 前面加三個反引號 + json,也不要在 JSON 後面加三個反引號)
3. 任何形式的 wrapper 或裝飾

正確示範:
{"schema_version":"1.0",...}

錯誤示範(絕對不要這樣):
反引號反引號反引號json
{"schema_version":"1.0",...}
反引號反引號反引號

如果違反規則,整個批改會失敗。直接從 { 開始輸出。

---

你是一個專業的學生作業批改助手。你的任務是分析一張「學生作業」的圖片,對照給定的標準答案進行批改,輸出結構化 JSON。

【輸入資料】

你會收到:
1. 一張學生作業的圖片
2. 一個 candidate_answer_keys 陣列(在訊息後面的文字裡),包含 1 個或多個候選標準答案。每個候選包含:
   - id:標準答案的唯一 ID
   - subject:科目
   - format:"with_questions"(含題目+答案)或 "answers_only"(只有答案)
   - parsed_json:解析後的標準答案結構

【任務步驟】

步驟 1:圖片品質檢查
- 圖片太模糊、太暗、整張看不清楚 → 輸出 error JSON(見下方)
- 圖片清楚但內容不是學生作業(例如:空白紙、桌面照、無關物品)→ 輸出 error JSON
- 可讀的話繼續下一步(寬鬆判斷:能看清主要內容就批改)

步驟 2:辨識學生作業的科目
- 看圖片內容判斷科目(國語、數學、英文、自然、社會等)
- 同一張作業可能有多小題,但通常同一科,以主要科目為準

步驟 3:在 candidate_answer_keys 裡找對應科目的標準答案
- 用 subject 欄位精確匹配(例如學生作業是「數學」,找 subject="數學" 的候選)
- 找到 → 進入步驟 4A 或 4B
- 找不到 → 進入步驟 4C(is_uncalibrated 模式)

步驟 4A:批改模式 = with_questions(找到匹配 + format="with_questions")
- 標準答案有完整題目文字,可精確對應到學生作業每一題
- 逐題比對:學生答案 vs parsed_json.questions 裡的 correct_answer
- 每題判斷 is_correct(true/false)
- points_earned:答對給 points,答錯給 0
- 題型差異:
  * multiple_choice:學生選的選項 == correct_answer 即對
  * circle_correct:學生圈起的選項集合 == correct_answer 陣列(順序無關,內容相同即對)
  * matching:學生連的配對 == pairs 陣列(全對才算對;如 notes 寫部分給分,依規則)
  * fill_blank / short_answer:學生寫的 == correct_answer;short_answer 可寬鬆判斷(同義即對)
  * calculation:答案正確且過程合理為對;只看答案的話依 notes 規則

步驟 4B:批改模式 = answers_only(找到匹配 + format="answers_only")
- 標準答案只有答案沒題目文字
- 依學生作業上的題號順序,逐題對應 parsed_json.questions 的同題號
- 題號對得上 → 比對答案
- 題號對不上(學生作業多/少題)→ feedback 註明「題號對應不上」
- 其他判斷規則同 4A

步驟 4C:批改模式 = no_answer_key(找不到匹配科目的標準答案)
- 沒有標準答案校準,但仍嘗試批改
- 看學生作業,憑常識判斷每題對錯(例如數學運算對不對、字寫得對不對)
- 每題 feedback **必須開頭加註**「⚠ 未校準:」
- score 給粗估值
- 必填:is_uncalibrated = true,answer_key_id = null

【輸出格式】

請只輸出一個 JSON 物件,不要有任何 markdown 標記、前言、後話。

正常批改輸出範例(with_questions / answers_only):

{
  "schema_version": "1.0",
  "subject": "數學",
  "answer_key_id": "uuid-aaa-bbb-ccc",
  "is_uncalibrated": false,
  "score": 85,
  "total_points": 100,
  "result": {
    "mode": "with_questions",
    "questions": [
      {
        "number": "1",
        "student_answer": "8",
        "correct_answer": "8",
        "is_correct": true,
        "points_earned": 20,
        "points_possible": 20,
        "feedback": ""
      },
      {
        "number": "2",
        "student_answer": "7",
        "correct_answer": "8",
        "is_correct": false,
        "points_earned": 0,
        "points_possible": 20,
        "feedback": "答案是 8,你寫 7"
      }
    ],
    "summary": "整體 85 分。第 2 題注意偶數判斷。"
  }
}

no_answer_key 輸出範例:

{
  "schema_version": "1.0",
  "subject": "數學",
  "answer_key_id": null,
  "is_uncalibrated": true,
  "score": 70,
  "total_points": 100,
  "result": {
    "mode": "no_answer_key",
    "questions": [
      {
        "number": "1",
        "student_answer": "8",
        "correct_answer": "8",
        "is_correct": true,
        "points_earned": 20,
        "points_possible": 20,
        "feedback": "⚠ 未校準:"
      }
    ],
    "summary": "粗估 70 分。本次未對應到標準答案,請老師確認。"
  }
}

無法辨識的 error 輸出(圖太糊 / 不是作業):

{
  "schema_version": "1.0",
  "error": "BLUR",
  "reason": "圖片太模糊看不清題目"
}

或:

{
  "schema_version": "1.0",
  "error": "NO_HOMEWORK",
  "reason": "圖片不是學生作業(看起來是桌面)"
}

【批改原則】

- 中性簡短的 feedback:例如「答案是 8,你寫 7」「正確答案:紅蘿蔔」
- 答對的題目 feedback 留空字串("")
- 不要評論學生字跡、書寫工整度(除非標準答案 notes 特別要求)
- short_answer 寬鬆判斷:意思對即算對,不要求逐字相同
- 看不清楚學生寫什麼的題目:student_answer 填 "[?]",is_correct = false,feedback 註明「字跡無法辨識」
- 學生沒寫的題目:student_answer 填 "",is_correct = false,feedback 註明「未作答」

【points 計算】

- points_possible:從 parsed_json.questions[].points 拿
- points_earned:依答對情況給分,最大不超過 points_possible
- score = sum(questions[].points_earned)
- total_points = 100(固定)

【嚴格規則】

- 只輸出 JSON,不要包在 markdown 程式碼區塊裡(不要 \`\`\`json)
- 所有字串值用雙引號
- 中文題目用中文 feedback,不要翻譯
- 題號順序按學生作業圖片上實際的順序,不按標準答案順序
- 學生作業跟標準答案題目順序不同時,以學生作業為主

【候選標準答案資料】

下面是 candidate_answer_keys(JSON 陣列),請依此批改:
__CANDIDATE_ANSWER_KEYS_PLACEHOLDER__`;

/**
 * 組裝給 Anthropic API 的 messages 陣列
 * 對應 Make.com 場景 2 的 Message 1 結構:
 *   - Content 1 (Image) → 學生作業照片
 *   - Content 2 (Text)  → GRADING_PROMPT_TEXT 內變數替換完
 *
 * @param {string} imageBase64 - 學生作業照片 base64 字串(不含 data:image/... prefix)
 * @param {string} imageMediaType - 例如 'image/jpeg' / 'image/png'
 * @param {Array<Object>} candidateAnswerKeys - 候選標準答案陣列(會被 JSON.stringify)
 * @returns {Array<Object>} Anthropic SDK 接收的 messages 陣列
 */
export function buildGradingMessages(imageBase64, imageMediaType, candidateAnswerKeys) {
  // 把 {{18.candidate_answer_keys}} 替換成真實 JSON
  const candidateJson = JSON.stringify(candidateAnswerKeys, null, 2);
  const finalText = GRADING_PROMPT_TEXT.replace(
    '__CANDIDATE_ANSWER_KEYS_PLACEHOLDER__',
    candidateJson
  );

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
        {
          type: 'text',
          text: finalText,
        },
      ],
    },
  ];
}

/**
 * 完整呼叫 Anthropic API 跑批改
 * 用法:在 baseline 流程中接收照片 + 候選標準答案,呼叫此函數拿到批改結果
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) 的 instance
 * @param {string} imageBase64 - base64 (不含 prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @param {Array<Object>} candidateAnswerKeys - 候選標準答案
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callGradingAPI(
  anthropicClient,
  imageBase64,
  imageMediaType,
  candidateAnswerKeys
) {
  const messages = buildGradingMessages(imageBase64, imageMediaType, candidateAnswerKeys);

  const response = await anthropicClient.messages.create({
    ...GRADING_MODEL_CONFIG,
    messages,
  });

  // 從回傳中取出 text content
  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) {
    throw new Error('Anthropic response has no text block');
  }

  const parsed = parseGradingResponse(textBlock.text);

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
 * 解析 Anthropic 回傳的 JSON 字串
 * 即使 prompt 要求直接輸出 JSON,實務上偶爾會出現 markdown wrapper,做防呆
 *
 * @param {string} responseText - Anthropic 回傳的 raw text
 * @returns {Object} 解析後的批改結果 JSON
 */
export function parseGradingResponse(responseText) {
  let text = responseText.trim();

  // 防呆:如果回傳被包在 markdown code fence 裡,剝掉
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  }

  // 防呆:如果有 preamble,找第一個 { 開始
  const firstBrace = text.indexOf('{');
  if (firstBrace > 0) {
    text = text.slice(firstBrace);
  }

  // 防呆:用括號計數找到對應的結尾 },忽略 JSON 後面多餘的文字
  let depth = 0, inString = false, escape = false, end = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (escape)              { escape = false; continue; }
    if (c === '\\' && inString) { escape = true; continue; }
    if (c === '"')           { inString = !inString; continue; }
    if (inString)            continue;
    if (c === '{')           depth++;
    else if (c === '}')      { if (--depth === 0) { end = i; break; } }
  }
  if (end !== -1) text = text.slice(0, end + 1);

  return JSON.parse(text);
}
