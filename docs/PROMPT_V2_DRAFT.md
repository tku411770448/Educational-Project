# PROMPT_V2_DRAFT:Sprint A 批改 prompt v2 草稿

> 建立日期:2026-05-22
> 狀態:🟢 Day 1 deliverable #4(草稿,**未進 grading-prompt.js**)
> 前置文件:`SPRINT_A_INTERFACE_CONTRACT.md` §5(I/O 介面)、`SPRINT_A_KICKOFF.md` §5.3(草稿先進 Project 看過再進 code)
> 性質:對 grading-prompt.js v1 的接替版本,僅結構驅動防禦,tag-conditional 分支留 Sprint B

---

## 0. 目的

接替 v1 prompt 對應修以下 5 個 failure mode:

| Mode | 修法 | 對應 v2 Phase |
|---|---|---|
| #21 `incomplete_answer_extraction` | 強制對藍圖每個 `pos_id` 都要回報 | Phase 2 + Phase 3 |
| #22 `intra_question_structure_loss` | 強制階層輸出 + UI 相容層 flatten | Phase 1 結構 + result.questions flatten |
| #23 `silent_skip` | 強制對藍圖每個 `pos_id` 都要回報(同 #21,但著重「不能漏拆」) | Phase 1 self-check + Phase 3 完整性 |
| #24 `judgment_without_reference` | 強制輸出「學生答案 vs 標準答案」兩欄,標準答案從 blueprint 複述 | Phase 3 `expected_answer` 欄位 |
| #25 `extraction_count_drift` | 強制 Phase 1 結構 self-report 對齊 blueprint.totals | Phase 1 `matches_blueprint` 欄位 |

**v2 範圍外**(Sprint B 處理):
- 題目層級 tag-conditional 防禦分支(B1 對應表 D6-D7 才寫)
- Hard schema 強制(Anthropic `tool_use` schema);Sprint A 走 soft prompt
- Phase 0「複述標準答案」加固;Sprint A 看 Phase 1+3 是否已足以修 #24

---

## 1. 與 v1 的對照

| 元件 | v1 | v2 |
|---|---|---|
| 輸入(替代 candidate_answer_keys) | `candidate_answer_keys[]`(flat questions) | `blueprint`(三層階層 + pos_id) |
| 結構自檢階段 | 無 | Phase 1:強制 detect + match blueprint.totals |
| 觀察階段 | 隱含在「步驟 1-4」 | Phase 2:明示「逐 pos_id 在圖上找」,強制區分學生筆跡 vs 印刷字 |
| 對照判定階段 | 隱含在「步驟 4A/4B」,沒強制輸出「學生答案 vs 標準答案」兩欄 | Phase 3:強制輸出 `student_answer_observed` + `expected_answer` 兩欄 |
| 輸出結構 | flat `result.questions[]` | 階層 `phase_3_judgments[]` + flatten `result.questions[]` 相容層 |
| 模式 dispatch | `grading_mode` 三值 | 透過 `blueprint_id` 存在自動 dispatch(本檔不變動 dispatch,但描述 v2 prompt 的 I/O) |
| 輸出 JSON 嚴格規則 | 已建立(直接以 { 開頭) | **沿用 v1 規則,不變** |
| Model 設定 | sonnet-4-6 / temp=0 / max_tokens=8192 | **沿用 v1 設定** |

---

## 2. 完整 prompt 文字(草稿)

> 以下文字會在 A-3 / A-2 整合時複製進 `server/lib/grading-prompt-v2.js` 的 `GRADING_PROMPT_V2_TEXT`。
> 行尾的 `__BLUEPRINT_PLACEHOLDER__` 由 `buildGradingMessagesV2()` 替換成 `JSON.stringify(blueprint)`。

```text
【絕對不可違反的輸出規則】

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

  "score": <Math.round(對的 pos 數 / 總 pos 數 * 100)>,
  "total_points": 100,

  "result": {
    "mode": "blueprint_anchored",
    "questions": [
      {
        "number": "Q1-1-a",                /* pos_id 當 number 用 */
        "student_answer": "<同 phase_3_judgments[i].student_answer_observed>",
        "correct_answer": "<同 phase_3_judgments[i].expected_answer>",
        "is_correct": <同 phase_3_judgments[i].is_correct>,
        "points_earned": <若對:100/總 pos 數,四捨五入;若錯:0>,
        "points_possible": <100/總 pos 數,四捨五入>,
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

【嚴格規則】

- 只輸出 JSON,不要包在 markdown 程式碼區塊裡
- 所有字串值用雙引號
- phase_3_judgments[] 順序必須與 blueprint 一致(big_questions[].sub_questions[].answer_positions[] 的扁平化)
- result.questions[] 順序必須與 phase_3_judgments[] 一致
- pos_id 不能省略也不能新增(必須 ≡ blueprint pos_id 集合)
- 學生作業跟 blueprint 結構不同時,以 blueprint 為準輸出 pos_id;mismatch_explanation 寫明差異

【藍圖資料】

下面是 blueprint(JSON),請依此批改:
__BLUEPRINT_PLACEHOLDER__
```

---

## 3. 輸入合約(對齊 INTERFACE_CONTRACT §5.1)

**新函數**(A-2 改造時加進 grading-prompt-v2.js):

```js
export function buildGradingMessagesV2(imageBase64, imageMediaType, blueprint) {
  const blueprintJson = JSON.stringify(blueprint, null, 2);
  const finalText = GRADING_PROMPT_V2_TEXT.replace(
    '__BLUEPRINT_PLACEHOLDER__',
    blueprintJson
  );
  return [{
    role: 'user',
    content: [
      { type: 'image', source: { type: 'base64', media_type: imageMediaType, data: imageBase64 } },
      { type: 'text', text: finalText },
    ],
  }];
}
```

**Model 設定沿用 v1**(GRADING_MODEL_CONFIG):
- model: `claude-sonnet-4-6`
- max_tokens: 8192
- temperature: 0
- 不傳 thinking / system / top_p / top_k / stop_sequences / tools

---

## 4. 輸出合約(對齊 INTERFACE_CONTRACT §5.2)

### 4.1 主結構(三個 Phase 都要存在)

```jsonc
{
  "schema_version": "1.0",            // 沿用 v1
  "ai_prompt_version": "v2",          // 必填,讓系統知道走 v2 解析路徑
  "blueprint_id": "<from blueprint>",
  "is_uncalibrated": false,
  "phase_1_structure": { /* 見 §2 */ },
  "phase_3_judgments": [ /* 見 §2 */ ],
  /* UI 相容層 */
  "score": <int>,
  "total_points": 100,
  "result": { "mode": "blueprint_anchored", "questions": [], "summary": "..." }
}
```

### 4.2 為什麼沒有 phase_2_observation 獨立欄位

Phase 2(逐位置觀察)的結果**直接落地在 phase_3_judgments[].student_answer_observed**,不需要獨立欄位儲存。原因:
- 減少 prompt 輸出 token 用量
- Phase 2 結果只服務 Phase 3,獨立儲存無下游消費者
- 若 Sprint A 跑出來發現需要除錯,可以從 reasoning 欄位看 AI 對 Phase 2 的描述

### 4.3 系統 retry 條件

A-2 改造時實作的 validation 邏輯:

| 條件 | 動作 |
|---|---|
| `phase_1_structure.matches_blueprint == false` | **不**自動 retry,但仍 UPDATE ai_result(保留 AI 回應給 Day 3 troubleshooting + 未來 BaselineDetailPage 顯示 mismatch_explanation);ai_result 寫入後 throw 進 inner catch,status='failed' + error_message 帶 mismatch 原因 |
| `phase_3_judgments.length !== blueprint.totals.answer_positions` | retry 1 次;再失敗則記 error,標 sample 為 failed |
| `phase_3_judgments[i].pos_id` 不存在於 blueprint | retry 1 次;再失敗則記 error |
| 任一 `phase_3_judgments[i].expected_answer` 為空 | retry 1 次(`expected_answer` 強制 = 修 #24 鉤子) |
| JSON parse 失敗 | 沿用 v1 防呆(`parseGradingResponse` 剝 markdown wrapper) |

**統一規則**:所有 validation 失敗(structure_mismatch 第一次就 throw、其他三個 retry 後仍錯)在 throw 之前**必先 UPDATE ai_result**,確保 AI 回應不丟。**失敗 case 同時對稱保留 cost**(只寫 `total_input_tokens` / `total_output_tokens` / `total_cost_usd`,不動 status,留 inner catch 翻 'failed')。Status 因 inner catch 翻為 'failed',但 **ai_result + cost 留 DB**。Sprint B UI 升級時可基於 `status='failed' AND ai_result IS NOT NULL` 設計「失敗但可複核」流程。

retry 最多 1 次的理由:Sprint A 預算考量(每次 ~$0.05);Sprint B 可調策略。

---

## 5. UI 相容層 flatten 邏輯

既有 `BaselineDetailPage.extractAiQuestions()`(`src/pages/BaselineDetailPage.jsx` line 46-60)從 `ai_result.result.questions` 讀 `q_no / student_answer / ai_judgment(is_correct/points_earned)`。

v2 把 `phase_3_judgments[]` flatten 成 `result.questions[]`,**對 UI 透明**:
- `q.number` ← `pos_id`(字串,例 `"Q1-1-a"`)
  - `extractAiQuestions` 的 fallback `Number(q.number)` 在字串時會回 NaN → 走 fallback `i + 1`(以陣列順序當 q_no)→ **UI 顯示順序正確,只是 q_no 變成 1, 2, 3, ...**
- `q.is_correct` / `q.points_earned` 都正常填 → `ai_judgment` 正確顯示

**已知小視覺差異**:UI 上 q_no 會是 1-19 序號,而非 `Q1-1-a` 階層字串。Sprint B 升級 UI 時可改顯 `pos_id`。Sprint A 不修(§1.3 禁區精神)。

**Sprint B UI 升級時的接點**:`BaselineDetailPage` 若改成讀 `phase_3_judgments[]`(而非 flatten),可以顯示大題/小題階層,但這屬 Sprint B 工作。

---

## 6. 與 v1 並存策略(對齊 INTERFACE_CONTRACT §5.3)

Dispatch 由 `baseline_tests.blueprint_id` 決定(`NOT NULL → v2`,`NULL → v1`)。

A-2 改造(Day 1 不做,Day 2 才做)的虛擬碼:

```js
async function runBaselineGrading(testId) {
  const test = await loadBaselineTest(testId);

  if (test.blueprint_id) {
    // v2 path
    const blueprint = await loadBlueprint(test.blueprint_id);
    await saveBlueprintSnapshot(testId, blueprint);  // 凍結
    const result = await callGradingAPIv2(anthropic, rawBase64, 'image/jpeg', blueprint);
    await saveAiResult(testId, result, { ai_prompt_version: 'v2', grading_mode: 'blueprint_anchored' });
    await validateV2Output(testId, result, blueprint);  // 對應 §4.3 retry
  } else {
    // v1 path(既有邏輯,不變)
    const candidates = test.answer_key_snapshot ? [test.answer_key_snapshot] : [];
    const result = await callGradingAPI(anthropic, rawBase64, 'image/jpeg', candidates);
    await saveAiResult(testId, result, { ai_prompt_version: 'v1' /* grading_mode 不變 */ });
  }
}
```

---

## 7. Sprint B TODO 標記(prompt 內留鉤子 + backend 技術債)

以下是 prompt v2 內**故意不啟用**、Sprint B 才加固的點,以及 Sprint A 紅線人為製造的 backend refactor 債:

| 點 | 為什麼 Sprint A 不做 | Sprint B 加固方向 |
|---|---|---|
| **`calcCostUsd(inTok, outTok)` helper(優先)** | Sprint A 必須維持 v1 字元零變動 + 段 3b 不動段 2,兩條紅線人為製造三重複(v1 inline / 段 2 v2-happy inline / 段 3b v2-fail inline) | 抽 helper 後三處共用 DRY;**Sprint B 開工第一週還這個債**,免得繼續累積 |
| Tag-conditional 防禦分支(per question type 特化規則) | B1 對應表 D6-D7 才寫,Sprint A 階段沒輸入 | prompt v3 依 blueprint.structure 內 `type` 動態組合特化指令段 |
| Phase 0「複述標準答案」 | 先看 Phase 1+3 能不能修掉 #24 再決定 | 加 Phase 0 強制 AI 在 Phase 2 前先 echo expected 列表 |
| Hard schema 強制(Anthropic tool_use) | Soft prompt 在 Sprint A 跑 80% 對齊夠 sanity check | 改用 tool_use 強制 phase_3_judgments[] schema |
| 大題 / 小題的階層化判斷(pedagogical sequence) | UI 不升級 Sprint A 無下游消費者 | 輸出加 `phase_3_sub_question_summary[]`(小題層級的整體判定) |
| 信心分數(per pos confidence) | Sprint A 不需要 | 每個 judgment 加 `confidence: high/mid/low`;low 觸發複核警示 |
| Acceptable set 的同義詞處理 | Sprint A 預設只比對字面 | 加同義詞表 / fuzzy match |

---

## 8. 開放問題(等 Path A 跑完第 1 份藍圖後決定)

1. **`phase_3_judgments[].reasoning` 是否應該強制長度上限?**
   - 太長會吃輸出 token,可能讓階層輸出被截
   - Sprint A 暫不限制,觀察實際長度後 Sprint B 再加 hint

2. **`mismatch_explanation` 該是 freeform 還是結構化?**
   - Sprint A freeform(prompt 指示 AI 寫清楚)
   - Sprint B 若發現 mismatch 模式有限,可以改成 enum + 自由說明

3. **學生作答涵蓋多頁時(目前 baseline 都是單頁,但 production 一定遇到)**
   - Sprint A 不處理(blueprint 假設單頁)
   - Sprint B 加 `blueprint.pages[]` 階層

4. **`expected.mode = "tolerant"` 是否該在 Sprint A 啟用?**
   - 目前 schema 留位但 prompt 不處理
   - 若 pivot-02 跑出來發現需要(例如學生寫 1.50 vs expected 1.5)再回頭加

---

## 9. [Day 2-3 TODO] A-3 整合前要修的兩個點

> 此節為 2026-05-22 使用者 spot-check 後標的 A-3 整合前必修點。**Day 1 commit 不擋**,但 A-3 把本 draft 整合進 `server/lib/grading-prompt-v2.js` 之前必須完成。

### 9.1 reasoning vs feedback 職責分工

**問題**:目前 `phase_3_judgments[].reasoning` 與 `result.questions[].feedback` 兩個欄位的職責沒在 prompt 內明寫,AI 可能直接複製內容造成「給學生看到技術術語」的災難。

**職責分工**:

| 欄位 | 受眾 | 措辭風格 | 範例 |
|---|---|---|---|
| `phase_3_judgments[].reasoning` | 人類複核者 / 開發者 | 技術術語 OK | 「字跡無法辨識」「AI 抽到印刷數字 5 而非學生填寫的位置」 |
| `result.questions[].feedback` | 學生 | 中性簡短、不傷人 | 「這格再寫清楚一點老師才看得清楚」/「答案是 8,你寫 7」 |

**A-3 整合時要做**:

- 在 §2 prompt 文字「批改原則」段補一條:**reasoning 跟 feedback 不可直接複製;feedback 必須轉成學生友善措辭**
- 加 prompt 內範例:
  * 字跡無法辨識 → reasoning=`"字跡無法辨識"`、feedback=`"這格再寫清楚一點老師才看得清楚"`
  * 印刷字干擾(AI 內部錯誤)→ reasoning=`"AI 抽到印刷數字 5 而非學生填寫的位置"`、feedback=`""`(這種 AI 內部失誤不該讓學生看到)
  * 學生答錯(正常 case)→ reasoning=`"學生筆跡 7,標準答案 8,不符"`、feedback=`"答案是 8,你寫 7"`

### 9.2 points_earned 四捨五入導致全對 < 100 分

**問題**:§2 目前寫 `points_possible = 100/總 pos 數,四捨五入`。但總 pos 數 = 19 時,`100/19 = 5.26` 四捨五入 = 5,`19 × 5 = 95`。學生全對 → score = 95,UI 顯示「全對但 95 分」尷尬。

**不違反鎖定決策 #16**:鎖定決策 #16 是 production 真實點數的「對題數 / 總題數 × base_points」公式;§2 的 `points_earned` 是 `result.questions` UI 顯示用,不是點數系統。所以不衝突,但仍應修。

**選擇:採 (a) 最後一題吃餘數**(對齊鎖定決策 #3 配分邏輯,跟既有 `autoAssignPoints` 系統一致 — `server/index.js` line 628-637)。

具體公式:

```
N = blueprint.structure.totals.answer_positions
base = Math.floor(100 / N)
remainder = 100 - base × N

對前 N-1 個 pos:points_possible = base
對最後 1 個 pos:points_possible = base + remainder

points_earned:
  - is_correct=true  → = points_possible
  - is_correct=false → = 0

score = sum(points_earned)  // 全對 = 100
```

**範例(N=19)**:`base=5`、`remainder=5` → 前 18 個位置每個 5 分、最後 1 個位置 10 分、全對 = 90 + 10 = 100。

**A-3 整合時要做**:

- §2 prompt 把「`points_possible = 100/總 pos 數,四捨五入`」改成上面公式描述
- 補一個 prompt 內範例(以 N=19 為例)讓 AI 看懂
- 對應 server 端的 validate(`validateV2Output` 中加 `sum(points_earned) === score` 檢查)

---

*End of PROMPT_V2_DRAFT.md*
