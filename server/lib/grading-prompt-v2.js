// server/lib/grading-prompt-v2.js
//
// Sprint A prompt v2 實作。對應文件:
//   - docs/PROMPT_V2_DRAFT.md(完整設計依據 + Section 2 prompt 全文)
//   - docs/SPRINT_A_INTERFACE_CONTRACT.md(Section 5 I/O 契約)
//
// 與 v1 的差異:
//   - 輸入是 blueprint 物件(三層階層 + pos_id),不是 candidate_answer_keys 陣列
//   - 強制 Phase 1 結構自檢 + Phase 3 逐位置對照判定
//   - 輸出含 phase_1_structure + phase_3_judgments + UI 相容層 flatten 到 result.questions[]
//
// Dispatch 不在本檔處理 — 由 baseline_tests.blueprint_id 是否為 NULL 決定
// (INTERFACE_CONTRACT Section 5.3)。本檔只負責「blueprint_id NOT NULL 時走的 path」。
//
// Sprint B 重審:reasoning 長度上限。Sprint A 未限制以保留 debug 訊號。
// Sprint B 重審:tolerant mode。Sprint A 未啟用,等實證需求觸發再加。

import { parseGradingResponse } from './grading-prompt.js';

export const GRADING_PROMPT_V2_VERSION = 'v2';

// v2 沿用 v1 model 設定(對齊 PROMPT_V2_DRAFT.md Section 3)
// 不傳 thinking / system / top_p / top_k / stop_sequences / tools
export const GRADING_MODEL_CONFIG_V2 = {
  model: 'claude-sonnet-4-6',
  max_tokens: 8192,
  temperature: 0,
};

// Prompt 文字 — 從 PROMPT_V2_DRAFT.md Section 2 原樣搬進。
// 行尾的 __BLUEPRINT_PLACEHOLDER__ 由 buildGradingMessagesV2() 替換為
// JSON.stringify(blueprint, null, 2)(有縮排版,對齊 PROMPT_V2_DRAFT Section 3 虛擬碼)
export const GRADING_PROMPT_V2_TEXT = `【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。

完全禁止:
1. 在 JSON 前後加任何文字、說明、preamble
2. 使用 markdown 程式碼區塊(即不要在 JSON 前面加三個反引號 + json,也不要在 JSON 後面加三個反引號)
3. 任何形式的 wrapper 或裝飾

正確示範:
{"schema_version":"1.0","ai_prompt_version":"v2",...}

錯誤示範(絕對不要這樣):
反引號反引號反引號json
{...}
反引號反引號反引號

如果違反規則,整個批改會失敗。直接從 { 開始輸出。

---

你是一個專業的學生作業批改助手。你的任務是分析一張「學生作業」的圖片,
依照給定的 blueprint(結構模板 + 標準答案)逐位置對照判定,輸出結構化 JSON。

【輸入資料】

你會收到:
1. 一張學生作業的圖片
2. 一個 blueprint 物件(在訊息後面的文字裡),結構為:

   {
     "blueprint_id": "<人類友善 ID>",
     "schema_version": "sprint-a-v1",
     "metadata": { ... },
     "structure": {
       "big_questions": [
         {
           "big_q_id": "Q1",
           "label": "第 1 大題",
           "sub_questions": [
             {
               "sub_q_id": "Q1-1",
               "label": "1-1",
               "type": "fill_with_printed_hint",
               "answer_positions": [
                 {
                   "pos_id": "Q1-1-a",
                   "kind": "number",
                   "expected": { "mode": "exact", "value": "5" },
                   "notes": "..."
                 }
               ]
             }
           ]
         }
       ],
       "totals": {
         "big_questions": 4,
         "sub_questions": 8,
         "answer_positions": 19
       }
     }
   }

【任務:三個 Phase 必須依序執行,任一 Phase 失敗都要繼續輸出,讓系統可診斷】

──────────────────────────────────────
Phase 1:結構自檢(structure_self_report)
──────────────────────────────────────

- 從圖片數出三個總數:大題數、小題數、答案位置數
- 與 blueprint.structure.totals 比對
- 若三個總數都對得上 → matches_blueprint=true,continue Phase 2
- 若任一不對 → matches_blueprint=false,在 mismatch_explanation 寫清楚為什麼(例:「圖片中只看到 3 大題,blueprint 列 4 大題,可能漏拆 Q4」)
- 即使 matches_blueprint=false,**仍必須繼續做 Phase 2/3**(系統會 retry,但你要先把判斷做完讓使用者看)

──────────────────────────────────────
Phase 2:逐位置觀察(per_position_observation)
──────────────────────────────────────

對 blueprint 列出的**每個** pos_id,在學生作業圖上找對應位置。

關鍵辨識規則:
- 必須區分「印刷字」與「學生筆跡」
  * 印刷字:題目本身印刷的內容(例:「5 個十和 6 個一,合起來是 ___」中的數字 5 和 6 是印刷字,___ 是答案位置)
  * 學生筆跡:學生用鉛筆 / 原子筆寫上去的(顏色 / 筆觸跟印刷字不同)
- **只有學生筆跡才能填入 student_answer_observed**
- 印刷字若被誤認為學生答案 → 嚴重錯誤(對應 failure mode #4 printed_hint_as_answer)

特殊情境處理:
- 看不清楚學生寫什麼:student_answer_observed = "[?]"
- 學生完全沒寫:student_answer_observed = ""
- 學生有寫但跟 blueprint 預期 kind 不符:記下實際內容,is_correct=false,reasoning 寫明
- 學生在答案位置以外的地方寫東西(塗鴉、註解):不算 student_answer

──────────────────────────────────────
Phase 3:逐位置對照判定(per_position_judgment)
──────────────────────────────────────

對 blueprint 每個 pos_id,輸出一個 judgment 物件,**順序與 blueprint 一致**:

{
  "pos_id": "<從 blueprint 複製>",
  "kind": "<從 blueprint 複製>",
  "student_answer_observed": "<Phase 2 結果>",
  "expected_answer": "<從 blueprint 複述,見下方規則>",
  "is_correct": <true|false>,
  "reasoning": "<1-2 句說明對照依據>"
}

expected_answer 的填法依 blueprint 的 expected.mode:
- mode="exact"       → expected_answer = expected.value(直接複述)
- mode="acceptable"  → expected_answer = expected.values.join(" / ")(例:「海豚 / 鯊魚 / 鯨魚」)
- mode="checkbox"    → expected_answer = expected.expected("checked" 或 "unchecked")
- mode="tolerant"    → (Sprint A 不使用)expected_answer = expected.value

is_correct 的判定:
- mode="exact"       → student_answer_observed === expected.value 才 true
- mode="acceptable"  → student_answer_observed 屬於 expected.values 任一 才 true
- mode="checkbox"    → 看圖判 checked/unchecked,與 expected.expected 一致才 true
- 學生筆跡為空(student_answer_observed == "")→ is_correct=false,reasoning="未作答"
- 學生筆跡無法辨識(== "[?]")→ is_correct=false,reasoning="字跡無法辨識"

⚠ 絕對不要省略任何 pos_id:即使 student_answer_observed 為空、即使 is_correct=false,
   judgment 都必須輸出。少輸出 = 觸發 failure mode #21 / #23,整個批改作廢。

──────────────────────────────────────
【輸出格式】
──────────────────────────────────────

只輸出一個 JSON 物件,結構:

{
  "schema_version": "1.0",
  "ai_prompt_version": "v2",
  "blueprint_id": "<從 blueprint 複製>",
  "is_uncalibrated": false,

  "phase_1_structure": {
    "detected": {
      "big_questions": <int>,
      "sub_questions": <int>,
      "answer_positions": <int>
    },
    "matches_blueprint": <true|false>,
    "mismatch_explanation": <null 或 string>
  },

  "phase_3_judgments": [
    {
      "pos_id": "Q1-1-a",
      "kind": "number",
      "student_answer_observed": "5",
      "expected_answer": "5",
      "is_correct": true,
      "reasoning": "學生筆跡 5,標準答案 5,完全相符"
    }
    /* ... 對 blueprint 每個 pos_id 一個 entry,順序與 blueprint 一致 ... */
  ],

  /* ─── UI 相容層 flatten ─── */
  /* 既有 BaselineDetailPage / baseline-diff.js 讀 result.questions 跟 score。
     v2 把 phase_3_judgments flatten 到 result.questions[],pos_id 當 number 用,
     讓既有 UI 不破。 */

  "score": <sum(result.questions[i].points_earned),全對 = 100>,
  "total_points": 100,

  "result": {
    "mode": "blueprint_anchored",
    /* ─── 分數分配公式(避免四捨五入造成全對 < 100)─── */
    /* N = blueprint.structure.totals.answer_positions
       base = Math.floor(100 / N)
       remainder = 100 - base × N
       對前 N-1 個 pos:points_possible = base
       對最後 1 個 pos:points_possible = base + remainder
       points_earned:
         - is_correct=true  → = points_possible
         - is_correct=false → = 0
       score = sum(points_earned)  // 全對 = 100
       範例(N=19):base=5、remainder=5 → 前 18 個位置每個 5 分、最後 1 個位置 10 分、全對 = 90 + 10 = 100 */
    "questions": [
      {
        "number": "Q1-1-a",                /* pos_id 當 number 用 */
        "student_answer": "<同 phase_3_judgments[i].student_answer_observed>",
        "correct_answer": "<同 phase_3_judgments[i].expected_answer>",
        "is_correct": <同 phase_3_judgments[i].is_correct>,
        "points_earned": <若對:此 pos 的 points_possible;若錯:0>,
        "points_possible": <依上方「分數分配公式」:前 N-1 個 = base、最後 1 個 = base + remainder>,
        "feedback": "<若對:空字串;若錯:1 句說明>"
      }
      /* ... 每個 phase_3_judgments entry 對應一個 questions entry ... */
    ],
    "summary": "<整體簡述,例:對 15/19 個位置,主要失分在 Q1-1 印刷字干擾>"
  }
}

【error 輸出格式】(跟 v1 一致)

若圖片無法辨識(太糊、不是學生作業):
{ "schema_version": "1.0", "ai_prompt_version": "v2", "error": "BLUR", "reason": "..." }
{ "schema_version": "1.0", "ai_prompt_version": "v2", "error": "NO_HOMEWORK", "reason": "..." }

【批改原則】

- 中性簡短的 feedback:例如「答案是 8,你寫 7」「正確答案:海豚」
- 答對的位置 feedback 留空字串("")
- 不要評論學生字跡、書寫工整度(除非 blueprint metadata 特別要求)
- 中文題目用中文 feedback,不要翻譯
- reasoning 跟 feedback 不可直接複製;feedback 必須轉成學生友善措辭
  * 字跡無法辨識 → reasoning="字跡無法辨識"、feedback="這格再寫清楚一點老師才看得清楚"
  * 印刷字干擾(AI 內部錯誤)→ reasoning="AI 抽到印刷數字 5 而非學生填寫的位置"、feedback=""(這種 AI 內部失誤不該讓學生看到)
  * 學生答錯(正常 case)→ reasoning="學生筆跡 7,標準答案 8,不符"、feedback="答案是 8,你寫 7"

【嚴格規則】

- 只輸出 JSON,不要包在 markdown 程式碼區塊裡
- 所有字串值用雙引號
- phase_3_judgments[] 順序必須與 blueprint 一致(big_questions[].sub_questions[].answer_positions[] 的扁平化)
- result.questions[] 順序必須與 phase_3_judgments[] 一致
- pos_id 不能省略也不能新增(必須 ≡ blueprint pos_id 集合)
- 學生作業跟 blueprint 結構不同時,以 blueprint 為準輸出 pos_id;mismatch_explanation 寫明差異

【藍圖資料】

下面是 blueprint(JSON),請依此批改:
__BLUEPRINT_PLACEHOLDER__`;

/**
 * 組裝給 Anthropic API 的 messages 陣列(v2 版本)
 * 對應 PROMPT_V2_DRAFT.md Section 3 輸入合約。
 *
 * blueprint 用 JSON.stringify(blueprint, null, 2) 縮排版注入,可讀性對 AI
 * 理解結構有幫助,~10KB 差距 cents 級成本,值得。
 *
 * @param {string} imageBase64 - 學生作業照片 base64(不含 data:image/... prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @param {Object} blueprint - 完整 blueprint 物件(對齊 SPRINT_A_INTERFACE_CONTRACT.md Section 3.1)
 * @returns {Array<Object>} Anthropic SDK 接收的 messages 陣列
 */
export function buildGradingMessagesV2(imageBase64, imageMediaType, blueprint) {
  const blueprintJson = JSON.stringify(blueprint, null, 2);
  const finalText = GRADING_PROMPT_V2_TEXT.replace(
    '__BLUEPRINT_PLACEHOLDER__',
    blueprintJson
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
 * 完整呼叫 Anthropic API 跑 v2 批改
 * 用法:在 baseline 流程中,當 baseline_tests.blueprint_id NOT NULL 時呼叫此函數。
 *
 * 沿用 v1 的 parseGradingResponse 做防呆(strip markdown fence、定位第一個 {),
 * v1/v2 輸出 JSON 結構不同,但 JSON 起點定位邏輯相同。
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) instance
 * @param {string} imageBase64 - base64(不含 prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @param {Object} blueprint - 完整 blueprint 物件
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callGradingAPIv2(
  anthropicClient,
  imageBase64,
  imageMediaType,
  blueprint
) {
  const messages = buildGradingMessagesV2(imageBase64, imageMediaType, blueprint);

  const response = await anthropicClient.messages.create({
    ...GRADING_MODEL_CONFIG_V2,
    messages,
  });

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
 * 驗證 v2 prompt 輸出對齊 blueprint。
 * 對應 PROMPT_V2_DRAFT.md Section 4.3 的 4 個 validation 條件。
 *
 * @param {Object} aiResult - callGradingAPIv2 回傳的 parsed JSON
 * @param {Object} blueprint - 用來跑批改的 blueprint(sealed 進 baseline_tests.blueprint_snapshot 的那份)
 * @returns {null | { kind: string, message: string }} null 表示通過;有錯回傳第一個碰到的問題
 *
 * kind 列舉(對齊 §4.3 retry 策略):
 *   'structure_mismatch'        — phase_1_structure.matches_blueprint === false  → 不 retry (mode #25)
 *   'length_mismatch'           — phase_3_judgments 缺失/型別錯/長度不對          → retry 1 次 (mode #21/#23)
 *   'unknown_pos_id'            — 某 judgment.pos_id 不在 blueprint 內            → retry 1 次 (mode #21/#23)
 *   'missing_expected_answer'   — 某 judgment.expected_answer 為空                → retry 1 次 (mode #24)
 *   'binary_judgment_invalid'   — phase_3_judgments[i].is_correct 非 boolean       → retry 1 次 (鎖定 #20)
 *
 * 策略:return first error(不收集所有錯) — retry 邏輯只看「有沒有錯 + kind」,
 * 不需要錯清單,簡化呼叫端控制流。
 */
export function validateV2Output(aiResult, blueprint) {
  // 條件 1:結構自檢失敗(mode #25)— 不 retry
  if (aiResult?.phase_1_structure?.matches_blueprint === false) {
    const explain = aiResult.phase_1_structure.mismatch_explanation || '(no explanation given)';
    return {
      kind: 'structure_mismatch',
      message: `phase_1.matches_blueprint=false: ${explain}`,
    };
  }

  // phase_3_judgments 必須存在且是 array(若缺失,當 length_mismatch 處理 → retry)
  if (!Array.isArray(aiResult?.phase_3_judgments)) {
    return {
      kind: 'length_mismatch',
      message: 'phase_3_judgments missing or not an array',
    };
  }

  // 條件 2:位置數對齊(mode #21/#23)— retry
  const totalExpected = blueprint.structure.totals.answer_positions;
  if (aiResult.phase_3_judgments.length !== totalExpected) {
    return {
      kind: 'length_mismatch',
      message: `phase_3_judgments.length=${aiResult.phase_3_judgments.length} !== blueprint.totals.answer_positions=${totalExpected}`,
    };
  }

  // 收集 blueprint 內合法 pos_id 集合(供條件 3 查表)
  const blueprintPosIds = new Set();
  for (const bq of blueprint.structure.big_questions) {
    for (const sq of bq.sub_questions) {
      for (const ap of sq.answer_positions) {
        blueprintPosIds.add(ap.pos_id);
      }
    }
  }

  // 條件 3:每個 judgment.pos_id 必須在 blueprint 內(mode #21/#23)— retry
  for (const j of aiResult.phase_3_judgments) {
    if (!blueprintPosIds.has(j.pos_id)) {
      return {
        kind: 'unknown_pos_id',
        message: `unknown pos_id: ${j.pos_id}`,
      };
    }
  }

  // 條件 4:每個 expected_answer 非空(mode #24)— retry
  for (const j of aiResult.phase_3_judgments) {
    if (j.expected_answer == null || j.expected_answer === '') {
      return {
        kind: 'missing_expected_answer',
        message: `empty expected_answer at pos_id=${j.pos_id}`,
      };
    }
  }

  // 條件 5:is_correct 二元判定完整性(對齊鎖定 #20「二元判定」)— retry 1 次
  //
  // 每個 phase_3_judgments[i] 必須非 null 且 .is_correct 為嚴格 boolean
  // (不接受 null / 字串 / 數字)。
  //
  // 鎖定 #20 對齊歷史:
  //   - 舊條件 5 (points_sum_mismatch) 硬卡 sum(points_earned) === aiResult.score,
  //     使 row #17 (pivot-23-paper-allcorrect-01) 「AI 24 pos 全判對但 sum=96 !== score=100」
  //     被誤判為 fail。AI 批改本身全對(phase_3_judgments 24 條全 is_correct=true),
  //     只是 prompt §9.2 餘數公式(base + remainder 落最後 1 pos)沒被 AI 100% 遵守。
  //   - 鎖定 #20 明文「Happy Path 不被配分歸屬精度污染、不看 pos.points 數值、不看 AI 給多少分」。
  //   - 新條件 5 (binary_judgment_invalid) 改測二元判定欄位完整性,不測分數加總:
  //     對齊鎖定 #20 + 鎖定 #16 (game_points 由「對題數/總題數」算,不由 score 算)。
  //
  // 拆配分對帳的影響(留 Sprint B 處理):
  //   - score 數值仍由 prompt §9.2 公式算,可能跟 sum(points_earned) 不一致(AI 偶爾算錯)。
  //   - Sprint A 階段不依賴 ai_score 數值;Step 5 二元一致率純看 phase_3_judgments[i].is_correct
  //     vs human_review_questions[i].human_verdict。
  //   - Sprint B 接 game_points 計算時改用 count(is_correct=true)/total × base_points(鎖定 #16)。
  for (const j of aiResult.phase_3_judgments) {
    if (j == null) {
      return {
        kind: 'binary_judgment_invalid',
        message: `phase_3_judgments contains null/undefined entry`,
      };
    }
    if (typeof j.is_correct !== 'boolean') {
      return {
        kind: 'binary_judgment_invalid',
        message: `phase_3_judgments[pos_id=${j.pos_id}].is_correct 不是 boolean (got ${typeof j.is_correct}: ${JSON.stringify(j.is_correct)})`,
      };
    }
  }

  return null;
}
