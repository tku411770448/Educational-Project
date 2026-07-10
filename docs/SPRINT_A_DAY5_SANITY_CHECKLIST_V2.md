# SPRINT A Day 5 — Pass 3 重跑 sanity v2 + checklist

> 建立日期:2026-05-27(Sprint A Day 5,W4 retro 三個盲點落地後)
> 對象:Claude Code(實作 / 跑 Pass 3 / dry-run server 後處理)
> 性質:**取代** Claude Code 過去用的塊 2 §5 sanity(S1-S4),**新增** S5/S6/S7,移除同義反覆 S4
> 配套文件:
> - `BLUEPRINT_PASS3_PROMPT.md` v2(W3 prompt §2 + §3 + §6 已更新)
> - `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4 v2(server 後處理 case 表已更新)
> - `W4_RETRO.md`(三個盲點原始觀察)
> - `SPRINT_A_DAY5_KICKOFF.md`(Day 5 範圍 + 禁區)

---

## 1. 本文件的位置

塊 2 §5 sanity 在過去版本是直接寫在 `postprocess_trace.md` 內(Claude Code 跑 Pass 3 後手動列 S1-S4)。**沒有獨立 docs/ 檔案**。W4 真實 run 揭露 S4 是同義反覆,本文件作為塊 2 §5 sanity 的**新版本**,後續 Claude Code 應該用本文件的 §3 取代 trace 內舊版 §5。

INTERFACE_CONTRACT §10.7 對應條目(過擬合 sanity check 新增條目)同步參照本文件。

---

## 2. 新版 §5 sanity 的設計依據

| sanity | 來源 | 性質 | 失敗時 |
|---|---|---|---|
| S1 | 舊版繼承 | 基本完整性 | stop |
| S2 | 舊版繼承 | audit trail 完整性 | stop |
| S3 | 舊版繼承 | 數值合理性 | stop |
| ~~S4~~ | 舊版,**移除** | 同義反覆(數學恆真) | — |
| **S5** | W4 Day 5 新增 | 全頁 big_q 加總對齊 | stop |
| **S6** | W4 Day 5 新增 | 單 big_q 內 sub_q sum 對齊 | stop |
| **S7** | W4 Day 5 新增 | AI 自己 sum_check 內部一致 | warning |

---

## 3. §5 過擬合 sanity check(新版,W4 Day 5 重寫)

> 本節**取代** Claude Code 過去在 `postprocess_trace.md` 寫的塊 2 §5。
> 通過 §4 全部步驟(case 1-4 路徑、沒觸發 §4.4.5 fallback)才跑這段。

### 3.1 既有 sanity(舊版繼承,微調)

- [ ] **S1** `derived_page_points > 0`
   - 數學定義:server 後處理算出的全頁總分
   - 為何要查:= 0 → server 後處理沒跑完或全 0 配分,bug
   - 失敗時:**stop**,寫進 postprocess_trace

- [ ] **S2** 每個 `pos.points_source` 非 null
   - 數學定義:對每個 pos,points_source ∈ {"publisher_explicit", "publisher_derived", "server_reconciled", "fallback_evenly", "fallback_remainder"}
   - 為何要查:null → 後處理漏了某個 pos,audit trail 不完整
   - 失敗時:**stop**

- [ ] **S3** 每個 `pos.points` 是非負整數
   - 數學定義:對每個 pos,pos.points ∈ ℤ 且 ≥ 0
   - 為何要查:浮點 → 「最後一個吃餘數」邏輯沒落地,負數 → bug
   - 失敗時:**stop**

- [ ] ~~**S4** sum(pos.points) === derived_page_points~~ **DEPRECATED(W4 Day 5 移除)**
   - 移除原因:derived_page_points 的**定義**就是 sum(pos.points),S4 等於檢查「sum === sum」,數學恆真,擋不了任何錯誤
   - W4 真實 case 驗證:S4 ✓ 但實際有 16 分落差(sum_big_q=36, derived=20)→ S4 漏接
   - 不要再加回去

### 3.2 新增 sanity(W4 Day 5)

- [ ] **S5** `sum(big_q.publisher_points for big_q in blueprint.structure.big_questions) === derived_page_points`
   - 數學定義:全頁 **big_q.publisher_points 加總**(上游,AI 抽的)vs **derived_page_points**(下游,server 算的)
   - 為何不同義反覆:big_q.publisher_points 是 AI 抽的 / case 2 反向推的(上游),derived_page_points 是 server 跑完 case 1-4 + 下放 pos 後算 sum(pos.points) 得到的(下游)。若 §4.4 case 4 reconcile 失敗、case 5/6/7 漏抓、或下放邏輯有 bug,兩者會不一致
   - W4 真實 case 應該結果:**fail**(36 ≠ 20),抓得到舊設計漏洞 ✓
   - 失敗時:**stop**,寫進 postprocess_trace
   - 例外:若 §4.4 觸發 case 4 且全部 reconcile 成功,S5 應該 pass(big_q sum 沒變,pos 加總對齊覆寫後的 sub_q)

- [ ] **S6** 對每個 big_q,`sum(sq.publisher_points for sq in big_q.sub_questions) === big_q.publisher_points`
   - **前提**:big_q.publisher_points 非 null **且** 所有 sq.publisher_points 非 null
   - 若 sub_q 全 null(走 case 1 跨層下放) → **跳過 S6**(無 sub_q 可加總)
   - 若 big_q 為 null → **跳過 S6**
   - 數學定義:單 big_q 內,sub_q 加總對齊 big_q
   - 為何要查:case 4 reconcile 後 sub_q 應該被覆寫成均分;若 S6 fail 代表 reconcile 沒跑 / 跑錯
   - W4 真實 case 應該結果(塊 A 改完 c' 後跑):**全部 SKIPPED**(sub_q 全 null)。
   - W4 case 若未改設計直接跑舊邏輯:**Q1/Q2/Q4 fail**,抓得到舊設計漏洞 ✓
   - 失敗時:**stop**

- [ ] **S7** 若 Pass 3 raw `sum_check.sum` 非 null,`sum_check.sum === sum(big_q.publisher_points)`
   - 數學定義:AI 自己在 raw 內宣稱的加總 vs structure 內 big_q.publisher_points 加總
   - 為何要查:AI 內部一致性 audit;若 AI 自己 sum_check.sum 跟它自己抽的 big_q 加總對不上,代表 AI 有內部矛盾
   - W4 真實 case 應該結果:**pass**(36 === 36,AI 自洽)
   - 失敗時:**warning**(寫進 postprocess_trace,不停手)
   - 為何 warning 不 stop:S7 fail 只代表 AI 內部矛盾,但 §4.4 case 4 reconcile 已經處理過 sum 問題,S7 只是 audit 用

### 3.3 sanity 失敗時的 trace 寫法

postprocess_trace.md 在 §5 段落應該明寫:

```
### §5 過擬合 sanity check(Day 5 v2)

- S1 derived_page_points > 0:PASS / FAIL
   (若 FAIL,寫明 derived_page_points = X)
- S2 pos.points_source 非 null:PASS / FAIL
   (若 FAIL,列出哪些 pos points_source 為 null)
- S3 pos.points 非負整數:PASS / FAIL
   (若 FAIL,列出哪些 pos points 不合法)
- S5 sum(big_q.publisher_points) === derived_page_points:PASS / FAIL
   (若 FAIL,寫明 sum(big_q)=X, derived=Y, 差 |X-Y|)
- S6 每 big_q sub_q sum === big_q.publisher_points:PASS / FAIL / SKIPPED
   (若 FAIL,列出哪些 big_q fail,各 sub_q sum vs big_q.publisher_points)
   (若 SKIPPED,寫明跳過原因:「sub_q 全 null,case 1 跨層下放」)
- S7 sum_check.sum === sum(big_q.publisher_points):PASS / FAIL / SKIPPED
   (若 sum_check.sum 為 null 則 SKIPPED;若 FAIL 為 warning,不 stop)
```

### 3.4 設計推測標註(將來 bug 回頭看用)

S5/S6 設 stop、S7 設 warning 是 Sprint A Day 5 最佳推測。
若實測 S5/S6 stop 過於頻繁(例如 case 4 reconcile 失敗率高)→ 翻案考慮 warning。
若 S7 fail 頻繁(AI 內部矛盾常出現)→ 可能要升 stop。

### 3.5 觀察性 log(不擋路徑)

§3.1 ~ §3.3 的 S1-S7 是「該過 / 沒過要處理」的硬條件。本節 §3.5 是純記錄性質,**不擋 case A 路徑、不擋藍圖建立**,目的是讓 Sprint B 撈債時有資料(對齊 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4.9 描述的 positional bias 已知限制)。

#### L1 — 非整除均分記錄

跑完 §4.4 case 1-4 / `_distribute_sub_q_to_pos` 後,對每個觸發均分的計算單位記錄 `per_X`:

**case 1(跨層下放,§4.4.1)**:
對每個走 case 1 的 big_q,計算 `per_pos = big_q.publisher_points / total_pos`,total_pos = 該 big_q 下所有 pos 數加總。

**case 2/3/4 + `_distribute_sub_q_to_pos`**:
對每個 sub_q,計算 `per_pos = sub_q.publisher_points / len(sub_q.answer_positions)`。

**寫 log 規則**:
- 若 `per_pos` 是整數 → **不 log**(均分對齊真實,無歧義)
- 若 `per_pos` 不是整數 → log 一筆結構化記錄到 postprocess_trace 的 §3.5 段落:

```jsonc
{
  "event": "uneven_per_pos",
  "scope": "big_q" | "sub_q",
  "scope_id": "Q2" | "Q2-1",
  "per_pos": 1.5
}
```

設計選擇:只保留 4 個欄位(event / scope / scope_id / per_pos)。`pos_count` 跟 `scope_points` 從 blueprint structure 撈得到,`is_uneven` 從 per_pos 非整數推得,`computed_pos_points` 從 §4.4 演算法重算得到 — 都不放進 log,避免冗餘。

`event` 欄位固定 `"uneven_per_pos"` 方便 Sprint B 用 `grep` 撈所有非整除 case。

#### L1 失敗時的處置

L1 **不會 fail**,它只記錄。S1-S7 流程不受 L1 影響。

#### L1 在 W4 pivot-23-paper 預期觸發

W4 重跑後(假設 §4.4 case 1 跨層下放邏輯已對齊新版設計,即 `pass3_postprocess.mjs` Day 6+ 更新後),L1 預期記錄:

| scope | scope_id | scope_points | pos_count | per_pos | is_uneven |
|---|---|---|---|---|---|
| big_q | Q1 | 14 | 7 | 2.0 | false → 不 log |
| big_q | Q2 | 6 | 4 | 1.5 | **true → log** |
| big_q | Q3 | 6 | 5 | 1.2 | **true → log** |
| big_q | Q4 | 10 | 8 | 1.25 | **true → log** |

預期記錄 3 筆 uneven。Sprint B 撈債時用 `grep '"event": "uneven_per_pos"' postprocess_trace.md` 就能找到所有受 positional bias 缺陷影響的 case。

**注意**:Day 5 dry-run 階段(§4.4 Step 3),現有 `pass3_postprocess.mjs` 尚未對齊新版 §4.4,case 1 跨層下放不存在 → L1 觸發點可能落在 `_distribute_sub_q_to_pos`(sub_q 層)而不是 case 1(big_q 層)。Claude Code 跑 dry-run 報告時應如實標註 L1 在現有 code 內的觸發層級。

#### L1 落地責任

- **Sprint A Day 5**:本 §3.5 只定義 log 規格,**不要求 Claude Code 在本次 dry-run 實作 L1**(現有 code 沒有 L1 機制)。Claude Code 跑 §4.5 Step 4 sanity 時,可在 trace 報告手動補一個 §3.5 段落,**手算**列出每個 sub_q 的 per_pos 是否整除,作為 Sprint B 落地前的 baseline 資料
- **Sprint B**:把 L1 機制寫進 `pass3_postprocess.mjs`,正式做為觀察性 log

#### L1 翻案信號

實測累積一定樣本量(Sprint B 規模化跑過足夠藍圖)後,看 L1 uneven 觸發占比決定 Sprint B 該不該修 positional bias:
- uneven 占比低 → 影響面有限,Sprint B 可降此缺陷優先序
- uneven 占多數 → Sprint B 必修

具體閾值留待實測決定,本 §3.5 不預設數字。

---

## 4. Pass 3 重跑 checklist(給 Claude Code)

### 4.1 前置條件

- ✅ Pass 3 raw 兩份 `docs/sprint_a_day4_w4_results/pass3_raw.json` + `pass3_raw_retry.json` **不動**(audit baseline,對齊 SPRINT_A_DAY5_KICKOFF §13)
- ✅ Day 5 重寫的 3 份檔案已 locally 更新:
  - `docs/BLUEPRINT_PASS3_PROMPT.md`(§2 + §3 + §6 + §7 已更新)
  - `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md`(§4.4 已重寫)
  - 本文件(`SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md`,§3 取代舊塊 2 §5)
- ✅ `server/pass3_postprocess.mjs` **本次不動**(留 Day 6+,對齊 SPRINT_A_DAY5_KICKOFF §11「不做的」)
- ✅ pivot-23-paper DB 內 `structure` **不動**

### 4.2 Step 1:重跑 Pass 3(用新版 W3 prompt)

對 pivot-23-paper 空白卷重跑 Pass 3,使用新版 `BLUEPRINT_PASS3_PROMPT.md` §2 + §3。

輸出存到 `docs/sprint_a_day5_results/pass3_raw_v2.json`。
(若 multi-turn retry 觸發,retry 結果存到 `pass3_raw_v2_retry.json`,兩份都保留)

### 4.3 Step 2:驗證 Pass 3 raw 結構

對 `pass3_raw_v2.json` 檢查:

- [ ] Q1 raw_text 含「格」字 → AI 走 §2 (c') 嗎?
  - 預期:Q1 big_q.publisher_points = 14, sub_q (Q1-1, Q1-2, Q1-3) 全 null
- [ ] Q2 raw_text 含「答案」字 → AI 走 §2 (c') 嗎?
  - 預期:Q2 big_q.publisher_points = 6, sub_q (Q2-1, Q2-2) 全 null
- [ ] Q3 raw_text 含「答案」字 → AI 走 §2 (c') 嗎?
  - 預期:Q3 big_q.publisher_points = 6, sub_q (Q3-1) 全 null
- [ ] Q4 raw_text 含「答案」字 → AI 走 §2 (c') 嗎?
  - 預期:Q4 big_q.publisher_points = 10, sub_q (Q4-1, Q4-2) 全 null
- [ ] sum_check.sum = 36(big_q 加總 14+6+6+10)
- [ ] sum_check.notes 含「pos 層配分,sub_q 留 null 待 server 下放」自我宣告(對齊 W3 prompt §2 (c') 強制註記要求)

若任一不符,**停手,把不符項目 inline 列出來給使用者看,不要自己改 prompt**。

### 4.4 Step 3:dry-run server 後處理(不實際寫 DB)

把 `pass3_raw_v2.json` 餵給 `pass3_postprocess.mjs`(**現有版本**,**不動 code**),dry-run 模式輸出到 `docs/sprint_a_day5_results/structure_after_pass3_v2_dryrun.json`,**不 UPDATE DB**。

⚠️ **重要警示**:現有 postprocess code 還沒對齊 Day 5 §4.4 重寫(case 表 / case 4 reconcile / case 1 跨層下放)。Day 5 不動 code。但你要在 dry-run 報告 inline 標註:

```
⚠️ 當前 postprocess 邏輯尚未對齊 Day 5 §4.4 重寫,以下結果為「舊 code + 新 prompt」的 hybrid:
- case 1「big_q 有 + sub_q 全 null → 跨層下放到 pos」分支:現有 code <存在 / 不存在>
- case 4「都有 + sum 不一致 → big_q 反向覆寫」分支:現有 code 不存在 → 走舊「都有 → 不動」路徑
- 預期 derived_page_points 算出來會跟 §4.4 重寫後的不同
```

Claude Code 應該如實報告現有 code 在 case 1 / case 4 的實際行為。

### 4.5 Step 4:跑 §5 新版 sanity(手動 / 用 §3 條目)

對 `structure_after_pass3_v2_dryrun.json` 跑本文件 §3 全部 sanity,結果存進 `docs/sprint_a_day5_results/sanity_report_v2.md`。

預期結果(若 W3 prompt c' 觸發成功 + 現有 code 不支援 case 1 跨層下放):
- S1: 視 dry-run 結果而定(可能 0 / 可能某個非預期值)
- S2: 視 dry-run 結果而定
- S3: 視 dry-run 結果而定
- S5: **很可能 FAIL**(sum(big_q)=36, derived=?,差?)— 這是預期的,Day 5 不動 code
- S6: SKIPPED(sub_q 全 null)
- S7: 應該 PASS(AI 自己 sum_check.sum=36 對齊 sum(big_q)=36)

若 S5 FAIL,**不要驚慌**,這正是 Day 5 修設計但不動 code 的預期狀態。Day 6+ 動 code 後再跑一次本 sanity 才會全 PASS。

### 4.6 Step 5:diff 報告

對比舊 Pass 3 raw(`pass3_raw.json`)跟新 Pass 3 raw(`pass3_raw_v2.json`):
- 差異在哪幾個 interpreted_points entry?
- AI 有沒有按新 §2 (c') 走?(關鍵看 sub_q 是否變 null)
- 有沒有意外的 regression(原本走對的 case 變走錯)?
- sum_check.notes 是否含 c' 路徑自我宣告?

存 `docs/sprint_a_day5_results/diff_report_v2.md`。

### 4.7 Step 6:停手等使用者裁決

把以下 4 個檔案路徑 inline 列給使用者:
- `docs/sprint_a_day5_results/pass3_raw_v2.json`(以及 retry 版本,若有)
- `docs/sprint_a_day5_results/structure_after_pass3_v2_dryrun.json`
- `docs/sprint_a_day5_results/sanity_report_v2.md`
- `docs/sprint_a_day5_results/diff_report_v2.md`

**不要自己判斷成敗,不要建議下一步,不要動 server code,不要 UPDATE DB**。

---

## 5. 禁區提醒(對齊 SPRINT_A_DAY5_KICKOFF.md §8)

- ❌ 不動 `server/lib/grading-prompt.js`(v1)
- ❌ 不動 `server/index.js autoAssignPoints`
- ❌ 不動 `pass3_postprocess.mjs`(Day 5 範圍只動設計文件 + prompt)
- ❌ 不 UPDATE pivot-23-paper DB structure
- ❌ 不重新討論已鎖定的決策 #1-#19
- ❌ 不修改 `pass3_raw.json` / `pass3_raw_retry.json`(audit baseline)

---

## 6. 元行為禁令(對齊 sprint-handoff-protocol-SKILL.md)

- 不計算對話 turn 數
- 不 flag 使用者體力訊號
- 不提「對話很長 / 你應該很累 / 今天先到此」這類體貼語
- 不替使用者決定何時收尾對話
- 不在訊息結尾附加任何體力 / 時間 / 收尾建議

【保留例外】觀察到具體技術跡象(context 飽和、重複問同問題、引用舊版文件、tool output 截斷)時,直接陳述技術事實本身,不包裝成體力訊號。

---

## 7. 開放問題 / Day 6+ 處理

| 項目 | 處理時機 | 備註 |
|---|---|---|
| 動 `pass3_postprocess.mjs` 對齊 §4.4 case 表 | Day 6+ | 含 case 1 跨層下放 + case 4 reconcile |
| 加 `publisher_points_source = "server_reconciled"` 進 INTERFACE_CONTRACT §10.6 enum | Day 6+ | 配合 case 4 落地 |
| 重跑 Pass 3 + 全 sanity 通過後 UPDATE pivot-23-paper DB structure | Day 6+ 所有上述都完成才動 | 對齊 SPRINT_A_DAY5_KICKOFF §13 |
| Q3 干擾選項 pos 配分歸屬未解 | Sprint B | 對齊 BLUEPRINT_PASS3_PROMPT §6 第 5 條 |
| 方案 D / 方案 B 翻案信號監測 | Sprint B 起常態化 | 對齊 BLUEPRINT_PASS3_PROMPT §6 第 6 條 + §4.4.8 |

---

*End of SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md*
