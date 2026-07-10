# Patch 2:SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md §3.5 新增

**插入位置**:在 §3.4「設計推測標註」段落結尾之後(現有 line 115 之後)、§3 章節結尾分隔線「---」之前(現有 line 117 之前)。

**動作**:純新增,不取代任何現有內容。

**改動類型**:文字 + 觀察性 log 定義,**不擋 case A 路徑、不影響 S1-S7 sanity 流程**。

---

## 要插入的段落(直接 paste,從 `### 3.5` 開始到 `---` 之前停)

```markdown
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
```

---

## paste 完後的章節結構

```
### 3.1 既有 sanity(舊版繼承,微調)
### 3.2 新增 sanity(W4 Day 5)
### 3.3 sanity 失敗時的 trace 寫法
### 3.4 設計推測標註(將來 bug 回頭看用)
### 3.5 觀察性 log(不擋路徑)  ← 新增
        L1 — 非整除均分記錄
        L1 失敗時的處置
        L1 在 W4 pivot-23-paper 預期觸發
        L1 落地責任
        L1 翻案信號
---
## 4. Pass 3 重跑 checklist(給 Claude Code)
```

---

## 對 §4 重跑 checklist 的小連動

§4.5 Step 4(line 170-182)的「跑 §5 新版 sanity」實際對應到本文件 §3 sanity。**§4.5 不需要改文字內容**(因為 §3.5 是觀察性的、不擋路徑),但 Claude Code 跑 Step 4 時應在 `sanity_report_v2.md` 結尾**自願**補一個 §3.5 段落,手算列出 W4 重跑後的 uneven 情況(對齊本 patch §3.5「L1 落地責任」段)。

如果你想讓 §4.5 明文規範這個 Claude Code 動作,我可以再寫一份 Patch 3 微調 §4.5 Step 4 的描述。但建議**不要**改 §4.5 — 理由:
- §3.5 已經明文說「Day 5 不要求實作 L1」+「Claude Code 可在 trace 報告手動補」,這已足夠引導
- 改 §4.5 容易使 Claude Code 誤以為 L1 是必做項,反而拖累重跑速度
- §4.5「步驟 6 停手等使用者裁決」夠寬,Claude Code 若決定不補 §3.5 手算 baseline,你看到後再裁決也來得及

→ **建議不寫 Patch 3**,Patch 1+2 收尾。

---

*End of Patch 2*
