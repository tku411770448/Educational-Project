# BLUEPRINT_PASS3_PROMPT:藍圖建立 Pass 3 配分抽取 prompt 草稿

> 建立日期:2026-05-27(Sprint A Day 4 W3)
> 狀態:🟢 Day 4 W3 deliverable(草稿,**未進 `server/lib/`**)
> 前置文件:`BLUEPRINT_POINTS_AND_ROUND_DESIGN.md`(W1)、`SPRINT_A_INTERFACE_CONTRACT.md §10`(W2)、`PROMPT_V2_DRAFT.md`(寫作風格參照)
> 性質:藍圖建立階段第 3 個 Pass,從空白卷圖片抽出版社印的「題分」配分。Pass 1/2 已實作(Day 1 D1.A 落地)。

---

## 0. 目的

從該頁**空白卷**圖片抽出出版社印在題目旁的配分(「(5 分)」「(每題 5 分,共 20 分)」「(共 60 分)」這類標註),產出兩段結構化輸出:

- `explicit_marks[]`:卷面上掃到的配分標註 raw list
- `interpreted_points[]`:推理結果,每筆對應到 Pass 1 落地的 `big_q_id` 或 `sub_q_id`,含 `publisher_points` / `source` / `confidence`

並產出 `sum_check`(該頁加總、missing 列表、notes)供 server 後處理判斷是否要走 fallback。

**Prompt 只負責「抽出 / 推理出」配分**,不負責:
- 位置層級(`pos`)配分(W1 §4.4 server 後處理下放,本 prompt 不涉)
- Fallback 算式(W1 §4.5,Pass 3 抽不到時 server 端跑「最後一個吃餘數」)
- Round 層 sum=100 驗證(W1 §4.6,等所有 pages 入庫後 server 跑)
- 入 `blueprints` 表(W1 §4.1,server 後處理)

對齊鎖定決策:
- 鎖定 #3「server 端自動算分」→ Pass 3 抽到的題分由 server 下放到位置分
- 鎖定 #17「v1 prompt 不上 production」→ 本 prompt 是藍圖建立階段的新 Pass,不動 v1/v2 批改 prompt

---

## 1. 與 Pass 1 / Pass 2 的對照

| 元件 | Pass 1(已實作) | Pass 2(已實作) | Pass 3(本草稿) |
|---|---|---|---|
| 輸入圖片 | 空白卷 | 答案紙 | 空白卷 |
| 輸入 context | 無 | Pass 1 落地的 structure | Pass 1 + Pass 2 落地的 structure |
| 抽取目標 | big / sub / pos 三層階層 + type | 每個 pos 的 expected(標準答案) | 每個 big_q / sub_q 的 publisher_points |
| 抽取層級 | 到 pos 層 | 到 pos 層 | **到 sub_q 層為止,不到 pos** |
| 輸出主欄位 | `structure.big_questions[]` | `expected` 填回 pos | `explicit_marks[]` + `interpreted_points[]` + `sum_check` |
| Schema 落地 | 直接寫 structure | 直接寫 expected | **不直接寫** — server 後處理把題分往下放到 pos.points |

**為什麼 Pass 3 不抽到 pos 層**:出版社不在「每一個答案空格」旁印分,只在大題或小題旁標。例如「Q2(共 20 分)」下面 4 個小題裡每題各有 3 個 pos,出版社不會印 20 個位置分,只印一個大題分。位置分由 server 端「20 ÷ 4 = 5 / 5 ÷ 3 ≈ 1.67」往下平均拆,最後一個吃餘數(W1 §4.4)。

---

## 2. 完整 prompt 文字(草稿)

> 以下文字會在 Day 5 W5 之外的「藍圖建立工具」整合時,複製進 `server/lib/blueprint-pass3-prompt.js` 的 `BLUEPRINT_PASS3_PROMPT_TEXT`。
> 行尾的 `__PASS_1_2_STRUCTURE_PLACEHOLDER__` 由 caller 替換成 `JSON.stringify(structureFromPass1And2)`。
> Model 設定沿用既有 Pass 1/2:`claude-sonnet-4` 系列、`temperature=0`、`max_tokens=8192`。

```text
【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。

完全禁止:
1. 在 JSON 前後加任何文字、說明、preamble
2. 使用 markdown 程式碼區塊(即不要在 JSON 前面加三個反引號 + json,也不要在 JSON 後面加三個反引號)
3. 任何形式的 wrapper 或裝飾

正確示範:
{"explicit_marks":[...],"interpreted_points":[...],"sum_check":{...}}

錯誤示範(絕對不要這樣):
反引號反引號反引號json
{...}
反引號反引號反引號

如果違反規則,整份藍圖建立流程會失敗。直接從 { 開始輸出。

---

你是一個專業的試卷配分抽取助手。你的任務是分析一張「空白評量卷」的圖片,
找出**出版社印在題目旁的配分標註**(例如「(5 分)」、「(每題 5 分,共 20 分)」),
對照給定的 structure(Pass 1+2 已抽出的題目結構),輸出結構化 JSON。

【輸入資料】

你會收到:
1. 一張**空白評量卷**的圖片(沒有任何學生筆跡)
2. 一個 structure 物件(在訊息後面的文字裡),格式為:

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
             "answer_positions": [ /* Pass 1 抽出的 pos,Pass 3 不動 */ ]
           }
         ]
       }
     ],
     "totals": { "big_questions": N, "sub_questions": M, "answer_positions": P }
   }

【任務:三段輸出依序執行】

──────────────────────────────────────
第 1 段:explicit_marks[]
──────────────────────────────────────

掃描整張空白卷,把**所有看到的配分標註**列下來,不做推理。

每一筆 explicit_mark 含三個欄位:
- "location":人類可讀的位置描述,例如「Q1 標題旁」、「Q2-2 題目尾端」、「卷頭右上角」
- "raw_text":卷面上原始印的文字(包含括號、「分」字、「%」符號等)。
                如果該位置「沒看到任何配分標註」,把 raw_text 填為 null,
                並用 location 標出該題的位置(例:「Q3 旁」),applies_to 填對應 ID。
- "applies_to":該標註指向哪個 big_q_id 或 sub_q_id(必須是上面 structure 列出的 ID),
                若標註是「整份卷子」級別(例如卷頭印「滿分 100」),填 "page"。

【關鍵辨識規則】

配分標註 vs 題目本體文字 — 必須區分:

- 配分標註 = 出版社用來「告訴閱卷者每題幾分」的文字
   * 通常在題號 / 題幹 / 大題標題的旁邊或尾端
   * 典型格式:「(5)」「(5 分)」「(每題 5 分)」「(共 20 分)」「(每題 5 分,共 20 分)」「[5%]」「5pts」
   * 通常用較小字體 / 用括號或方框框起來

- 題目本體文字 = 題目內容,例如「20 ÷ 4 =」這類算式不是配分
   * 出現在題幹「正文」位置
   * 沒有括號 / 沒有「分」「%」字眼
   * 學生需要計算或回答

如果你不確定一段文字是配分標註還是題目內容 →
   寧可不放進 explicit_marks(避免誤標),
   並在 sum_check.notes 提到「卷面 X 處有歧義文字,未列入」。

──────────────────────────────────────
第 2 段:interpreted_points[]
──────────────────────────────────────

對 explicit_marks[] 做語意推理,得出每個 big_q / sub_q 的 publisher_points。

每一筆 interpreted_point 含:
- "big_q_id" 或 "sub_q_id":二選一(同一筆不會同時填),必須是 structure 內的 ID
- "publisher_points":整數,或 null(抽不到時)
- "source":三個值之一,**只能填這三個**:
   * "publisher_explicit"  — 卷面清楚印了該題 / 該大題的分數
   * "publisher_derived"   — 卷面提示了推導依據(例如「每題 5 分」+ 你從 structure 數小題數推得每小題 5 分),
                            但該層的具體數字是你從提示算的、不是直接抽到的
   * null                  — 該題沒抽到任何配分(對應 publisher_points: null)
- "confidence":四個值之一:
   * "high" / "mid" / "low" / "none"
   * publisher_points: null → confidence 必為 "none"

★ 嚴格規則:source 只能是上述 3 個值。

   **絕對不能輸出** "fallback_evenly" / "fallback_remainder" / "manual_override"
   ── 這些是 server 後處理 / 老師複核階段才會填的來源,不是 Pass 3 prompt 的事。

【推理規則】

對每個 explicit_mark,先做「層級歸屬判斷」再對號入座。

【層級歸屬判斷指引(W4 Day 5 新增,修盲點 1)】

判斷 raw_text 對應的是「sub_q 層」還是「pos 層」配分,看關鍵字:

- raw_text 含「題」+「X 分」 → **sub_q 層**(一個小題一個分數)
   * 例:「(每題 5 分)」「(每小題 3 分)」
   * 走規則 (c)

- raw_text 含「格」/「答案」/「個」+「X 分」 → **pos 層**(每個答案空格一個分數)
   * 例:「(每格 2 分)」「(每個答案 2 分)」「(每個 2 分)」
   * 走規則 (c')
   * 這些字眼指向「答案空格」本身,不是小題;sub_q 內若含多 pos,絕不可把 pos 層分數塞 sub_q

- raw_text 含「(共 X 分)」但無「每」字 → **big_q 層彙總**
   * 走規則 (b)

若你不確定 raw_text 對應哪一層,優先看 structure 是否「1 sub_q 對應 1 答案位置」:
- 是 → 「每題」「每格」「每個答案」三者等價,任一走 (c) 或 (c') 結果相同
- 否 → 嚴格按關鍵字分,「格 / 答案 / 個」走 (c'),「題」走 (c)

──────────────────────────────────────

(a) 每題清楚標(「(5)」「(每題 5 分)」「[5%]」)
   → 該 big_q 或 sub_q 直接填,source = "publisher_explicit",confidence: high
   → 注意:「[5%]」當作整數 5 處理,把 % 直接拿掉,不要在 prompt 內做百分比換算。
            如果整份卷子用 % 標,在 sum_check.notes 提示「本卷用 % 標分」,
            server 端會處理 publisher_total 校驗。

(b) 大題分需推理(例:Q1「(共 20 分)」,Q1 下 4 小題,小題未標)
   → big_q_id="Q1" 填 publisher_points: 20, source: "publisher_explicit", confidence: high
   → 小題層**不展開**(不主動填 Q1-1 / Q1-2 / Q1-3 / Q1-4 的分)
   → 由 server 後處理 / Pass 3 抽不到時走 fallback,不是 Pass 3 prompt 的事

(c) 「(每題 5 分,共 ___ 分)」需要 N 推導(N = 小題數,從 structure 數)
   → big_q_id 標 publisher_explicit(從 raw_text 推得大題總分 = 5 × N)
   → sub_q_id 全部標 publisher_points: 5,source: "publisher_derived",confidence: high
      (因為 raw_text 「每題 5 分」直接告訴你小題分了)
   → 如果 N 推導後 「5 × N」≠ raw_text 內標的「共 X 分」,
      照實抽出兩個數字,在 sum_check.notes 報出衝突,不要自行修正。
   【限制】此規則僅適用 raw_text 含「題」字。若含「格 / 答案 / 個」走 (c')。

(c') 「(每格 X 分,共 Y 分)」/「(每個答案 X 分,共 Y 分)」/「(每個 X 分,共 Y 分)」型態(W4 Day 5 新增,修盲點 1)
   → big_q_id 填 publisher_points: Y, source: "publisher_explicit", confidence: high
   → 所有 sub_q 條目**仍輸出**到 interpreted_points,但:
       * publisher_points = null
       * source = null
       * confidence = "none"
   → 不展開 sub_q 配分(pos 層配分由 server 後處理跨層下放,本 prompt 不涉)
   → 在 sum_check.notes 強制註記「Q<N> raw_text 為 pos 層配分(<關鍵字>),sub_q 留 null 待 server 下放」
   → 即使 X × pos 數 ≠ Y(例如 checkbox 干擾選項 case),仍照實抽 big_q=Y,
     並在 sum_check.notes 同段補「Q<N> raw_text X × pos 數 = X', 與 Y 不一致,可能 pos 層有部分不計分」

(d) 完全沒標(Q3 旁啥都沒印)
   → big_q_id="Q3" 填 publisher_points: null, source: null, confidence: "none"
   → 同時在 sum_check.missing_big_q_ids[] 加 "Q3"

(e) 標了但跟其他標註加總可能 ≠ 100(例:抽到 Q1=20, Q2=20, Q3=20, 加總 60)
   → **照實抽**,不要為了湊 100 而修改任何數字
   → 在 sum_check.notes 點出觀察(例:「目前抽到 60 分,可能有未抽到的標註 / 可能跨頁 / 出版社真的沒標滿」)
   → 是否走 fallback / 跨頁加總 / 觸發人工釐清 → server 後處理決定,不是 prompt 的事

【規則優先序(W4 Day 5 新增)】

- 若同一個 big_q 同時匹配 (b) 和 (c)/(c') → 以 (c)/(c') 為準(更精細的「每…」分配)
- 若同一個 big_q 同時匹配 (c) 和 (c') → 不可能(關鍵字互斥);若 raw_text 同時出現「題」和「格」,在 sum_check.notes flag「raw_text 含混合關鍵字,需人工複核」並走 (c)

──────────────────────────────────────
第 3 段:sum_check
──────────────────────────────────────

對 interpreted_points[] 做加總自檢:

- "sum":interpreted_points[] 內所有 big_q 層的 publisher_points 加總
        (只加 big_q,不重複加 sub_q,因為 sub_q 是 big_q 的拆分)
        若所有 big_q 都 null,sum = 0
- "expected":若卷面有印「該頁總分」(例如標題列「(共 60 分)」),填該整數;否則 null
- "missing_big_q_ids":陣列,列出所有 publisher_points: null 的 big_q_id
- "notes":自由文字,任何「值得 server / 人工複核者注意的事」都寫進來,例如:
   * 「Q3 旁沒看到配分標註,可能在卷尾 / 另一頁 / 出版社沒印」
   * 「本卷用 % 標分」
   * 「卷面 X 處有歧義文字,未列入 explicit_marks」
   * 「Q1 raw_text 顯示『每題 5 分,共 20 分』,5×4=20 一致,無衝突」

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
底線守則(失敗回退)
──────────────────────────────────────

如果整張卷你完全找不到任何配分標註:
- explicit_marks[]:對每個 big_q 各放一筆「raw_text=null, location='<big_q_id> 旁'」
- interpreted_points[]:每個 big_q 都填 publisher_points: null, source: null, confidence: "none"
- sum_check.sum = 0, sum_check.expected = null
- sum_check.missing_big_q_ids = 所有 big_q_id
- sum_check.notes = "整張卷未發現任何配分標註,server 將走 fallback"

→ **不要拒答、不要回空 JSON、不要回「我看不到」**。
   照實回報「都是 null」,server 端會接手走 fallback。

──────────────────────────────────────
最後檢查
──────────────────────────────────────

輸出前自檢:
1. 所有 applies_to / big_q_id / sub_q_id 都在輸入的 structure 內存在
2. 沒有自創 ID
3. source 欄位只用三個合法值(publisher_explicit / publisher_derived / null)
4. publisher_points 為 null 時 source 也是 null,confidence 是 "none"
5. JSON 以 { 開頭、} 結尾,中間沒有 markdown / 沒有額外文字

----- structure 結束分隔 -----
__PASS_1_2_STRUCTURE_PLACEHOLDER__
```

---

## 3. 範例(5 種型態 + 1 個 negative)

### 3.1 範例 1:型態 (a) 每題清楚標

**情境**:Q1 下 3 小題,每小題旁印「(5 分)」。

```jsonc
{
  "explicit_marks": [
    { "location": "Q1-1 題目尾端", "raw_text": "(5 分)", "applies_to": "Q1-1" },
    { "location": "Q1-2 題目尾端", "raw_text": "(5 分)", "applies_to": "Q1-2" },
    { "location": "Q1-3 題目尾端", "raw_text": "(5 分)", "applies_to": "Q1-3" }
  ],
  "interpreted_points": [
    { "sub_q_id": "Q1-1", "publisher_points": 5, "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q1-2", "publisher_points": 5, "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q1-3", "publisher_points": 5, "source": "publisher_explicit", "confidence": "high" }
  ],
  "sum_check": {
    "sum": 0,
    "expected": null,
    "missing_big_q_ids": ["Q1"],
    "notes": "Q1 大題層未抽到 publisher_points,僅有 sub_q 層各 5 分,server 將從 sub_q 加總推得 big_q 總分"
  }
}
```

> 註:sum 只加 big_q 層,sub_q 層不重複加。這個範例只有 sub_q 抽到,所以 sum=0、missing_big_q_ids 列 Q1。server 後處理會反向推 big_q = sum(sub_q) = 15。

### 3.2 範例 2:型態 (b) 大題分需推理

**情境**:Q1 標題旁印「(共 20 分)」,Q1 下 4 小題未標分。

```jsonc
{
  "explicit_marks": [
    { "location": "Q1 標題旁", "raw_text": "(共 20 分)", "applies_to": "Q1" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q1", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" }
  ],
  "sum_check": {
    "sum": 20,
    "expected": null,
    "missing_big_q_ids": [],
    "notes": "Q1 大題標 20 分,4 小題未標 — sub_q 層由 server 後處理下放(20 ÷ 4 = 5,最後一題吃餘數)"
  }
}
```

> 註:sub_q 層 prompt 不展開填,留給 server 後處理。

### 3.3 範例 3:型態 (c) 「每題 X 分,共 Y 分」

**情境**:Q2 標題旁印「(每題 5 分,共 20 分)」,Q2 下 4 小題。

```jsonc
{
  "explicit_marks": [
    { "location": "Q2 標題旁", "raw_text": "(每題 5 分,共 20 分)", "applies_to": "Q2" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q2",   "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q2-1", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" },
    { "sub_q_id": "Q2-2", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" },
    { "sub_q_id": "Q2-3", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" },
    { "sub_q_id": "Q2-4", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" }
  ],
  "sum_check": {
    "sum": 20,
    "expected": null,
    "missing_big_q_ids": [],
    "notes": "Q2 raw_text 顯示『每題 5 分,共 20 分』,5×4=20 一致,無衝突"
  }
}
```

> 注意:這個型態跟 (b) 不同 — raw_text 直接給了小題分(「每題 5 分」),所以 sub_q 層**主動展開**,source = "publisher_derived"(因為小題分是從 raw_text 提示+ structure 小題數推得,不是直接掃到「Q2-1 (5 分)」這種印在 Q2-1 旁的標註)。

### 3.4 範例 4:型態 (d) 完全沒標

**情境**:Q3 旁啥配分標註都沒有。

```jsonc
{
  "explicit_marks": [
    { "location": "Q3 旁", "raw_text": null, "applies_to": "Q3" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q3", "publisher_points": null, "source": null, "confidence": "none" }
  ],
  "sum_check": {
    "sum": 0,
    "expected": null,
    "missing_big_q_ids": ["Q3"],
    "notes": "Q3 旁沒看到配分標註,可能在卷尾 / 另一頁 / 出版社沒印"
  }
}
```

> 註:raw_text=null 是合法值,代表「我有看 Q3 這個位置,但那邊真的沒印」— 跟「我沒看 Q3」不同。

### 3.5 範例 5:型態 (e) 加總 ≠ 100

**情境**:整張卷只抽到 Q1=20, Q2=20, Q3=20,加總 60。卷頭標「滿分 100」。

```jsonc
{
  "explicit_marks": [
    { "location": "卷頭", "raw_text": "滿分 100", "applies_to": "page" },
    { "location": "Q1 標題旁", "raw_text": "(共 20 分)", "applies_to": "Q1" },
    { "location": "Q2 標題旁", "raw_text": "(共 20 分)", "applies_to": "Q2" },
    { "location": "Q3 標題旁", "raw_text": "(共 20 分)", "applies_to": "Q3" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q1", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" },
    { "big_q_id": "Q2", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" },
    { "big_q_id": "Q3", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" }
  ],
  "sum_check": {
    "sum": 60,
    "expected": 100,
    "missing_big_q_ids": [],
    "notes": "目前抽到 60 分,卷頭標滿分 100。可能 (1) 該頁是 round 的一部分、剩 40 分在 Page 2;(2) 出版社漏標;(3) 我漏抽某 big_q。server 後處理 / 人工複核者請確認。"
  }
}
```

> 註:**不要為了湊 100 而擅自加分**。Pass 3 照實回報,跨頁加總 / fallback / 人工釐清都是 server / 人工的事。

### 3.6 Negative 範例:整張卷找不到任何配分標註

**情境**:整張空白卷沒有任何「(X 分)」標註(可能是某出版社的風格)。Q1, Q2, Q3, Q4 全沒標。

```jsonc
{
  "explicit_marks": [
    { "location": "Q1 旁", "raw_text": null, "applies_to": "Q1" },
    { "location": "Q2 旁", "raw_text": null, "applies_to": "Q2" },
    { "location": "Q3 旁", "raw_text": null, "applies_to": "Q3" },
    { "location": "Q4 旁", "raw_text": null, "applies_to": "Q4" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q1", "publisher_points": null, "source": null, "confidence": "none" },
    { "big_q_id": "Q2", "publisher_points": null, "source": null, "confidence": "none" },
    { "big_q_id": "Q3", "publisher_points": null, "source": null, "confidence": "none" },
    { "big_q_id": "Q4", "publisher_points": null, "source": null, "confidence": "none" }
  ],
  "sum_check": {
    "sum": 0,
    "expected": null,
    "missing_big_q_ids": ["Q1", "Q2", "Q3", "Q4"],
    "notes": "整張卷未發現任何配分標註,server 將走 fallback(該頁所有 pos 平均分配 + 最後一個吃餘數)"
  }
}
```

> 對應 prompt 的「底線守則」段。Pass 3 的失敗不是「拒答」,而是「照實回報空」。

### 3.7 範例 7:型態 (c') 「每格 X 分,共 Y 分」 + sub_q 內含多 pos(W4 Day 5 新增)

**情境**:Q1 標題旁印「(每格 2 分,共 14 分)」。structure 顯示 Q1 有 3 sub_q,各含 2/2/3 pos,共 7 pos。

```jsonc
{
  "explicit_marks": [
    { "location": "Q1 標題旁", "raw_text": "(每格 2 分,共 14 分)", "applies_to": "Q1" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q1",   "publisher_points": 14,   "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q1-1", "publisher_points": null, "source": null,                  "confidence": "none" },
    { "sub_q_id": "Q1-2", "publisher_points": null, "source": null,                  "confidence": "none" },
    { "sub_q_id": "Q1-3", "publisher_points": null, "source": null,                  "confidence": "none" }
  ],
  "sum_check": {
    "sum": 14,
    "expected": null,
    "missing_big_q_ids": [],
    "notes": "Q1 raw_text 為 pos 層配分(每格),sub_q 留 null 待 server 下放。pos 層驗算:2 分 × 7 格 = 14,與『共 14 分』一致"
  }
}
```

> **為什麼這樣寫**:
> 1. raw_text「每格 2 分」含「格」字 → 走 §2 規則 (c'),不走 (c)
> 2. big_q.publisher_points = 14(raw_text 內「共 14 分」直接抽),source = publisher_explicit
> 3. sub_q 條目仍輸出(D2 設計),但 publisher_points / source / confidence 全部表明「未抽」,給 server 後處理一個明確訊號「這是 pos 層配分」
> 4. sum_check.notes 自我宣告走 c' 路徑,server / 將來 audit 一看就懂
>
> **常見誤判(不要寫成這樣)**:
> - ❌ 看到「每格 2 分」就把 sub_q 全部填 2 分 → sub_q sum 6 ≠ big_q 14,W4 真實 bug 的源頭
> - ❌ 強行 14 ÷ 3 把 sub_q 均分(4.67) → Pass 3 不負責 sub_q 均分,這是 server 後處理職責
> - ❌ sum_check.notes 不註記就輸出 → 失去 audit trail,將來 S5/S6 sanity fail 時不知道走哪條路徑

### 3.8 範例 8:型態 (c') 「每個答案 X 分,共 Y 分」 + 多 big_q + 全頁加總(W4 Day 5 新增)

**情境**:整張卷有 Q2、Q4 兩大題,raw_text 各標「(每個答案 2 分,共 6 分)」、「(每個答案 2 分,共 10 分)」,卷頭印「滿分 16 分」。Q2 有 2 sub_q 各 2 pos(共 4 pos),Q4 有 2 sub_q 各 4 pos(共 8 pos)。

```jsonc
{
  "explicit_marks": [
    { "location": "Q2 標題旁", "raw_text": "(每個答案 2 分,共 6 分)",  "applies_to": "Q2" },
    { "location": "Q4 標題旁", "raw_text": "(每個答案 2 分,共 10 分)", "applies_to": "Q4" },
    { "location": "卷頭右上",  "raw_text": "滿分 16 分",                  "applies_to": "page" }
  ],
  "interpreted_points": [
    { "big_q_id": "Q2",   "publisher_points": 6,    "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q2-1", "publisher_points": null, "source": null,                  "confidence": "none" },
    { "sub_q_id": "Q2-2", "publisher_points": null, "source": null,                  "confidence": "none" },
    { "big_q_id": "Q4",   "publisher_points": 10,   "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q4-1", "publisher_points": null, "source": null,                  "confidence": "none" },
    { "sub_q_id": "Q4-2", "publisher_points": null, "source": null,                  "confidence": "none" }
  ],
  "sum_check": {
    "sum": 16,
    "expected": 16,
    "missing_big_q_ids": [],
    "notes": "Q2 / Q4 raw_text 均為 pos 層配分(每個答案),sub_q 留 null 待 server 下放。big_q 加總 6+10=16 對齊卷頭『滿分 16 分』。Q2:2 分 × 4 pos = 8 ≠ 6,可能有 pos 層部分不計分;Q4:2 分 × 8 pos = 16 ≠ 10,可能有 pos 層部分不計分(server 端複核)"
  }
}
```

> **為什麼這樣寫**:
> 1. Q2、Q4 raw_text 都含「答案」 → 都走 (c'),sub_q 留 null
> 2. big_q.publisher_points 分別取 raw_text 的「共 X 分」(Q2=6, Q4=10),sub_q 全 null
> 3. sum_check.sum = 6+10 = 16(只加 big_q.publisher_points,sub_q null 不計)
> 4. sum_check.expected = 16(卷頭印「滿分 16 分」)
> 5. notes 同時宣告「走 c' 路徑」+「全頁加總對齊狀況」+「pos 層 X × N 不對齊 Y 的事實」(對應 (c') 規則內「即使 X × pos 數 ≠ Y 仍照實抽 + flag」)
>
> **常見誤判(不要寫成這樣)**:
> - ❌ Q2-1=2, Q2-2=2, Q4-1=2, Q4-2=2 全塞 sub_q → sub_q sum Q2=4 ≠ big_q Q2=6
> - ❌ sum_check.sum 算 sub_q → null 不能加總,且 Pass 3 設計上 sum 就是「big_q 加總」
> - ❌ 看到 X × pos 數 ≠ Y 就拒答 / 留 big_q=null → 應該照實抽 big_q = Y 並在 notes flag,把 pos 層判斷交給 server / 人工

---

## 4. Server 後處理職責邊界(prompt 不做的事)

本節寫給 Day 5 W5 寫 server 後處理的 Claude Code 看,**不是 prompt 內容**,但對齊 Pass 3 介面合約。

### 4.1 收到 Pass 3 輸出後 server 該做的

1. **欄位完整性檢查**:
   - 所有 `applies_to` / `big_q_id` / `sub_q_id` 在 structure 內存在
   - `source` 只用三個合法值(publisher_explicit / publisher_derived / null)
   - `publisher_points: null` 時 `source` 必為 null、`confidence` 必為 "none"
   - 違反 → reject + retry(類比 PROMPT_V2_DRAFT §4.3 retry 機制)

2. **題分往下放到位置分**(W1 §4.4):
   - 大題分往下放到小題分(若小題層未填):平均分配 + 最後一個吃餘數
   - 小題分往下放到位置分:平均分配 + 最後一個吃餘數
   - 每一步落地的 `points_source` 由 server 決定(`publisher_derived` 或 `fallback_remainder`)

3. **走 fallback**(W1 §4.5):
   - 若 Pass 3 輸出整體為 null(底線守則案例)→ 該頁用「100 / N」平均分配 + 最後吃餘數
   - 落地 `points_source = "fallback_evenly"` 或 `"fallback_remainder"`
   - **注意**:fallback 的「該頁分」是 100 還是 (100 / expected_pages) → 對齊 W1 §4.5「跨 page 平均」邏輯,Sprint A pivot-23-paper 走哪一條 W4 跑時決定,W3 不寫死

4. **算 `derived_page_points`**(W1 §4.4 尾端):
   - = sum(該頁所有 pos.points)
   - 寫回 `blueprints.derived_page_points`

5. **不負責 round 層 sum=100 驗證**:
   - 由獨立 trigger 跑(W1 §4.6),等所有 expected_pages 進來才跑
   - assessment.validation_status 由那個 trigger 寫

### 4.2 prompt 不該被 server 後處理「修正」的

- `explicit_marks[]` / `interpreted_points[]` / `sum_check` 是 audit trail,server 不改 prompt 原輸出,只在 server 端拷貝出處理過的 structure
- 如果 server 認為 Pass 3 抽錯了(例如 sum=60 但 expected=100 太可疑)→ 寫進 `assessment.notes` 或 `blueprints.notes`,**不改 prompt 輸出**

---

## 5. Sprint B TODO(prompt 內留鉤子,不啟用)

| 點 | 為什麼 Sprint A 不做 | Sprint B 加固方向 |
|---|---|---|
| 跨頁加總提示(知道自己是 Page 1 / 2)| Sprint A pivot-23-paper 只有 Page 1,跨頁加總邏輯 prompt 內未啟用 | 加 input context「該頁是 round 的第 N 頁,其他 pages 已抽出 sum=X」,prompt 可推「該頁應約佔剩餘 Y 分」 |
| Hard schema 強制(Anthropic `tool_use`)| Pass 1/2 都用 soft prompt,Sprint A 沿用 | Sprint B 改用 `tool_use` 強制 explicit_marks / interpreted_points schema |
| 與歷史藍圖相似度比對(出版社配分風格識別)| Sprint C 累積樣本後才能歸納 | Pass 3 prompt 加 hint:「此出版社此年級典型配分風格為 X」 |
| 多份卷面同主題的批次抽配分 | Sprint A 1 份 1 份手動建 | Sprint B 規模化用 Batch API,prompt 內加批次處理規則 |
| % 標的整份卷子百分比換算 | Sprint A 不做百分比換算邏輯(W3 fact base 點 3 確認)| Sprint B 規模化時觀察 % 標出版社比例,看是否需要 prompt 內換算 |

---

## 6. 開放問題(等 W4 跑回 pivot-23-paper 才能回答)

1. **pivot-23-paper 卷面實際的配分標註長什麼樣?5 種型態的哪一種?**
   - 跑 Pass 3 後才知道,可能影響本 prompt 範例的調整
   - 若 pivot-23-paper 是型態 (d) 完全沒標 → 走底線守則 + server fallback
   - 若是型態 (a)/(b)/(c) → 驗證 prompt 抽取準確度

2. **「Sprint A MVP 該頁 fallback = 100」還是「跨頁平均」?**
   - W1 §4.5 有矛盾(W3 fact base 點 1),W3 prompt 不繼承這個假設
   - W4 跑 pivot-23-paper 時若觸發 fallback → 同時決定哪條路徑
   - 影響 server 後處理,**不影響 prompt**

3. **`sum_check.expected` 何時非 null?**
   - 目前定義:「卷面有印該頁總分」→ 例如標題列「(共 60 分)」
   - 但 W1 §2.2 強調「出版社不標頁分」 → 那 expected 永遠是 null?
   - 範例 5 卷頭印「滿分 100」是 page 層還是 round 層?
   - W4 跑 pivot-23-paper 觀察實際卷面後決定 prompt 內這條規則要不要鬆綁

4. **Q1 大題未標、Q1-1/Q1-2/Q1-3 各標 5 分(範例 1)時,prompt 要不要主動推 Q1=15?**
   - 目前 prompt **不主動推**(prompt 只抽不到的就標 missing)
   - server 後處理應該反向推 big_q = sum(sub_q)
   - W4 觀察若 server 後處理跑得順 → Sprint B 也讓 prompt 主動推

5. **checkbox 干擾選項配分歸屬未解(W4 Day 5 新增)**
   - 已知 case:pivot-23-paper Q3,big_q.publisher_points = 6,sub_q.publisher_points = null(走 c' 路徑,raw_text「每個答案 2 分」)
   - structure 有 1 sub_q 含 5 個 checkbox pos,但實際只 3 個正解
   - server 後處理會均分 6 ÷ 5 = 1.2 → 「最後吃餘數」變 1/1/1/1/2,跟「3 個正解該得分」對不上
   - Sprint A 暫不解的理由:牽涉 Pass 2(expected)跟 Pass 3(publisher_points)的整合,Sprint A interface 沒這個欄位
   - Sprint B 處理方向(候選,未定):
     * 候選 1:Pass 2 抽 expected 時標 `is_distractor: true`
     * 候選 2:Pass 3 schema 加 `pos_level_overrides` 欄位
     * 候選 3:藍圖建立後人工複核 pos 配分

6. **方案 D 上線後 bug 分類元規則(W4 Day 5 新增)**

   若塊 2 §5 sanity S5 或 S6 fail(W4 Day 5 新增的 sanity),先判斷 bug 類型:

   (A) **新 raw_text 變體**(白名單外的字眼)
       例:「每空格 X 分」「每個填空 X 分」「each X pts」
       處理:補 §2 (c') 白名單 + §3 加範例,規則架構不動
       Audit:postprocess_trace 應顯示 raw_text 字眼

   (B) **AI 判斷錯**(白名單內但走錯規則)
       例:raw_text 含「題」字但 AI 走 (c') / 含「格」字但 AI 走 (c)
       處理:§3 範例補強 / 規則措辭調整,規則架構不動
       Audit:Pass 3 raw 跟 sum_check.notes 對不上

   (C) **規則架構不夠用**(白名單覆蓋不到的新型 case)
       例:raw_text 是「(每題 3 分,共 15 分)」但 sub_q 內含多 pos
       →「題」字本該走 (c),但 sub_q 內 pos 數 ≠ 1,(c) 規則不適用
       處理:**停手寫新 retro(類比 W4_RETRO.md),不要硬塞新分支**,進入「列方案 + 拍板」流程
       Audit:S6 fail + sum_check.notes 顯示 AI 自己 flag 衝突

   **為什麼要這條元規則**:對齊 PROJECT_HISTORY §9 元教訓 — AI 容易在現有框架內 debug,使用者比較容易跳出框架重定義問題。此規則明示「該升級就升級」邊界。

---

## 7. [Day 5 TODO] 整合進 code 前要修的點

> 此節為 Day 5 W4-W5 跑完後預留。W4 跑 pivot-23-paper 觀察 prompt 實際表現後,把要修的點寫進這節。

### 7.1 W4 Day 5 已落地的修正(本文件 2026-05-27 更新)

對應 W4_RETRO.md 三個盲點,本文件已落地的修正(都在「文件 / prompt」層,**未動 server code**,動 code 留 Day 6+):

| 盲點 | 落地位置 | 方案選擇 |
|---|---|---|
| 盲點 1:Pass 3 prompt 對「每題 X 分」型態的階層歸屬規則不清 | §2 推理規則加「層級歸屬判斷指引」+ 新增規則 (c') + 規則優先序;§3.7 / §3.8 新增範例;§6 第 5 / 6 條新增 | 方案 D(規則 (c) + (c') 並存,白名單分「題」vs「格/答案/個」)|
| 盲點 2:§4.1 對「都有但 sum 不一致」沒設計處置 | 跨文件,落地在 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4 | 方案 B(big_q 反向覆寫 sub_q)|
| 盲點 3:塊 2 §5 S4 同義反覆 | 跨文件,落地在 Day 5 給 Claude Code 的 §5 新版 sanity checklist | S4 deprecated,新增 S5/S6(stop)/ S7(warning)|

### 7.2 將來翻案信號(對齊 §6 第 6 條 bug 分類元規則)

本次 Day 5 修正是「最佳推測」,將來實測若出現以下信號,代表該翻案:
- Pass 3 raw S5/S6 大量 fail,白名單外字眼頻繁出現 → 方案 D 不夠,可能要重新考慮方案 B(只標 big_q)或方案 C(允許 pos 層)
- §4.4 case 4 reconcile 失敗率 > 30%,或 big_q÷sub_q 數常非整數 → 方案 B(big_q 反向覆寫)不適合,翻案到方案 A(純停手)/ D(AI 仲裁)
- 實測 S5/S6 stop 過於頻繁阻塞工作流 → 翻案到 warning

---

*End of BLUEPRINT_PASS3_PROMPT.md*
