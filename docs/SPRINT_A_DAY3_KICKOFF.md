# Sprint A Day 3 開工盤點:整合測試合流日

> **建立日期**:2026-05-26
> **狀態**:🟢 Day 3 開工文件,Day 2 commit `4ad9383` 已 push origin/main
> **前置文件**:`SPRINT_A_KICKOFF.md` §2.4 / §4 / §5.3、`PROMPT_V2_DRAFT.md` §9、`SPRINT_A_INTERFACE_CONTRACT.md` §5
> **接手對象**:主要是 Claude Code(實作);web Claude 負責盤點與 sanity check

---

## 0. 一句話總覽

Day 3 是 Stream A(藍圖系統 / pipeline 改造)與 Stream B(prompt v2 草稿)的**合流日**。今天做兩件事:**A-3 整合**(把 PROMPT_V2_DRAFT §2 文字 + §9 兩個必修點 → `server/lib/grading-prompt-v2.js`)+ **A-4 第一份整合測試**(跑 pivot-02 全對版本,看 #24 #25 是否消失的徵兆)。

---

## 1. Day 3 之前的狀態

### 1.1 已完成(Day 1 + Day 2,commit 至 `4ad9383`)

依 SPRINT_A_KICKOFF.md §2.4 的分工:

| Stream | Day 1 | Day 2 |
|---|---|---|
| **A(藍圖系統)** | 建 `blueprints` 表 + `baseline_tests.blueprint_id` FK + 第 1 份藍圖 pivot-02 落地 | 批改 pipeline 改造(從藍圖讀標準答案的 dispatch 邏輯) |
| **B(prompt v2)** | 草稿 Phase 1 + Phase 3 兩段 | prompt v2 草稿完成(`PROMPT_V2_DRAFT.md`) |

### 1.2 Day 3 開機第一動作(Claude Code 必做)

```bash
git log --oneline -10
git status
git branch --show-current
```

**驗證 `4ad9383` 範圍**:Day 2 commit 應該同時包含:
- A-2 pipeline 改造(`server/index.js` 加 `blueprint_id` dispatch 邏輯)
- B 完成的 `PROMPT_V2_DRAFT.md`(在 repo `docs/` 內,沒進 `server/lib/`)

如果 `4ad9383` 只有單邊(只有 A 或只有 B),**停下來告訴使用者**,Day 3 推進方式要重議。

---

## 2. Day 3 必做(A-3 + A-4)

### 2.1 A-3:prompt v2 整合進 `server/lib/grading-prompt-v2.js`

**順序不可顛倒**:

#### Step 2.1.1 — 先修 PROMPT_V2_DRAFT §9.1(reasoning vs feedback 分工)

在 `PROMPT_V2_DRAFT.md §2` prompt 文字「批改原則」段補一條:

> reasoning 跟 feedback **不可直接複製**;feedback 必須轉成學生友善措辭。

加 prompt 內三個範例:

| 情況 | `reasoning`(給開發者) | `feedback`(給學生) |
|---|---|---|
| 字跡無法辨識 | `"字跡無法辨識"` | `"這格再寫清楚一點老師才看得清楚"` |
| 印刷字干擾(AI 內部錯誤) | `"AI 抽到印刷數字 5 而非學生填寫的位置"` | `""`(AI 內部失誤不該讓學生看到) |
| 學生答錯(正常 case) | `"學生筆跡 7,標準答案 8,不符"` | `"答案是 8,你寫 7"` |

#### Step 2.1.2 — 再修 PROMPT_V2_DRAFT §9.2(points_earned 餘數公式)

把 §2 內「`points_possible = 100/總 pos 數,四捨五入`」改成:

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

補 N=19 範例(前 18 × 5 + 最後 1 × 10 = 100)進 prompt 內。

**這不違反鎖定決策 #16**(production 點數公式) — §9.2 修的是 `result.questions[].points_earned`(UI 顯示),不是 `game_points`(production 點數系統)。Commit message 要寫清楚。

#### Step 2.1.3 — 才能整合進 code

新建 `server/lib/grading-prompt-v2.js`(**不改 v1 的 `grading-prompt.js`**),包含:

- `GRADING_PROMPT_V2_TEXT`:從 PROMPT_V2_DRAFT §2 複製,含 §9.1 §9.2 修正後的版本
- `buildGradingMessagesV2(imageBase64, imageMediaType, blueprint)`:對齊 §3 的虛擬碼
- ~~`parseGradingResponseV2(rawText)`:沿用 v1 的剝 markdown wrapper 防呆~~ **修正(2026-05-26)**:直接 `import { parseGradingResponse } from './grading-prompt.js'` 復用 v1,**不另建 V2 版本**(v1/v2 輸出 JSON 結構不同但 markdown wrapper 剝除邏輯相同 — `parseGradingResponse` 是定位第一個 `{` 的純解析,跟 schema 版本無關)。**計劃文字錯,code 已是 import 復用形式;不要回頭改 code**
- `validateV2Output(testId, result, blueprint)`:對齊 INTERFACE_CONTRACT §4.3 retry 條件,**且新增 §9.2 的 `sum(points_earned) === score` 檢查**

Model 設定沿用 v1:`claude-sonnet-4-6` / `max_tokens=8192` / `temperature=0`。

#### Step 2.1.4 — diff 給使用者看才 commit

對齊 SPRINT_A_KICKOFF.md §7.7 「D1.End diff 給使用者看,確認後才考慮 commit」的慣例。Day 3 不破例。

---

### 2.2 A-4:第 1 份整合測試(pivot-02 全對版本)

#### Step 2.2.1 — 跑 1 份就好

**不要 Day 3 連跑 2 份**。Day 5 才跑第 2 份(錯答版本)做 regression。

成本估算:1 份 baseline ≈ 1 次 API call ≈ NT$0.19,Day 3 整天若 retry 1-2 次也不會破 NT$5,**不需要單獨向使用者確認**。

#### Step 2.2.2 — 看的是徵兆,不是數字

**真正要看的訊號**(這幾個對齊 #24 #25 修好的物理前提):

| 看點 | 觸發狀態 | 解讀 |
|---|---|---|
| `phase_1_structure.matches_blueprint == true` | ✅ | 拆題對齊藍圖,#25 修好的徵兆 |
| 每個 `phase_3_judgments[i].expected_answer` 都有非空值 | ✅ | AI 真的有複述標準答案,#24 修好的徵兆 |
| `phase_3_judgments.length === blueprint.totals.answer_positions` | ✅ | 沒漏 pos_id,#21 #23 修好的徵兆 |
| validateV2Output retry 計數 == 0 | ✅ | prompt v2 第一發就吐合規格式 |
| `sum(points_earned) === score === 100`(全對版本) | ✅ | §9.2 餘數公式生效 |
| validateV2Output 第 5 條 points_sum_mismatch 觸發次數 == 0 | ✅ | §9.2 餘數公式生效 |

**不要看的訊號**(會誤導):
- 逐題一致率 — 全對樣本本來就高,Day 3 一份不能下結論
- 抽取完整率 — 同上
- 總成本 — Day 3 不是成本驗收日

#### Step 2.2.3 — Day 3 結尾的允許結論

✅ 允許:「#24 #25 修好的徵兆出現」
❌ 不允許:「#24 #25 已經修好」(要等 Day 5 錯答版本 regression)

---

## 3. 不要做的事(對齊 §1.3 禁區)

| 不要 | 為什麼 |
|---|---|
| 改 `server/lib/grading-prompt.js`(v1) | v1 不上 production(鎖定 #17),Sprint A 不修 v1,只並存 v2 |
| 改 `/api/upload` / `homework_status` | 正式系統,Sprint A 完全隔離 |
| 改 `baseline_tests` 主 schema | 只能擴 jsonb(對齊 SPRINT_0_FINAL_PIVOT §5.3 任務 5) |
| Day 3 順手跑第 2 份(錯答版本) | Day 5 工作,Day 4 留迭代 |
| Day 3 順手修其他 mode(#1, #4, #21, #22, #23) | 鎖定範圍外,引入會讓 Sprint A 拉長 |
| 看到 v1 邏輯「不太對」就順手改 | v1 結構性失效已知,Sprint A 不修 |
| Day 3 連跑 5+ 次去 debug 燒預算 | 第 1 次失敗 → 停下來改 prompt 文字,不要連續燒 |
| 因為 Day 3 一份結果好看,直接下「#24 修好」結論 | Day 3 結束只能說「徵兆出現」 |

---

## 4. 受影響的鎖定決策(Boot Sequence Step 4)

| 編號 | 鎖定內容 | Day 3 怎麼對齊 |
|---|---|---|
| #13 | 雙指標並列(逐題一致率 + 抽取完整率) | A-4 看報表時兩個都要看 |
| #16 | 點數公式「對題數 / 總題數 × base_points」 | §9.2 修正的是 UI 顯示 `points_earned`,不是 production 點數;commit message 要分清楚 |
| #17 | v1 prompt 不上 production | 不要動 v1,v2 並存而非取代 |
| #18 | 藍圖 + prompt 強耦合 | A-4 整合測試就是驗這條 |
| #19 | Failure mode 編號至 #25(#26 候選) | A-4 跑出新東西也不要急著定義 mode,要 2 份對抗式樣本重複觸發 |

---

## 5. Day 3 推進順序(時程估算)

```
D3.0   ~10 min   Claude Code 開機 boot:git log/status,確認 4ad9383 範圍
D3.1   ~20 min   PROMPT_V2_DRAFT §9.1 修正(reasoning vs feedback 分工)
D3.2   ~20 min   PROMPT_V2_DRAFT §9.2 修正(points 餘數公式)
D3.3   ~60 min   A-3 整合:新建 server/lib/grading-prompt-v2.js
                  - GRADING_PROMPT_V2_TEXT(含 §9.1 §9.2 修正版)
                  - buildGradingMessagesV2()
                  - ~~parseGradingResponseV2()~~ → `import { parseGradingResponse } from './grading-prompt.js'` 復用 v1(見 §2.1.3 修正)
                  - validateV2Output()(對齊 INTERFACE_CONTRACT §4.3 + §9.2 sum check)
D3.4   ~5 min    diff 給使用者看才 commit
D3.5   ~15 min   A-4 跑第 1 份 baseline(pivot-02 全對版本)
                  - 看 phase_1.matches_blueprint
                  - 看每個 phase_3_judgments[i].expected_answer
                  - 看 validateV2Output retry 計數
                  - 看 sum(points_earned) === 100
                  - 看 validateV2Output 第 5 條 points_sum_mismatch 觸發次數 == 0
D3.6   ~15 min   結果寫進對話 / SPRINT_A_DAY3_RESULTS.md(若需要)
                  允許結論:「修好的徵兆出現」;禁:「#24 #25 已修好」
```

**Day 3 總工時估算**:約 2-2.5 小時。

---

## 6. Day 4-5 預告(Day 3 不做,只是 Claude Code 不要誤入)

- **Day 4**:依 Day 3 結果**迭代 prompt v2** 或微調藍圖格式。若 Day 3 全綠 → Day 4 可提前準備第 2 份 baseline 樣本。
- **Day 5**:跑第 2 份(錯答版本)做 regression。**真正驗收 #24 #25 修好的就是 Day 5 那次跑**,Day 3 只是徵兆。
- **Day 6-7**:緩衝 / 寫 SPRINT_A_CLOSURE.md。

---

## 7. 元教訓 self-check(對齊 KICKOFF §6 四問)

Day 3 開工前 Claude Code 應該過一遍:

1. **「我做的這步,production 會擴展不出去嗎?」**
   → A-3 加 `grading-prompt-v2.js` 是新檔、`blueprint_id` 是 nullable FK、v1/v2 並存 — Sprint B 接手不需回頭。✅

2. **「我做的好壞什麼時候能驗證?」**
   → Day 3 跑完 A-4 立刻能看 #24 #25 徵兆,驗證迴圈短。✅

3. **「我量的指標會被隱形現象騙過嗎?」**
   → ⚠️ **會**。全對樣本逐題一致率本來就高,不要被「一致率 90%+」騙了。Day 3 看的是 `expected_answer` 非空 + `matches_blueprint=true`,不是逐題一致率數字。

4. **「我預設的工作流本身有錯嗎?」**
   → ⚠️ 「pivot-02 全對版本一份就能驗 #24 修好」是個假設。Day 3 結尾不要下「#24 修好了」的結論,只能下「修好的徵兆出現了」。

---

## 8. 給 web Claude / Cowork 的入場守則

### 8.1 web Claude

- Day 3 主體在 Claude Code,web Claude 負責:盤點(本文件)+ Day 3 結束時的 sanity check(看 Claude Code 報出來的 A-4 結果有沒有騙人)
- 不要試圖直接寫 `grading-prompt-v2.js`(那是 Claude Code 工作)
- 不要在 Day 3 提議新的設計變更(Sprint A 不擴範圍)

### 8.2 Cowork

- Day 3 沒有 Cowork 的事(KICKOFF §5.2 的 UI 補修可順手做,但不擋 Day 3 主線)
- 如果使用者問,引導到 KICKOFF §5.2 「不擋主線的 UI 補修」清單

---

## 9. Day 3 結束的下一步

完成 D3.0-D3.6 後,跟使用者報告:

> "Day 3 已完成。A-3 整合 commit hash [X]。A-4 第 1 份整合測試結果:
> - phase_1.matches_blueprint: [✅/❌]
> - expected_answer 全部非空: [✅/❌]
> - validateV2Output retry 計數: [N]
> - sum(points_earned) === 100: [✅/❌]
> - validateV2Output 條件 5 觸發次數: [N]
>
> 結論:[修好的徵兆出現 / 部分徵兆出現,Day 4 需迭代某段 / 徵兆沒出現,要回頭檢查 prompt 結構]。
>
> 下一步:你回覆「進 Day 4」我就開始迭代;或回覆「先停,我要看一下」我就停。"

---

*End of SPRINT_A_DAY3_KICKOFF.md*
