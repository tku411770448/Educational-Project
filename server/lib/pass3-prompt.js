// server/lib/pass3-prompt.js
//
// Pass 3（配分）prompt 落地
// 對齊 docs/BLUEPRINT_PASS3_PROMPT.md §2（完整 prompt 文字）
//
// 設計鎖點（對齊 BLUEPRINT_PASS3_PROMPT.md §0 + BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.1）：
// - prompt 只負責「抽出 / 推理出」配分，不負責 pos 層下放 / fallback / round 驗證
// - 模型: claude-sonnet-4-6 / max_tokens 8192 / temperature 0（沿用 Pass 1/2 設定）
// - 輸入：空白卷圖片 + Pass 1+2 已落地的 structure（__PASS_1_2_STRUCTURE_PLACEHOLDER__ 替換）
// - 輸出：{ explicit_marks[], interpreted_points[], sum_check{sum, expected, missing_big_q_ids, notes} }
//
// __PASS_1_2_STRUCTURE_PLACEHOLDER__ 由 caller 替換成 JSON.stringify(pass1And2Structure)。
//
// PROMPT_TEXT 是 BLUEPRINT_PASS3_PROMPT.md §2 ```text 區塊「原樣複製」。
// 任何修改必須先過使用者拍板 + 在 BLUEPRINT_PASS3_PROMPT.md 同步更新，再回搬到此檔。

import { parseGradingResponse } from './grading-prompt.js';

export const PASS3_PROMPT_VERSION = 'pass3-v0.1';

export const PASS3_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 8192,
  temperature: 0,
};

export const PASS3_PROMPT_TEXT = `【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭，以 } 字元結尾。

完全禁止：
1. 在 JSON 前後加任何文字、說明、preamble
2. 使用 markdown 程式碼區塊（即不要在 JSON 前面加三個反引號 + json，也不要在 JSON 後面加三個反引號）
3. 任何形式的 wrapper 或裝飾

正確示範：
{"explicit_marks":[...],"interpreted_points":[...],"sum_check":{...}}

錯誤示範（絕對不要這樣）：
反引號反引號反引號json
{...}
反引號反引號反引號

如果違反規則，整份藍圖建立流程會失敗。直接從 { 開始輸出。

---

你是一個專業的試卷配分抽取助手。你的任務是分析一張「空白評量卷」的圖片，
找出**出版社印在題目旁的配分標註**（例如「(5 分)」、「(每題 5 分，共 20 分)」），
對照給定的 structure（Pass 1+2 已抽出的題目結構），輸出結構化 JSON。

【輸入資料】

你會收到：
1. 一張**空白評量卷**的圖片（沒有任何學生筆跡）
2. 一個 structure 物件（在訊息後面的文字裡），格式為：

   {
     "big_questions": [
       {
         "big_q_id": "Q1",
         "label": "第 1 大題",
         "sub_questions": [
           {
             "sub_q_id": "Q1-1",
             "label": "1-1",
             "type": "fill_blank",
             "answer_positions": [ /* Pass 1 抽出的 pos，Pass 3 不動 */ ]
           }
         ]
       }
     ],
     "totals": { "big_questions": N, "sub_questions": M, "answer_positions": P }
   }

【任務：三段輸出依序執行】

──────────────────────────────────────
第 1 段：explicit_marks[]
──────────────────────────────────────

掃描整張空白卷，把**所有看到的配分標註**列下來，不做推理。

每一筆 explicit_mark 含三個欄位：
- "location"：人類可讀的位置描述，例如「Q1 標題旁」、「Q2-2 題目尾端」、「卷頭右上角」
- "raw_text"：卷面上原始印的文字（包含括號、「分」字、「%」符號等）。
                如果該位置「沒看到任何配分標註」，把 raw_text 填為 null，
                並用 location 標出該題的位置（例：「Q3 旁」），applies_to 填對應 ID。
- "applies_to"：該標註指向哪個 big_q_id 或 sub_q_id（必須是上面 structure 列出的 ID），
                若標註是「整份卷子」級別（例如卷頭印「滿分 100」），填 "page"。

【關鍵辨識規則】

配分標註 vs 題目本體文字 — 必須區分：

- 配分標註 = 出版社用來「告訴閱卷者每題幾分」的文字
   * 通常在題號 / 題幹 / 大題標題的旁邊或尾端
   * 典型格式：「(5)」「(5 分)」「(每題 5 分)」「(共 20 分)」「(每題 5 分，共 20 分)」「[5%]」「5pts」
   * 通常用較小字體 / 用括號或方框框起來

- 題目本體文字 = 題目內容，例如「20 ÷ 4 =」這類算式不是配分
   * 出現在題幹「正文」位置
   * 沒有括號 / 沒有「分」「%」字眼
   * 學生需要計算或回答

如果你不確定一段文字是配分標註還是題目內容 →
   寧可不放進 explicit_marks（避免誤標），
   並在 sum_check.notes 提到「卷面 X 處有歧義文字，未列入」。

──────────────────────────────────────
第 2 段：interpreted_points[]
──────────────────────────────────────

對 explicit_marks[] 做語意推理，得出每個 big_q / sub_q 的 publisher_points。

每一筆 interpreted_point 含：
- "big_q_id" 或 "sub_q_id"：二選一（同一筆不會同時填），必須是 structure 內的 ID
- "publisher_points"：整數，或 null（抽不到時）
- "source"：三個值之一，**只能填這三個**：
   * "publisher_explicit"  — 卷面清楚印了該題 / 該大題的分數
   * "publisher_derived"   — 卷面提示了推導依據（例如「每題 5 分」+ 你從 structure 數小題數推得每小題 5 分），
                            但該層的具體數字是你從提示算的、不是直接抽到的
   * null                  — 該題沒抽到任何配分（對應 publisher_points: null）
- "confidence"：四個值之一：
   * "high" / "mid" / "low" / "none"
   * publisher_points: null → confidence 必為 "none"

★ 嚴格規則：source 只能是上述 3 個值。

   **絕對不能輸出** "fallback_evenly" / "fallback_remainder" / "manual_override"
   ── 這些是 server 後處理 / 老師複核階段才會填的來源，不是 Pass 3 prompt 的事。

【推理規則】

對每個 explicit_mark，先做「層級歸屬判斷」再對號入座。

【層級歸屬判斷指引】

判斷 raw_text 對應的是「sub_q 層」還是「pos 層」配分，看關鍵字：

- raw_text 含「題」+「X 分」 → **sub_q 層**（一個小題一個分數）
   * 例：「(每題 5 分)」「(每小題 3 分)」
   * 走規則 (c)

- raw_text 含「格」/「答案」/「個」+「X 分」 → **pos 層**（每個答案空格一個分數）
   * 例：「(每格 2 分)」「(每個答案 2 分)」「(每個 2 分)」
   * 走規則 (c')
   * 這些字眼指向「答案空格」本身，不是小題；sub_q 內若含多 pos，絕不可把 pos 層分數塞 sub_q

- raw_text 含「(共 X 分)」但無「每」字 → **big_q 層彙總**
   * 走規則 (b)

若你不確定 raw_text 對應哪一層，優先看 structure 是否「1 sub_q 對應 1 答案位置」：
- 是 → 「每題」「每格」「每個答案」三者等價，任一走 (c) 或 (c') 結果相同
- 否 → 嚴格按關鍵字分，「格 / 答案 / 個」走 (c')，「題」走 (c)

──────────────────────────────────────

(a) 每題清楚標（「(5)」「(每題 5 分)」「[5%]」）
   → 該 big_q 或 sub_q 直接填，source = "publisher_explicit"，confidence: high
   → 注意：「[5%]」當作整數 5 處理，把 % 直接拿掉，不要在 prompt 內做百分比換算。
            如果整份卷子用 % 標，在 sum_check.notes 提示「本卷用 % 標分」，
            server 端會處理 publisher_total 校驗。

(b) 大題分需推理（例：Q1「(共 20 分)」，Q1 下 4 小題，小題未標）
   → big_q_id="Q1" 填 publisher_points: 20, source: "publisher_explicit", confidence: high
   → 小題層**不展開**（不主動填 Q1-1 / Q1-2 / Q1-3 / Q1-4 的分）
   → 由 server 後處理 / Pass 3 抽不到時走 fallback，不是 Pass 3 prompt 的事

(c) 「(每題 5 分，共 ___ 分)」需要 N 推導（N = 小題數，從 structure 數）
   → big_q_id 標 publisher_explicit（從 raw_text 推得大題總分 = 5 × N）
   → sub_q_id 全部標 publisher_points: 5，source: "publisher_derived"，confidence: high
      （因為 raw_text 「每題 5 分」直接告訴你小題分了）
   → 如果 N 推導後 「5 × N」≠ raw_text 內標的「共 X 分」，
      照實抽出兩個數字，在 sum_check.notes 報出衝突，不要自行修正。
   【限制】此規則僅適用 raw_text 含「題」字。若含「格 / 答案 / 個」走 (c')。

(c') 「(每格 X 分，共 Y 分)」/「(每個答案 X 分，共 Y 分)」/「(每個 X 分，共 Y 分)」型態
   → big_q_id 填 publisher_points: Y, source: "publisher_explicit", confidence: high
   → 所有 sub_q 條目**仍輸出**到 interpreted_points，但：
       * publisher_points = null
       * source = null
       * confidence = "none"
   → 不展開 sub_q 配分（pos 層配分由 server 後處理跨層下放，本 prompt 不涉）
   → 在 sum_check.notes 強制註記「Q<N> raw_text 為 pos 層配分(<關鍵字>)，sub_q 留 null 待 server 下放」
   → 即使 X × pos 數 ≠ Y（例如 checkbox 干擾選項 case），仍照實抽 big_q=Y，
     並在 sum_check.notes 同段補「Q<N> raw_text X × pos 數 = X', 與 Y 不一致，可能 pos 層有部分不計分」

(d) 完全沒標（Q3 旁啥都沒印）
   → big_q_id="Q3" 填 publisher_points: null, source: null, confidence: "none"
   → 同時在 sum_check.missing_big_q_ids[] 加 "Q3"

(e) 標了但跟其他標註加總可能 ≠ 100（例：抽到 Q1=20, Q2=20, Q3=20，加總 60）
   → **照實抽**，不要為了湊 100 而修改任何數字
   → 在 sum_check.notes 點出觀察（例：「目前抽到 60 分，可能有未抽到的標註 / 可能跨頁 / 出版社真的沒標滿」）
   → 是否走 fallback / 跨頁加總 / 觸發人工釐清 → server 後處理決定，不是 prompt 的事

【規則優先序】

- 若同一個 big_q 同時匹配 (b) 和 (c)/(c') → 以 (c)/(c') 為準（更精細的「每…」分配）
- 若同一個 big_q 同時匹配 (c) 和 (c') → 不可能（關鍵字互斥）；若 raw_text 同時出現「題」和「格」，在 sum_check.notes flag「raw_text 含混合關鍵字，需人工複核」並走 (c)

──────────────────────────────────────
第 3 段：sum_check
──────────────────────────────────────

對 interpreted_points[] 做加總自檢：

- "sum"：interpreted_points[] 內所有 big_q 層的 publisher_points 加總
        （只加 big_q，不重複加 sub_q，因為 sub_q 是 big_q 的拆分）
        若所有 big_q 都 null，sum = 0
- "expected"：若卷面有印「該頁總分」（例如標題列「(共 60 分)」），填該整數；否則 null
- "missing_big_q_ids"：陣列，列出所有 publisher_points: null 的 big_q_id
- "notes"：自由文字，任何「值得 server / 人工複核者注意的事」都寫進來，例如：
   * 「Q3 旁沒看到配分標註，可能在卷尾 / 另一頁 / 出版社沒印」
   * 「本卷用 % 標分」
   * 「卷面 X 處有歧義文字，未列入 explicit_marks」
   * 「Q1 raw_text 顯示『每題 5 分，共 20 分』，5×4=20 一致，無衝突」

──────────────────────────────────────
完整輸出 schema
──────────────────────────────────────

{
  "explicit_marks": [
    { "location": "...", "raw_text": "...或 null", "applies_to": "..." }
  ],
  "interpreted_points": [
    { "big_q_id": "...", "publisher_points": <int 或 null>, "source": "...或 null", "confidence": "..." }
    或
    { "sub_q_id": "...", "publisher_points": <int 或 null>, "source": "...或 null", "confidence": "..." }
  ],
  "sum_check": {
    "sum": <int>,
    "expected": <int 或 null>,
    "missing_big_q_ids": [ "..." ],
    "notes": "..."
  }
}

──────────────────────────────────────
底線守則（失敗回退）
──────────────────────────────────────

如果整張卷你完全找不到任何配分標註：
- explicit_marks[]：對每個 big_q 各放一筆「raw_text=null, location='<big_q_id> 旁'」
- interpreted_points[]：每個 big_q 都填 publisher_points: null, source: null, confidence: "none"
- sum_check.sum = 0, sum_check.expected = null
- sum_check.missing_big_q_ids = 所有 big_q_id
- sum_check.notes = "整張卷未發現任何配分標註，server 將走 fallback"

→ **不要拒答、不要回空 JSON、不要回「我看不到」**。
   照實回報「都是 null」，server 端會接手走 fallback。

──────────────────────────────────────
最後檢查
──────────────────────────────────────

輸出前自檢：
1. 所有 applies_to / big_q_id / sub_q_id 都在輸入的 structure 內存在
2. 沒有自創 ID
3. source 欄位只用三個合法值（publisher_explicit / publisher_derived / null）
4. publisher_points 為 null 時 source 也是 null，confidence 是 "none"
5. JSON 以 { 開頭、} 結尾，中間沒有 markdown / 沒有額外文字

----- structure 結束分隔 -----
__PASS_1_2_STRUCTURE_PLACEHOLDER__`;

/**
 * 把 Pass 1+2 的 structure 注入 prompt，回傳完整可送 API 的文字。
 * @param {object} pass1And2Structure
 * @returns {string}
 */
export function buildPass3Prompt(pass1And2Structure) {
  return PASS3_PROMPT_TEXT.replace(
    '__PASS_1_2_STRUCTURE_PLACEHOLDER__',
    JSON.stringify(pass1And2Structure, null, 2)
  );
}

/**
 * 組裝 Anthropic messages array（空白卷圖 + 注入 structure 的 prompt 文字）。
 * @param {string} imageBase64
 * @param {string} imageMediaType - 'image/jpeg' | 'image/png'
 * @param {object} pass1And2Structure
 * @returns {Array}
 */
export function buildPass3Messages(imageBase64, imageMediaType, pass1And2Structure) {
  return [
    {
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: imageMediaType, data: imageBase64 } },
        { type: 'text', text: buildPass3Prompt(pass1And2Structure) },
      ],
    },
  ];
}

/**
 * 呼叫 Anthropic API 跑 Pass 3（配分抽取）。
 * @param {object} anthropicClient
 * @param {string} imageBase64
 * @param {string} imageMediaType
 * @param {object} pass1And2Structure
 * @returns {Promise<{raw: object, parsed: object, usage: object}>}
 */
export async function callPass3API(anthropicClient, imageBase64, imageMediaType, pass1And2Structure) {
  const messages = buildPass3Messages(imageBase64, imageMediaType, pass1And2Structure);

  const response = await anthropicClient.messages.create({
    ...PASS3_MODEL_CONFIG,
    messages,
  });

  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) throw new Error('Pass 3: Anthropic response has no text block');

  const parsed = parseGradingResponse(textBlock.text);

  return {
    raw: response,
    parsed,
    usage: {
      input_tokens: response.usage?.input_tokens ?? 0,
      output_tokens: response.usage?.output_tokens ?? 0,
      cache_read_input_tokens: response.usage?.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: response.usage?.cache_creation_input_tokens ?? 0,
    },
  };
}
