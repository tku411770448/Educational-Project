# SPEC:模型轉接層架構(Model-Agnostic Adapter Architecture)

> 文件性質:架構規格(設計題),交付對象為 Claude Code。
> 撰寫日期:2026-06-11
> 撰寫者:web Claude(設計討論),由 Jason 確認後交辦。
> 狀態:草案 — 待 Claude Code 跑完 Boot Sequence、對照 PROJECT_HISTORY.md §8/§11 無衝突後,才可排入 Sprint。

---

## 0. 開工前強制事項(Claude Code 必讀)

1. 先執行 sprint-handoff-protocol 的 Boot Sequence:完整讀 `PROJECT_HISTORY.md` 與當前 Sprint 藍圖,跑 `git log --oneline -25`、`git tag --list`、`git status`,回報後等 Jason 確認。
2. 本 spec 是「結構調整」,影響批改主流程,**不屬於順手改**。若當前 Sprint 藍圖沒有涵蓋本項,必須先問 Jason 是否開新 Sprint 或併入現有 Sprint,不可擅自動工。
3. 本 spec 建立在三條已鎖定決策之上,實作時不可偏離:
   - 模型呼叫包成可抽換轉接層 + 固定 JSON 輸出契約。
   - hybrid 路線:以信心分數路由(地端/便宜雲端/昂貴雲端/人工優先)。
   - 換模型以既有 smoke test 套件(239 條)作為驗收關卡。

---

## 1. 目標與非目標

### 1.1 目標
- 把「呼叫哪家 AI 模型」從業務邏輯中完全抽離,未來換模型 = 新增一個 adapter 檔 + 一份 prompt 檔 + 改一行設定,下游(Supabase 寫入、老師覆核介面、遊戲化)零改動。
- 把單次「看照片→給分」呼叫,拆成兩個獨立階段:**Stage T(轉錄)** 與 **Stage G(批改)**,各自可獨立換模型。
- 建立「候選模型評比器」(eval harness),能一鍵把 baseline 樣本 + smoke test 跑在候選模型上並產出對照報告。

### 1.2 非目標(本期明確不做)
- **不**實際接入 Gemini / Qwen / 地端模型。本期只建插座,插的仍然只有 Claude 一顆。第二家模型的接入是未來獨立 Sprint,且必須先有 baseline 數據證明收益。
- **不**做在地化部署(已鎖定:現階段不做)。
- **不**改動結果 schema 的頂層結構(§8 鎖定:頂層扁平欄位 + 巢狀 result 物件)。
- **不**碰 §11 禁區:TeacherPage 各面板、StudentContext.jsx、games.config.js、前端 TTS、點數規則 100 分制。

---

## 2. 整體架構

```
照片 → [Stage T: 轉錄 adapter] → transcription JSON(含逐題信心)
       → [Confidence Router(設定驅動)]
           ├─ 低信心題 → 標記 needs_review,排入覆核佇列最前
           └─ 全部題目 → [Stage G: 批改 adapter] → grading JSON(建議分+不確定標記)
       → schema 驗證(zod)→ 通過才寫入 DB → 老師覆核介面三模式消費
```

原則:
- 兩階段之間只透過 JSON 契約溝通。Stage G 永遠吃結構化文字,不直接看照片(未來若需要「批改時回看原圖」再另開設計題,本期不做)。
- 任何模型輸出未通過 schema 驗證 → 重試一次 → 仍失敗則整題標 `needs_review`,不得寫入半套資料。

---

## 3. Adapter 介面定義(TypeScript 介意示意,實作以專案現有語言風格為準)

```ts
// adapters/types.ts

export interface TranscriptionProvider {
  id: string;                      // 例如 "claude-fable-5"
  transcribe(input: {
    imageBase64: string;
    mediaType: string;
    hints?: { subject?: string; source?: string };
  }): Promise<TranscriptionResult>;
}

export interface GradingProvider {
  id: string;
  grade(input: {
    transcription: TranscriptionResult;
    answerKey?: AnswerKey;          // 既有老師標準答案子系統的結構化 JSON
  }): Promise<GradingResult>;
}
```

規則:
- 每個 provider 一個檔案:`adapters/claude.transcription.js`、`adapters/claude.grading.js`。
- **prompt 屬於 adapter 的一部分**,按 provider 分檔存放(`prompts/claude/transcription.v1.md` 等),不共用。不同模型要吐出同一份 schema 需要不同提示寫法。
- adapter 內部負責:組 prompt、呼叫 API、剝除 markdown 圍欄、初步 JSON parse。**不負責**業務判斷(配分、路由)。
- `autoAssignPoints` 維持 server 端(§8 鎖定),位於 adapter 之外的業務層。

---

## 4. JSON 契約草稿

> 注意:以下是草稿,欄位命名應對齊專案既有慣例(question_summary、required_components 等 Prompt v2 詞彙)。Claude Code 落地時若需調整命名,需在 PR 說明中列出差異。

### 4.1 Stage T 輸出:TranscriptionResult

```json
{
  "schema_version": "t1",
  "provider_id": "claude-fable-5",
  "prompt_version": "transcription.v1",
  "page_meta": { "subject_detected": "math", "source": "school" },
  "items": [
    {
      "item_no": "3",
      "question_text": "辨識出的題目文字",
      "student_answer_raw": "辨識出的學生作答(保留原樣,含錯字)",
      "confidence": 0.92,
      "uncertain_chars": [ { "char": "?", "position": 4, "candidates": ["未", "末"] } ],
      "is_blank": false
    }
  ]
}
```

- `confidence` 為 0–1 浮點數,語意 = 「轉錄正確的把握」,不是「答案對的把握」。
- `uncertain_chars` 對應已定案策略:轉錄做不確定偵測,而非追求 100% 準確。

### 4.2 Stage G 輸出:GradingResult

```json
{
  "schema_version": "g1",
  "provider_id": "claude-fable-5",
  "prompt_version": "grading.v1",
  "items": [
    {
      "item_no": "3",
      "suggested_score": 1,
      "max_score": 1,
      "verdict": "correct",
      "grading_confidence": 0.97,
      "needs_review": false,
      "review_reason": null,
      "answer_cluster_key": "42"
    }
  ]
}
```

- `answer_cluster_key`:同題相同作答的正規化字串,供老師覆核介面「答案分群+整群給分」模式使用。
- `needs_review = true` 的觸發:`grading_confidence < 門檻`、轉錄信心低於門檻、schema 驗證重試後失敗、G8 validator 關鍵字檢查未過。
- 寫入 DB 時:`provider_id` 與 `prompt_version` 記錄在**巢狀 result 物件內部**新增欄位,不動頂層扁平結構。

### 4.3 schema 驗證
- 後端以 zod(或專案既有驗證工具)為每份契約建立 schema 檔,集中放在 `contracts/`。
- 驗證失敗的原始輸出要完整 log(raw_output 留存),供日後 debug 模型怪癖。

---

## 5. 設定驅動的模型選擇與信心路由

新增設定檔(環境變數或 `config/models.config.js`,不寫死在邏輯中):

```js
export default {
  transcription: { provider: "claude", model: "claude-fable-5" },
  grading:       { provider: "claude", model: "claude-fable-5" },
  routing: {
    transcription_confidence_floor: 0.80,  // 低於此 → 該題 needs_review
    grading_confidence_floor: 0.85,        // 低於此 → 該題 needs_review
  }
};
```

- 門檻初始值以 Sprint 0 baseline 數據校正後再定,上述數字僅佔位。
- 未來 hybrid 路由(地端前處理 → 雲端低信心二判)時,只擴充此設定結構,不改呼叫端。

---

## 6. 候選模型評比器(eval harness)

新增腳本 `scripts/eval-provider.js`:

1. 輸入:候選 provider id、要跑的樣本集(baseline 全集或子集)。
2. 流程:對每份樣本跑 Stage T + Stage G → schema 驗證 → 與 ground truth 比對。
3. 輸出報告(markdown 或 JSON):逐題準確率、轉錄字元錯誤率、needs_review 比例、平均延遲、**總成本**,並與現役 provider 的最近一次報告並列對照。
4. **成本閘門(強制)**:執行前先 `樣本數 × 每張單價` 估算(Claude 約 NT$0.19/張;其他家以該家牌價計)。估算 > NT$50 → 印出金額、停下等 Jason 輸入確認才繼續。腳本必須內建此閘門,不靠人記得。
5. 驗收關卡:任何換模型的 PR,必須附上 (a) 239 條 smoke test 全綠 (b) eval harness 對照報告,兩者缺一不可合併。

可選(建議但不強制本期做):shadow mode — 真實流量同時送候選模型,結果只記錄不影響輸出。若做,須先過成本閘門邏輯。

---

## 7. 遷移策略(把現有單次呼叫拆成兩階段)

- 現有 v0.3 批改 pass 的 prompt 與邏輯**不刪除**,先以「兩階段管線」平行存在,用 feature flag 切換(`PIPELINE_MODE=legacy|two_stage`)。
- 兩階段管線必須先在 baseline 樣本上達到不低於 legacy 的準確率,且 239 條 smoke test 全綠,才可切為預設。
- 已知缺口(條件排序串接 conditional sorting cascade)在兩階段管線中是否改善或惡化,需在 eval 報告中單獨列出。
- DB 若需新欄位/新表,一律走新編號 migration 檔,不改既有 migration。

---

## 8. 驗收條件清單

- [ ] adapters/ 與 contracts/ 目錄結構建立,Claude provider 完整實作兩階段。
- [ ] zod schema 驗證在邊界強制執行,驗證失敗走重試→needs_review 流程。
- [ ] result 內含 provider_id + prompt_version,DB 可回溯每筆結果由哪版產生。
- [ ] config 驅動模型選擇與信心門檻,改設定不改程式即可切換。
- [ ] eval-provider 腳本可跑、含成本閘門、產出對照報告。
- [ ] feature flag 可在 legacy / two_stage 間切換,預設仍為 legacy。
- [ ] 239 條 smoke test 全綠;新增針對「schema 驗證失敗→needs_review」的測試。
- [ ] PROJECT_HISTORY.md §8 新增本架構的鎖定決策、§9 記錄產出、§10 更新待辦。

---

## 9. 給 Jason 的白話摘要

這份文件要 Claude Code 做的事,一句話:**把「叫哪家 AI」變成設定檔裡的一行字,並且把「認字」和「打分」拆成兩關**。做完之後,你未來想試 Gemini 認字、Claude 打分,只要寫一個小接頭、跑一次評比報告、改一行設定;整個老師介面、資料庫、遊戲都不用動。本期不會真的接新模型,只是把插座裝好,而且現有系統照常運作(舊流程保留,可隨時切回)。
