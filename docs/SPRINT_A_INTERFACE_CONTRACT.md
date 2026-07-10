# Sprint A Interface Contract:藍圖 ↔ prompt v2 I/O 介面

> 建立日期:2026-05-22
> 狀態:🟢 Day 1 deliverable #1(Sprint A 起跑文件)
> 前置文件:`SPRINT_A_KICKOFF.md` §1.1(A-1 / A-3)、`SPRINT_0_FINAL_PIVOT.md` §16-§17
> 後續對齊:`blueprints` schema(D1.B-sql)、`blueprint_pivot02.json`(D1.A4)、`PROMPT_V2_DRAFT.md`(D1.B-prompt)全部以本文件為對齊面

---

## 0. 目的與範圍

本文件是 Sprint A 內**所有藍圖相關 deliverable 的對齊面**,任何不對齊的實作須在 Sprint A 結束前修正,否則進 Sprint B 必然會有 schema 重洗的 churn。

**範圍內**:
- Blueprint JSON schema(§3)
- `blueprints` 表 DDL(§4)
- prompt v2 從 blueprint 讀什麼 / 回什麼(§5)
- 不啟用 risk_tags 的決策記錄(§6)
- 過擬合 sanity check 框架(§7)

**範圍外(留 Sprint B)**:
- UI(藍圖 viewer / editor)
- 多藍圖管理 / 切換
- 題目層級 risk_tags 入 schema
- 與 production `answer_keys` 工作流整合
- AI 從未見過試卷的自動藍圖生成

---

## 1. 現況對齊筆記(從 codebase 讀出來的事實)

寫此文件前已讀:`server/lib/grading-prompt.js`、`server/index.js`(`/api/baseline/*` 系列)、`migrations/002_answer_keys_rebuild.sql`、`migrations/004_baseline_testing.sql`、`migrations/007_human_review.sql`、`src/pages/BaselineDetailPage.jsx`。

### 1.1 `answer_keys` 表已是 production 標準答案儲存

```
answer_keys
  id, date, subject, source, format, parsed_json, raw_image_url, parse_status
  parsed_json.questions[] = { number, correct_answer, points, ... }
  format ∈ { 'with_questions', 'answers_only' }
```

**意義**:production 已經有「儲存標準答案」的設施 — 它就是 `answer_keys.parsed_json`。但 `parsed_json` **只有 flat `questions[]`,沒有大題/小題/位置三層階層,沒有 `kind` 標註**。

### 1.2 `baseline_tests` 已有 answer_key 連結機制

```
baseline_tests
  linked_answer_key_id  uuid FK NULL  -- 軟連結
  answer_key_snapshot   jsonb         -- run 時凍結,確保比對公平
  grading_mode          text          -- 'with_questions' / 'answers_only' / 'no_answer_key'
  failure_mode_tags     text[]        -- 既有 column,sample 層級(§11 anti-pattern)
  human_review_questions jsonb        -- 逐題勾選結果(flat)
  ai_prompt_version     text          -- 'v1',已預留多版本並存
```

**意義**:Sprint A 的 `blueprint_id` 應該以**同類軟連結**接入,跟 `linked_answer_key_id` 並存而非取代。`answer_key_snapshot` 機制可借鏡(藍圖也該在 run 時 snapshot)。

### 1.3 grading-prompt.js v1 的 I/O 契約

**輸入**(`buildGradingMessages`):
- 圖片 base64
- `candidate_answer_keys[]`:`{ id, subject, format, parsed_json }`

**輸出**(`parseGradingResponse`):
```jsonc
{
  "schema_version": "1.0",
  "subject": "...",
  "answer_key_id": "...",
  "is_uncalibrated": false,
  "score": 85,
  "total_points": 100,
  "result": {
    "mode": "with_questions",
    "questions": [   // ⚠️ flat,無大題階層 — 這正是 #22 結構喪失的根源
      { "number": "1", "student_answer": "...", "correct_answer": "...",
        "is_correct": true, "points_earned": 20, "points_possible": 20, "feedback": "" }
    ],
    "summary": "..."
  }
}
```

**v1 的結構性缺陷**:
- 沒有「Phase 1 結構輸出」階段 → `extraction_count_drift` (#25)
- 沒有強制比對輸出 → `judgment_without_reference` (#24)
- questions 是 flat → `intra_question_structure_loss` (#22)

### 1.4 BaselineDetailPage 顯示模型是 flat

```jsx
extractAiQuestions(aiResult) → [{ q_no, student_answer, ai_judgment }]
```
從 `ai_result.result.questions` 或 `ai_result.questions` flatten 出來,逐題顯示「ai_correct / ai_wrong / uncertain」勾選。

**意義**:prompt v2 即使內部用階層,**最終輸出仍須能 flatten 成 `questions[]`** 讓既有 UI 不破。Sprint A 不改 UI(§1.3 禁區)。

### 1.5 `baseline_tests.failure_mode_tags` 是 §11 anti-pattern,但已上線

這個欄位在 sample 層級存 tag,違反鎖定決策 #14(該歸藍圖)。已上線,Sprint A 不動(§1.3 禁區「不要改 baseline_tests 既有欄位結構」)。Sprint B 才考慮 deprecate / migrate。

**對 Sprint A 的影響**:Sprint A 新增的藍圖 tag(§6 結論:**不加**)若加,要避免再次踩同一層級錯誤。

---

## 2. Sprint A 藍圖系統的設計邊界

### 2.1 Blueprint vs answer_keys 的關係

兩者 **不重疊但鄰接**:

| | answer_keys(既有) | blueprints(新增) |
|---|---|---|
| 主要用途 | production 批改的「標準答案」 | baseline 評估的「試卷結構 + 標準答案」 |
| 結構粒度 | flat questions[] | 三層階層(大題/小題/位置) |
| 包含 kind 標註? | 否 | 是(`number` / `checkbox` / `circle_choice` / ...) |
| 包含 expected? | 是(`correct_answer`) | 是(`expected`) |
| 由誰建立? | 老師 production 上傳 | Sprint A 階段由開發者透過 Path A 手動建 |
| Sprint A 是否動? | **唯讀,不動** | 新增 |

**Sprint A 階段兩者完全分離**:
- 走 baseline 評估流程的樣本,可同時連 blueprint(新)+ linked_answer_key(舊),也可只連其中之一
- prompt v2 收到 blueprint 時優先以 blueprint 為對照;collapse 到 v1 行為時讀 linked_answer_key

**Sprint B 才考慮整合**(§8):是否把藍圖結構回寫進 `answer_keys.parsed_json` 或反之,留待 production 流程實作時決定。

### 2.2 為什麼開新 `blueprints` 表(不擴 `answer_keys.parsed_json`)

| 選項 | 評估 |
|---|---|
| 擴 `answer_keys.parsed_json`(jsonb 內加 structure_template) | 違反 §1.3 禁區的「不要動 /api/upload」精神 — production 流走 answer_keys,擴 jsonb 雖技術上不破壞 schema,但語意上把 baseline 試驗品混進 production 資料 |
| 新建 `blueprints` 表 | 完全隔離,production 流不受影響;Sprint B 整合時再決定合併方向 |
| 完全不建表,直接寫 JSON 檔案 | Sprint A MVP 一份藍圖可行,但 Sprint B 多藍圖無路可走 |

**決策:新建 `blueprints` 表**(對齊使用者修正 4 的兩條約束:schema 對齊 INTERFACE_CONTRACT、Sprint B 必須重新設計)。

---

## 3. Blueprint JSON Schema(Sprint A 版本)

### 3.1 完整 schema(TypeScript-style)

```typescript
type Blueprint = {
  blueprint_id: string;              // e.g. "pivot-02-paper"
  schema_version: "sprint-a-v1";
  metadata: {
    label: string;                   // 人類友善標籤
    grade: number;                   // 年級 1-6
    subject: string;                 // "數學" / "國語" / ...
    source?: string;                 // 教科書版本(可選),例 "康軒一上第7單元"
    blank_paper_image_url?: string;  // Supabase storage URL(若有)
    answer_sheet_image_url?: string;
    notes?: string;
  };
  structure: {
    big_questions: BigQuestion[];
    totals: {                        // prompt v2 用來做 §5.2 的結構強制驗證
      big_questions: number;
      sub_questions: number;
      answer_positions: number;
    };
  };
};

type BigQuestion = {
  big_q_id: string;                  // "Q1" / "Q2" / ...
  label: string;                     // "第 1 大題"
  sub_questions: SubQuestion[];
};

type SubQuestion = {
  sub_q_id: string;                  // "Q1-1" / "Q2-2" / ...
  label: string;                     // "1-1"
  type: SubQuestionType;             // 見下方列表
  answer_positions: AnswerPosition[];
};

type SubQuestionType =
  | "fill_blank"                     // 純填空
  | "fill_with_printed_hint"         // 填空,題目印有數字提示(高 #4 風險)
  | "fill_then_check"                // 填空 + 打勾(多步驟教學)
  | "circle_choice"                  // 圈一個 / 圈多個
  | "open_short_answer"              // 自由答(目前 Sprint A 不重點處理)
  | "other";

type AnswerPosition = {
  pos_id: string;                    // "Q1-1-a" / "Q1-1-b" / ...
  kind: AnswerKind;
  expected: ExpectedAnswer;
  notes?: string;                    // 自由備註,給 prompt 可選 context
};

type AnswerKind =
  | "number"        // 純數字
  | "text"          // 文字
  | "checkbox"      // 打勾/不打勾
  | "circle_pick"   // 在多選項中圈一個
  | "drawing";      // 連線、繪圖

type ExpectedAnswer =
  | { mode: "exact";       value: string }                      // 唯一正解
  | { mode: "acceptable";  values: string[] }                   // 多個可接受答案(例:圈一個動物)
  | { mode: "checkbox";    expected: "checked" | "unchecked" }
  | { mode: "tolerant";    value: string; tolerance: string };  // 數字容差(目前 Sprint A 不使用)
```

### 3.2 欄位語意重點

- **`schema_version: "sprint-a-v1"`**:強制存在,Sprint B 升級時改 `sprint-b-v1`,prompt v2 / v3 透過此欄位 dispatch
- **`pos_id` 三層命名**:`Q<大題>-<小題>-<位置 letter>` — prompt v2 必須對應 ID 回報,不能自由發揮(這是修 #25 拆題穩定性的鉤子)
- **`structure.totals`**:三個總數,prompt v2 必須在 Phase 1 結構輸出時 self-check 三個總數對齊;不對齊則 reject 並 retry(修 #25)
- **`type` 是 sub_question 層級的題型 tag**:Sprint A 列舉一組基本型;Sprint B 啟用時可以對應到題型 → 高風險 mode 表(B1,D6-D7 寫)
- **Sprint B 擴題型方向**:**加 enum value + 升 `schema_version`**(嚴格擴展,不走 freeform string)。理由:B1 對應表需穩定 key、prompt v3 tag-conditional 分支需明確 string match、migration churn 在 Sprint B 大改階段是可接受成本
- **`other` 兜底語意**:遇到不屬於 5 個具體型的題,標 `other`,prompt 用 generic 對照流程處理,不啟用特化邏輯(Sprint A 也未實作特化邏輯)
- **沒有 `risk_tags`**:見 §6

### 3.3 範例:pivot-02 對應的骨架(待 Path A 填內容)

> 實際 `expected` 值會由 chat-based Path A 從你提供的兩份掃描自動抽取 + 人工複核後填入。下方先給結構骨架。

```jsonc
{
  "blueprint_id": "pivot-02-paper",
  "schema_version": "sprint-a-v1",
  "metadata": {
    "label": "對話 B pivot-02 對應試卷(同樣式 pivot-01 / pivot-02 共用)",
    "grade": 1,
    "subject": "數學",
    "source": "<待填,如:康軒一上第7單元>",
    "blank_paper_image_url": "<待填>",
    "answer_sheet_image_url": "<待填>",
    "notes": "pivot-01(全對)與 pivot-02(故意錯答)使用同一份 blueprint;§7 過擬合 sanity check 條件"
  },
  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "第 1 大題",
        "sub_questions": [
          { "sub_q_id": "Q1-1", "label": "1-1", "type": "fill_with_printed_hint",
            "answer_positions": [ /* 3 個位置,a/b/c */ ] },
          { "sub_q_id": "Q1-2", "label": "1-2", "type": "fill_with_printed_hint",
            "answer_positions": [ /* 2 個位置 */ ] },
          { "sub_q_id": "Q1-3", "label": "1-3", "type": "fill_with_printed_hint",
            "answer_positions": [ /* 3 個位置 */ ] }
        ]
      },
      {
        "big_q_id": "Q2",
        "label": "第 2 大題",
        "sub_questions": [
          { "sub_q_id": "Q2-1", "label": "2-1", "type": "fill_then_check",
            "answer_positions": [ /* number + checkbox */ ] },
          { "sub_q_id": "Q2-2", "label": "2-2", "type": "fill_then_check",
            "answer_positions": [ /* number + checkbox */ ] }
        ]
      },
      {
        "big_q_id": "Q3",
        "label": "第 3 大題",
        "sub_questions": [
          { "sub_q_id": "Q3-1", "label": "3-1", "type": "circle_choice",
            "answer_positions": [ /* 3 個 circle_pick */ ] }
        ]
      },
      {
        "big_q_id": "Q4",
        "label": "第 4 大題",
        "sub_questions": [
          { "sub_q_id": "Q4-1", "label": "4-1", "type": "fill_blank",
            "answer_positions": [ /* 4 個 number */ ] },
          { "sub_q_id": "Q4-2", "label": "4-2", "type": "circle_choice",
            "answer_positions": [ /* 1 個 circle_pick — 對話 B silent_skip 災區 */ ] }
        ]
      }
    ],
    "totals": { "big_questions": 4, "sub_questions": 8, "answer_positions": 19 }
  }
}
```

**注意**:`19` 是對話 B §12.1 使用者重新歸列後的數字。Path A 階段 AI 抽取會跑出一個數字,若 ≠ 19,**MISMATCH 警報必須人工裁決後才落地**。

---

## 4. Database Schema

### 4.1 `blueprints` 表 DDL

```sql
-- migrations/008_sprint_a_blueprints.sql(規劃)

CREATE TABLE IF NOT EXISTS blueprints (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id    text UNIQUE NOT NULL,        -- 人類友善 ID,e.g. "pivot-02-paper"
  schema_version  text NOT NULL,               -- 'sprint-a-v1'
  metadata        jsonb NOT NULL DEFAULT '{}', -- Blueprint.metadata
  structure       jsonb NOT NULL,              -- Blueprint.structure(含 big_questions + totals)
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_blueprints_blueprint_id ON blueprints(blueprint_id);

COMMENT ON TABLE blueprints IS
  'Sprint A 藍圖儲存。結構模板 + 標準答案。獨立於 production answer_keys。';
COMMENT ON COLUMN blueprints.schema_version IS
  'Sprint A: sprint-a-v1。Sprint B 升級時改版,prompt 版本透過此欄位 dispatch';
```

### 4.2 `baseline_tests.blueprint_id` FK 設計

```sql
-- 加入既有 baseline_tests 表
ALTER TABLE baseline_tests
  ADD COLUMN blueprint_id    uuid REFERENCES blueprints(id),   -- nullable
  ADD COLUMN blueprint_snapshot jsonb;                          -- run 時凍結,類比 answer_key_snapshot
```

**nullable 的理由**:
- 舊 baseline(13 份廢棄樣本 + 既有 pivot 樣本)沒有 blueprint,migration 不能強制
- pivot01 上傳當時 blueprint 尚未存在,事後 backfill 或保留 NULL 都可

**對 §1.3 禁區的釐清**:此 ALTER 是「**加新欄位**」不是「**改既有欄位結構**」。禁區的精神是不要影響 production `/api/upload` 跟 `homework_status`(這兩個都沒動),加 nullable FK 對既有讀寫零影響。

### 4.3 `blueprint_snapshot` 為什麼存、什麼時候讀寫

**存什麼**:在 baseline run 觸發 prompt v2 的瞬間,把該份 blueprint 的完整 JSON(structure + 標準答案 + metadata)快照塞進 `baseline_tests.blueprint_snapshot`。內容 ≡ 該筆 `blueprints` 紀錄當下的 state。

**為什麼要存**:

- 藍圖可變(`blueprints.updated_at` 變動可能來自 Sprint B 編輯 UI、bug fix、定期 review),但 baseline 結果應該對應「**批改當下的藍圖**」,不是「現在的藍圖」
- 沒有 snapshot → 藍圖編輯後,過去的 baseline 結果失去**再現性**:看到 AI 對某 `pos_id` 答錯,無法判斷是 AI 失誤、還是藍圖當時的 `expected` 跟現在不一樣
- 直接借鏡既有 `answer_key_snapshot` 模式(在 `migrations/004` 中存於 `baseline_tests.answer_key_snapshot`)— 同樣的「**動態 FK + 靜態 snapshot**」雙軌設計

**與 `blueprint_id` 的關係**:

| 欄位 | 性質 | 內容 | 變動性 |
|---|---|---|---|
| `blueprint_id` | **動態 FK 指針** | 指向當下這 sample 對應的藍圖紀錄 | 跟著 `blueprints` 表的編輯變動;若 blueprint 被刪除,FK 變 NULL(但 snapshot 保留) |
| `blueprint_snapshot` | **靜態存證** jsonb | run 當下整份藍圖的內容副本 | **永不改寫**,除非整個 baseline_test rerun 且明確清空 |

**寫入時機**:由 A-2 pipeline 改造在 `/api/baseline/:id/run` 內處理,對齊既有 `answer_key_snapshot` 邏輯(`server/index.js` line 1071-1086):

```
1. SELECT blueprint by baseline_tests.blueprint_id
2. 若 baseline_tests.blueprint_snapshot 已有值(rerun 情況)→ 沿用,不覆蓋
3. 若 NULL(首次 run)→ 把 blueprint JSON 寫入 blueprint_snapshot
4. callGradingAPIv2 注入內容**永遠從 blueprint_snapshot 取**,不從即時 blueprints 表取
```

**讀取時機**:

- prompt v2 注入的 blueprint 內容,**永遠從 `blueprint_snapshot` 讀** → 保證同 sample rerun 對照的是同一份藍圖
- BaselineDetailPage 顯示「這次跑時用的標準答案」時讀 snapshot(不讀即時藍圖)
- Sprint B 設計藍圖編輯 UI 時,使用者編輯藍圖**不影響**過去 baseline_tests 的 snapshot(只影響之後新建的 baseline)

**換新藍圖 rerun 的操作**:若想用編輯後的新版藍圖 rerun 同一份 baseline,必須先:

```sql
UPDATE baseline_tests SET blueprint_snapshot = NULL WHERE id = '<test_id>';
```

再觸發 rerun,系統才會重新 snapshot 當下的藍圖內容。對齊既有 `answer_key_snapshot` 處理慣例,Sprint A 不加 API,直接 SQL 操作。

### 4.4 不加 `risk_tags` 欄位

(見 §6 完整論述)

---

## 5. prompt v2 ↔ Blueprint I/O 介面

### 5.1 prompt v2 輸入合約

**輸入**(對齊既有 `buildGradingMessages` 結構,但 candidate 改為 blueprint):
- 圖片 base64
- `blueprint` 物件(§3 schema)整份注入 prompt 文字內(用 `__BLUEPRINT_PLACEHOLDER__` 替換,類比 v1 的 `__CANDIDATE_ANSWER_KEYS_PLACEHOLDER__`)
- `grading_mode`:依舊 `'blueprint_anchored'`(Sprint A 新增)/ 或 fallback `'with_questions'`(若沒 blueprint)

新的 `grading_mode = 'blueprint_anchored'` 是 Sprint A 引入的新模式,**不影響舊三個模式**。

### 5.2 prompt v2 輸出合約

**輸出 JSON 必須有兩個強制階段**:

**Phase 1:結構輸出(structure_self_report)**
```jsonc
{
  "phase_1_structure": {
    "detected": {
      "big_questions": 4,
      "sub_questions": 8,
      "answer_positions": 19
    },
    "matches_blueprint": true,        // 若 false → prompt 必須 explain 為什麼,系統視 invalid,retry
    "mismatch_explanation": null      // 若 matches_blueprint=false 時填
  }
}
```

→ 修 #25 `extraction_count_drift`:強制 AI 在判定前先 commit 一個結構結論,且必須與 blueprint.totals 對齊。

**Phase 3:逐位置對照判定(per_position_judgments)**
```jsonc
{
  "phase_3_judgments": [
    {
      "pos_id": "Q1-1-a",            // 必須是 blueprint 裡有的 pos_id
      "kind": "number",
      "student_answer_observed": "5", // AI 看到學生寫的(若空填 "" / 若看不清填 "[?]")
      "expected_answer": "5",         // AI 必須從 blueprint 複述標準答案
      "is_correct": true,
      "reasoning": "學生寫 5,標準答案 5,完全相符"  // 對照判定的依據
    }
  ]
}
```

→ 修 #24 `judgment_without_reference`:`expected_answer` 欄位強制讓 AI 列出標準答案;若該欄位缺失或不存在於 blueprint,系統視 invalid,retry。

**輸出 flatten 給既有 UI 的相容層**:
```jsonc
{
  "schema_version": "1.0",            // 保留 v1 schema_version 不破 UI
  "ai_prompt_version": "v2",
  "result": {
    "mode": "blueprint_anchored",
    "questions": [                    // ⭐ flatten:每個 pos_id 一個 question entry
      { "number": "Q1-1-a", "student_answer": "5", "correct_answer": "5",
        "is_correct": true, "points_earned": <由總題數計算>, "points_possible": <同>,
        "feedback": "" }
    ],
    "summary": "..."
  },
  "phase_1_structure": { /* 同上 */ },
  "phase_3_judgments": [ /* 同上 */ ]
}
```

→ 既有 `BaselineDetailPage.extractAiQuestions` 仍能讀 `result.questions`(只是 `number` 變成 `pos_id`)。**Sprint A UI 顯示不破**;Sprint B 才升級 UI 加大題/小題階層。

### 5.3 v1 / v2 並存策略

**Dispatch 依據是 `baseline_tests.blueprint_id` 是否為 NULL**,不是 `grading_mode`:

| `blueprint_id` | prompt | `ai_prompt_version` | `grading_mode` |
|---|---|---|---|
| NOT NULL | v2(新) | `'v2'` | `'blueprint_anchored'`(結果 marker,不參與 dispatch) |
| NULL | v1(既有 `grading-prompt.js`) | `'v1'` | v1 三值之一(`with_questions` / `answers_only` / `no_answer_key`) |

兩者同樣 INSERT 到 `baseline_tests.ai_result`,新增的 phase 欄位 jsonb 一起包。

**為什麼不用 `grading_mode` dispatch**:
- 既有 `grading_mode` 是 `text` 不是 enum(`migrations/004_baseline_testing.sql` line 24)→ 加值 migration 風險 0
- 但加新 grading_mode 作 dispatch 會語意混淆:`blueprint_anchored` 跟 `with_questions` 在 v2 模式下其實重疊(都是「有標準答案做對照」)
- 改用 `blueprint_id` 存在與否 dispatch → 語意乾淨,UI 不需要學生選

**`grading_mode` 欄位的語意演化(Sprint A 引入 v2 後)**:

- **Sprint A 之前(僅 v1)**:`baseline_tests.grading_mode` = 上傳時的批改意圖(`BaselineUploadPage` 寫入,`/api/baseline/:id/run` 讀取走分支)
- **Sprint A 之後(v1/v2 並存)**:Dispatch 改用 `blueprint_id`,但 **v2 path 跑完後 UPDATE `grading_mode='blueprint_anchored'` 覆寫上傳時的 v1 值** — 反映「跑完後實際走的 path」,語意從「上傳意圖」演化為「run-time path marker」

**這是有意覆寫**,理由:

- v2 path 跟 v1 三種 mode 語意正交(v2 = blueprint anchored;v1 = 基於 candidate answer keys 的三種子模式),覆寫後 `grading_mode` 永遠反映「實際走的 path」,語意更乾淨
- 一份 baseline 不會既走 v1 又走 v2(由 `blueprint_id` 是否 NULL 決定一次,不變),無歷史值需保留
- YAGNI:不為此設計 `grading_mode_uploaded` 額外欄位;真要追溯上傳意圖可從 `created_at` + commit log 推回

**Sprint B 接手者注意**:讀到 `baseline_tests.grading_mode='blueprint_anchored'` 不等於「上傳時就是這個值」 — 上傳時必然是 v1 三種 mode 之一(`/api/baseline/upload` 既有 validation 不接受 `blueprint_anchored`)。此欄位 Sprint A 起為 run-time path marker,不是上傳意圖紀錄。

**A-2 batch pipeline 改造**:run 時讀 `blueprint_id` 決定走哪個 prompt 函數 + 注入內容(blueprint vs candidate_answer_keys);此部分屬 A-2,Day 1 不寫,只在 PROMPT_V2_DRAFT.md 註明接點。

---

## 6. risk_tags 為什麼刻意不進 Sprint A schema(專節)

> 此節回應使用者修正 1(對話 2026-05-22)。

### 6.1 三個本可在此定義清楚的問題

若要在 Sprint A 加入 risk_tags,須先回答:

1. **歸屬層級**:題目(per sub_question)、題型(per type)、還是整份藍圖?
2. **標 tag 時機**:藍圖貢獻者標、AI 自動標、還是藍圖驗證時標?
3. **與鎖定決策 #14 的語意關係**:鎖定決策 #14 說「failure_mode_tags 歸屬於藍圖」,新加的 question-level risk_tags 與既有的 `baseline_tests.failure_mode_tags` 是同概念不同層級,還是兩種不同概念?

### 6.2 不進 Sprint A schema 的決策理由

| 理由 | 細節 |
|---|---|
| **B1 對應表已移到 D6-D7** | 沒有對應表,Sprint A 階段 risk_tags 沒有 consumer。Sprint A prompt v2 全部跑「結構驅動防禦」(#21-#25 都涵蓋,§5.2),不需要 tag |
| **鎖定決策 #14 已覆蓋藍圖層級** | §11.3 範例 `[parenthesis, multi_position_fill, printed_hint]` 是 blueprint-level 題型 tag。Sprint A 不需要更細粒度 |
| **Sprint B input 才齊備** | Sprint B 啟用時將同時有:(a) Sprint A regression 證據 — 知道哪些 mode 真的需要 tag-conditional 防禦;(b) B1 對應表(D6-D7 寫);(c) prompt v3 消費者規格。**三項齊備才設計 schema 不會走回頭路** |
| **避免重蹈 §11 anti-pattern** | 既有 `baseline_tests.failure_mode_tags` 就是「先佔位後發現層級錯」的歷史紅旗(§11.6 第二次「使用者比 AI 早一步」)。本 Sprint 不重複 |

### 6.3 給 Sprint B 接手者的 hooks

Sprint B 啟用 risk_tags 時:

- **不要 ALTER `baseline_tests` 加任何 tag column** — 它已有 §11 anti-pattern 的 `failure_mode_tags`,加新 column 會混淆
- 應該擴 `blueprints.structure.big_questions[].sub_questions[].risk_tags`(在現有 jsonb 內擴,不動 column)
- 或新建獨立 `blueprint_question_tags` 表(question_id, tag, confidence, source)
- 啟用前必須已完成 D6-D7 的 `QUESTION_TYPE_TO_FAILURE_MODE_MAP.md` 對應表
- 啟用前必須已完成 prompt v3 設計(知道 tag 怎麼被 prompt 消費)

---

## 7. 驗證有效性檢查(過擬合 sanity check)

> 此節回應使用者修正 3(對話 2026-05-22)。

### 7.1 風險場景

```
hand-crafted blueprint for pivot-02
  ↓ 標準答案直接從 pivot-02 正解抄入
  ↓ prompt v2 從 blueprint 讀標準答案
  ↓ 跑回 pivot-02
  ↓ 「當然」抓得到 pivot-02 的故意錯答(標準答案就是為它客製的)
  ↓ 看到逐題一致率 80% → 誤判 production-ready
```

**這跟 production 場景的差異**:production 中藍圖應該**先建好、學生卷後到、藍圖未必完美 match**。Sprint A 的 hand-crafted blueprint 跟學生卷是同源產生,沒考驗到「藍圖跟學生卷不同源」這個 production 真實條件。

### 7.2 跨樣本同藍圖驗證

**核心防禦設計**:pivot-01(全對)與 pivot-02(故意錯答)**是同一份試卷的兩次學生作答**,因此必須**用同一份 `blueprint_pivot02.json` 跑兩次重跑**(藍圖綁試卷,不綁樣本)。

| 跑 | 預期結果 | 過擬合警報條件 |
|---|---|---|
| pivot-01 用 blueprint_pivot02 跑 | 逐題一致率高(學生全對 + 標準答案正確 → 大部分判 ✅);若 AI 仍判錯,代表 prompt v2 對「正確答案」的辨識有問題,**不是藍圖過擬合** | 若 pivot-01 一致率 < 90% → 不是過擬合,是 prompt 問題 |
| pivot-02 用 blueprint_pivot02 跑 | 逐題一致率 ≥ 60%(從 22.2% 提升);故意錯答 ≥ 4/6 被抓到 | 若 pivot-02 一致率 > 90% **而** pivot-01 同藍圖 < 80% → 強烈過擬合警報(藍圖被 pivot-02 錯答結構客製) |

**操作上**:`blueprint_pivot02.json` 落地後,A-4 整合測試**必須兩份樣本都用此藍圖跑**,不可以為 pivot-01 另建一份藍圖。

### 7.3 框架明示

> **Sprint A 收尾標準是「sanity check on a hand-crafted blueprint for a known paper」,不是「production-readiness check」**。
>
> Production-readiness 必須在 Sprint B(或更後)用 **AI 從未見過的試卷** + **獨立學生群** 才算數。
> Sprint A 跑出 80% 一致率 ≠ production 可上線。

此框架須同步寫入 SPRINT_A_CLOSURE.md(D6-D7 收尾文件)。

---

## 8. Sprint A → Sprint B 演進路徑

### 8.1 預期由 Sprint B 處理的事

- 題目層級 `risk_tags` 入 schema(條件:D6-D7 對應表完成 + prompt v3 規格定案)
- 藍圖建立 UI(對齊 BLUEPRINT_SYSTEM_DESIGN.md 老師上傳流程)
- 多藍圖管理 / 切換
- 結構模板 hard schema 強制(用 Anthropic tool_use schema 取代 soft prompt 指示)
- `baseline_tests.failure_mode_tags` 的 deprecation / migration(§11 anti-pattern 清理)
- Blueprint 與 production `answer_keys` 的整合方向(是否合併、合併方向)

### 8.2 Sprint A 不能寫死的點(避免 Sprint B churn)

| 點 | Sprint A 處理 | 為什麼 |
|---|---|---|
| `blueprint.metadata` 用 jsonb | 已是 jsonb,可擴 | Sprint B 加欄位不用 migration |
| `prompt v2 output` 允許未來新增 phase | output schema 用 jsonb 包,prompt 文字明示「未列出欄位允許存在」 | Sprint B 加 phase_0(複述標準答案)等不破 v2 |
| Path A 是過渡方案 | SPRINT_A_KICKOFF.md §5.3 加註記(修正 4 之 2) | Sprint B 接手者不會誤以為這是設計方向 |

### 8.3 Sprint A 結束前必須產出的後續文件

- `SPRINT_A_CLOSURE.md`(D6-D7)
- `QUESTION_TYPE_TO_FAILURE_MODE_MAP.md`(D6-D7,B1 對應表)
- `PROMPT_V2_LESSONS.md`(若 Sprint A 中發現新 mode 或新觀察)

---

## 10. Schema Bump 到 sprint-a-v2:藍圖配分 + 評量回合(Day 4 新增)

### 10.1 為什麼有 §10

Day 3 §9.2 嘗試讓 AI 算餘數公式失敗,Day 4 重新設計後得出兩個結構性發現:

1. **出版社印在卷面的配分**可以由藍圖建立階段 AI 抽出,不需要 prompt 在批改階段算
2. **學生交一份作業通常 2 頁(N 頁),不是 1 頁**,「單頁 sum=100」這條規範錯了 — 配分歸屬層級是「回合 / round」,不是「頁 / page」

完整設計論述在 `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md`。本章節只寫 **schema 介面合約** — 接 Day 4 W2 的 schema bump 與 Day 4 W3 的 Pass 3 prompt 對齊面。

**對齊既有設計的關係**:
- §3(Blueprint schema)→ 本章 §10.3 擴充三層 publisher_points 與 pos.points
- §4(blueprints DDL)→ 本章 §10.4 加 ALTER 加三個欄位
- §5(prompt v2 I/O)→ Day 5 W5 改造,本章 §10.5 寫合約變化
- §6(risk_tags 不啟用)→ 不變
- §7(過擬合 sanity check)→ 加 §10.7 新檢查條目

### 10.2 schema_version 銜接

```
sprint-a-v1  → Day 1 commit 4ad9383 / 0246104 落地
              pivot-23-paper 屬於這版,無 publisher_points / 無 assessment_id
sprint-a-v2  → Day 4-5 落地(本章定義)
              新建藍圖必填 assessment_id + page_number
              既有 v1 紀錄向後相容,Sprint A 內共存
```

**讀取規約**:
- v1 紀錄讀進來 → server 端用 fallback(該頁 = 100 分平均分配 + 最後一題吃餘數)
- v2 紀錄讀進來 → server 端直接讀 pos.points 加總
- 從 prompt 觀點:沒差別,都是 server post-process 把分數補上

### 10.3 Blueprint JSON Schema 擴充(往 §3 既有 schema 後加)

**新增 PointsSource 枚舉**:

```typescript
type PointsSource =
  | "publisher_explicit"   // 出版社清楚印「5 分」
  | "publisher_derived"    // 從大題分推導(20 分 ÷ 4 小題 = 每小題 5 分)
  | "fallback_evenly"      // 出版社沒印,平均分配(100 / N)
  | "fallback_remainder"   // 出版社沒印,前 N-1 平均、最後 1 吃餘數
  | "manual_override";     // 老師複核時手動調
```

**BigQuestion 擴充**(對齊 §3.1):

```typescript
type BigQuestion = {
  big_q_id: string;
  label: string;
  publisher_points?: number;        // ★ v2 新增:出版社印在大題旁的分數(整數)
  points_source?: PointsSource;     // ★ v2 新增:audit trail
  sub_questions: SubQuestion[];
};
```

**SubQuestion 擴充**:

```typescript
type SubQuestion = {
  sub_q_id: string;
  label: string;
  type: SubQuestionType;
  publisher_points?: number;        // ★ v2 新增:出版社印在小題旁的分數
  points_source?: PointsSource;     // ★ v2 新增
  answer_positions: AnswerPosition[];
};
```

**AnswerPosition 擴充**:

```typescript
type AnswerPosition = {
  pos_id: string;
  kind: AnswerKind;
  expected: ExpectedAnswer;
  points?: number;                  // ★ v2 新增:該位置的滿分,server 算分時用
  points_source?: PointsSource;     // ★ v2 新增
  notes?: string;
};
```

**structure.totals 擴充**:

```typescript
type Structure = {
  big_questions: BigQuestion[];
  totals: {
    big_questions: number;
    sub_questions: number;
    answer_positions: number;
    publisher_total?: number;       // ★ v2 新增:該頁所有 pos.points 加總(衍生量)
                                    //   == blueprints.derived_page_points
                                    //   一頁可能是 60、可能是 40,不一定 100
  };
};
```

**Blueprint 頂層擴充**:

```typescript
type Blueprint = {
  blueprint_id: string;                  // 命名規約變化:見 §10.6
  schema_version: "sprint-a-v1" | "sprint-a-v2";   // ★ 加 v2
  assessment_id?: string;                // ★ v2 必填,v1 必為 undefined
  page_number?: number;                  // ★ v2 必填,v1 必為 undefined
  metadata: { /* 既有,不變 */ };
  structure: { /* 上面擴充 */ };
};
```

### 10.4 新增 `assessments` 表 + `blueprints` ALTER

**新表 `assessments`**:

```sql
CREATE TABLE IF NOT EXISTS assessments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id     text UNIQUE NOT NULL,         -- e.g. "round-pivot-23"
  schema_version    text NOT NULL,                -- 'sprint-a-v2'
  publisher_total   int4 NOT NULL DEFAULT 100,    -- 鎖定 #3「總分 100」
  expected_pages    int4 NOT NULL,                -- 預期幾頁(2 / 1 / 3-4)
  metadata          jsonb NOT NULL DEFAULT '{}',  -- 出版社、年級、單元、回數
  validation_status text NOT NULL DEFAULT 'pending',
                                                  -- pending / incomplete / page_X_missing
                                                  -- valid / invalid_sum / manual_override
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_assessments_assessment_id ON assessments(assessment_id);
CREATE INDEX idx_assessments_validation_status ON assessments(validation_status);

COMMENT ON TABLE assessments IS
  '評量回合(round)= 學生交一份作業的最小單位。一個 assessment 含 N 個 blueprints(pages)。鎖定 #3「總分 100」存在這層。';
COMMENT ON COLUMN assessments.validation_status IS
  'pending: 剛建/等 pages 進來; incomplete: 部分 pages 進; page_X_missing: 明確指出哪頁缺;
   valid: 全頁入庫且 sum(pos.points)===publisher_total; invalid_sum: 全頁入庫但加總錯;
   manual_override: 老師手動調過(對齊鎖定 #4)';
```

**ALTER `blueprints` 表**(全部 nullable,sprint-a-v1 紀錄向後相容):

```sql
ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS assessment_id       text REFERENCES assessments(assessment_id),
  ADD COLUMN IF NOT EXISTS page_number         int4,
  ADD COLUMN IF NOT EXISTS derived_page_points int4;

CREATE INDEX IF NOT EXISTS idx_blueprints_assessment_id ON blueprints(assessment_id);

COMMENT ON COLUMN blueprints.assessment_id IS
  '指向所屬的 assessment(round)。sprint-a-v1 紀錄為 NULL(向後相容);sprint-a-v2 必填。';
COMMENT ON COLUMN blueprints.page_number IS
  '本 blueprint 是該 round 的第幾頁。sprint-a-v1 紀錄為 NULL。';
COMMENT ON COLUMN blueprints.derived_page_points IS
  '該頁所有 pos.points 加總,server Pass 3 後處理寫入。衍生量,純 audit / UI 用。';
```

**UNIQUE 約束(延後加,不在 W2 落地)**:

```sql
-- 暫不執行,Day 4 backfill pivot-23-paper 後才補
-- ALTER TABLE blueprints
--   ADD CONSTRAINT uniq_round_page UNIQUE (assessment_id, page_number);
```

理由:加 UNIQUE 之前要先 backfill,避免既有 pivot-23-paper backfill 過程中違反 UNIQUE。Day 5 補回。

### 10.5 prompt v2 I/O 變化(對齊 §5)

**§5.1 prompt v2 輸入**:無變化。仍注入 blueprint(從 blueprint_snapshot 讀)。

**§5.2 prompt v2 輸出**(變化):

刪除以下兩個欄位的 AI 填寫要求:
- `result.questions[i].points_earned`
- `result.questions[i].points_possible`

只保留:`is_correct`、`student_answer`、`correct_answer`、`feedback`、`number`(pos_id)。

新增 server post-process 階段(`postProcessV2Scoring`),從 `blueprint_snapshot` 讀 pos.points,補上 `points_earned` / `points_possible`,並計算 `score`。

**§5.2 phase_3_judgments 欄位**(變化):

Day 1 §5.2 定義 phase_3_judgments[i] 含 `student_answer_observed` 等欄位。Day 4 後 server post-process 在 parse 後補上:
- `points_possible`(從 blueprint 讀)
- `points_earned`(`is_correct ? points_possible : 0`)

`points_earned` / `points_possible` **不在 AI 輸出 schema 內**(prompt 不要求 AI 填),由 server 補。

**§5.2 phase_4_summary**(變化):

`score = sum(phase_3_judgments[i].points_earned)` 由 server 計算後寫入,不由 AI 填。

`total_points` 新增欄位 = 該頁 derived_page_points(可能 ≠ 100)。UI 顯示「X / total_points」而非「X / 100」。

**Phase 1 結構驗證 matches_blueprint** :無變化。

### 10.6 blueprint_id 命名規約變化

**既有(v1)**:`pivot-23-paper`(扁平 ID)

**v2 規約**:`<assessment_id>/page-<N>`,例:
- `round-pivot-23/page-1`
- `round-mathround-09/page-2`

**遷移處理**(對 pivot-23-paper):
- 沿用既有 `blueprint_id="pivot-23-paper"`(不改 ID,避免 baseline_tests.blueprint_snapshot 失聯)
- 只 backfill `assessment_id` + `page_number` 兩個欄位
- 新建藍圖才用新規約

### 10.7 過擬合 sanity check 新增條目(對齊 §7)

§7 既有的 sanity check 框架加新條目:

| 編號 | 檢查 | 應該值 | 為什麼擋 |
|---|---|---|---|
| §7.X.1(新)| 該 page derived_page_points > 0 | 必正整數 | derived_page_points = 0 表示 Pass 3 失敗也沒走 fallback,bug |
| §7.X.2(新)| 該 round 所有 page sum(derived_page_points) = publisher_total(若 validation_status = valid) | true | 違反就是 schema 計算邏輯壞了 |
| §7.X.3(新)| sum(phase_3_judgments[i].points_earned) === score(server post-process 後) | true | 對齊 Day 3 §9.2 修復 |
| §7.X.4(新)| 每個 pos.points_source 非 null | true | audit trail 必填,違反代表後處理沒跑完 |

§7 既有條目不變。

### 10.8 不在 §10 範圍內的事

明確排除:
- **UI 對 round 概念的呈現** → 留 Sprint B(對齊 §8.1)
- **學生上傳辨頁邏輯** → 留 Sprint B(對齊 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md 延伸 3)
- **Pass 3 prompt 全文** → 寫在 BLUEPRINT_PASS3_PROMPT.md(Day 4 W3)
- **assessments 表的 RLS / 權限** → Sprint B 設計(目前 service_role 直連)
- **多份 round 共用同一份 page** → §10 不支援(blueprints.assessment_id 是 1:N,不是 N:N)

### 10.9 對 §8 Sprint A → B 演進路徑的補充

§8.1 原列「預期由 Sprint B 處理的事」加兩條:
- 延伸 3(學生上傳辨頁)
- 雙頁回合的學生交頁流程 production code(延伸 1 廢頁規則 production 落地)

§8.2 原「Sprint A 不能寫死的點」加一條:
| 點 | Sprint A 處理 | 為什麼 |
|---|---|---|
| `assessments.metadata` 用 jsonb | 已是 jsonb,可擴 | Sprint B 加 publisher_id / unit 等欄位不破 schema |
| `assessments.expected_pages` 不寫死 | int4(任意值)| 支援 1 / 2 / 3-4 頁,Sprint B 規模化不必 migration |

## 11. Sprint A Happy Path — validator 收斂(Day 5 新增 / 2026-05-28)

### 11.1 觸發病例

- row #17(`baseline_tests.id = 6a5af9da-545f-4b8f-acf8-db24c1ea5611`,sample_label=`pivot-23-paper-allcorrect-01`)
- 用 v2 grading 跑出 status=`failed`,error_message=`v2 validation failed (after retry): [points_sum_mismatch] sum(result.questions[].points_earned)=96 !== aiResult.score=100`
- 但 ai_result.phase_3_judgments 24 條全 `is_correct=true`(AI 批改其實全對)
- 真正卡的是 server-side validator condition 5 硬卡 `sum(points_earned) === score`(`server/lib/grading-prompt-v2.js` condition 5, line 419-435 為 Day 5 修改前)
- AI 沒按 prompt `docs/PROMPT_V2_DRAFT.md` §9.2, line 441「點數分配公式」帶 remainder(24 × 4 = 96,差最後 1 個 pos 應拿 base+remainder=8 才 sum=100)

### 11.2 設計拆解 — III-a 方案

Day 5 提出三條候選方向(完整討論在前置對話):
- I:直接拆掉 condition 5(失去 sanity)
- II:condition 5 改成「警告不擋」
- III:換條件,改測二元判定完整性,不測分數加總

拍板 III-a(III 的子變體):
- 動 `server/lib/grading-prompt-v2.js` `validateV2Output()` 一個函數,diff 淨增 +25 行(函數從 76 行擴為 101 行,詳見 §11.3)
- prompt 區段(line 1-258)完全不動 — AI 行為不變
- UI 不破 — `src/pages/BaselineDetailPage.jsx` line 53 fallback chain 已 prefer `is_correct`,不依賴 `points_earned`/`score` 數值
- 對齊 `docs/PROJECT_HISTORY.md` §8 #20, line 338「Happy Path 不被配分歸屬精度污染、不看 pos.points 數值、不看 AI 給多少分」

### 11.3 落地 diff 摘要

修改 `server/lib/grading-prompt-v2.js`:
1. JSDoc kind 列表(line 357):`'points_sum_mismatch'` → `'binary_judgment_invalid'`
2. condition 5 body(line 419 起):
   - `validateV2Output` 函數從原 76 行(改前 line 362-438)擴為 101 行(改後 line 362-462),diff 淨增 +25 行
   - 拆掉舊「sum(points_earned) === score」對帳
   - 加新「每個 phase_3_judgments[i] 非 null 且 .is_correct 為嚴格 boolean」型別檢查
   - 含 null guard(j == null 也 catch,避免 TypeError 拖累 pipeline)
3. 不動 prompt 區段(line 1-258)
4. 不動 buildGradingMessagesV2 / callGradingAPIv2 函式
5. retry 策略不變:condition 5(改名 `binary_judgment_invalid`)仍 retry 1 次,對齊既有其他 retry-able conditions(`length_mismatch` / `unknown_pos_id` / `missing_expected_answer` 等);只有 `structure_mismatch` 不 retry(對齊 `server/index.js` line 1106 dispatch 邏輯)

### 11.4 留 Sprint B 處理(對齊鎖定 #16)

拆配分對帳的影響:
- `ai_score` 數值仍由 prompt `docs/PROMPT_V2_DRAFT.md` §9.2, line 441 公式算,可能跟 `sum(points_earned)` 不一致(AI 偶爾算錯,像 row #17 case sum=96 / score=100)
- Sprint A 階段不依賴 `ai_score` 數值作為通過/失敗判定(對齊 `docs/PROJECT_HISTORY.md` §8 #20, line 338「不被配分歸屬精度污染」),Step 5 二元一致率純看 `phase_3_judgments[i].is_correct` vs `human_review_questions[i].human_verdict`
- 但 `ai_score` 仍會被 UI(`BaselineDetailPage`)、老師 override 視覺判斷使用(僅作參考,不影響系統判定)

Sprint B 接手:
- 接 game_points 計算時改用 `count(is_correct=true) / total × base_points`(對齊 `docs/PROJECT_HISTORY.md` §8 #16, line 334「不使用 score / 100 × base_points」)
- 可同時重新評估 prompt §9.2 餘數公式是否仍要保留(若 game_points 計算純依 `is_correct`,prompt 內 points 計算可能整段廢)

### 11.5 dry-run 驗證(Step 3b-5)

`scripts/diagnostics/quick_verify_new_validator.mjs` 跑流程:
- SELECT row #17 的 `ai_result` + `blueprint_snapshot`
- 本地 import `validateV2Output()` 呼叫(不發 Anthropic API,0 成本)
- 預期回 `null`(pass)

實跑結果(2026-05-28):
- is_correct 型別分佈:`{ boolean: 24 }`(全 boolean,無 null/string/number)
- `validateV2Output()` 回 `null` ✓ PASS
- 舊對照:sum(points_earned)=96 ≠ aiResult.score=100 → 證實 row #17 卡的就是舊 condition 5

→ 證實 Step 3d 4 份 grading 燒 4 × NT$ 4.2 = NT$ 16.8(對齊 Step 3a 拍板 grading 順序「一次一個跑」)前的 dry-run pass,可進 Step 3d。

---

*End of SPRINT_A_INTERFACE_CONTRACT.md*
