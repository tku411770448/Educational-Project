# Sprint C v0.4 Backlog — 候選整理 + NEW Workflow Feature Sketch

> **建立日期**:2026-06-09
> **來源**:`docs/SPRINT_C_DAY1_RESULTS.md` §9.1 + memory `project_b1grade_v04_workflow_feature.md` + user 2026-06-06 拍板紀律維持
> **目的**:整理 5 個 v0.4 spec 候選的觸發條件 + 各條 risk/reward + NEW workflow feature 設計 sketch
> **狀態**:🟡 backlog 階段(**不寫 code / 不改 v0.3 spec / 不開 v0.4 spec 主文檔**);等觸發條件滿足才動
> **對齊原則**:user 2026-06-06 拍板「v0.3 strict 紀律維持(不放寬 F4 / G9 / sorting cascade)」+「illegible → 學生重寫」NEW workflow 是 additive(不放寬 strict)+ B2 上線時做

---

## 1. 5 候選彙整表

| # | 候選 | 嚴格觸發條件 | Sprint C 進度 | 我的判定 |
|---|---|---|---|---|
| 1 | 無條件 sorting cascade fallback | 再現 1 次「假性正確」(code=correct + GT=incorrect + 0 hedge) | 0 / 1(Sprint C 3 次 FE 再現全 false negative,不算)| **不寫** |
| 2 | 二次獨立讀取 cross-validation | 累計 N 次 FE 後評估(N 未具體) | 5 / N | **不寫**(cost ×2) |
| 3 | G9 keyword context-sensitive | 累計 N 次 noise cluster | 1 cluster / N | **不寫**(違紀律維持) |
| 4 | 🆕 illegible → 學生重寫 + 塗改殘跡 workflow | B2 上線時做(已 surface) | ✅ 觸發條件滿足(B2 工作流還未啟動) | **寫 sketch(§3)** |
| 5 | Pass 4 prompt「字跡」descriptor 提醒 | v0.4 評估(無具體) | — | **不寫**(動 v0.3 prompt 違原則) |

詳細逐條分析見 SPRINT_C_DAY1_RESULTS.md §9.1。本檔 §2 補充 N 值定義 + 觸發時機;§3 重點放 NEW workflow sketch。

---

## 2. N 值定義 + 觸發時機(留 SPRINT_C_CLOSURE 時 user 拍)

當前 5 候選 N 值/觸發條件未定 — Sprint C 後續樣本擴充應決定:

| 候選 | 目前 evidence | 待定 N 值 | 決定時機 |
|---|---|---|---|
| 1 | 0 嚴格觸發(5 evidence 全 false negative / 巧合) | 1(spec §10 #19-2 已寫死) | 任何時候 +1 即動 |
| 2 | 5 累計(s2 1 嚴格 + 1 間接 + paper-38 3 再現) | **N = 10 ? 或 N = 1 嚴格**?待 user 拍 | SPRINT_C_CLOSURE 前定 |
| 3 | 1 noise cluster(paper-38 Q2-2-b cross-stu)| **N = 3 ?**(避免單 paper 偏差)| SPRINT_C_CLOSURE 前定 |
| 4 | 已滿足(strict 3 次塗改 + 5 cascade noise) | — | B2 工作流啟動時 |
| 5 | 跟候選 3 同源,**只在候選 3 動才考慮**;單獨不動 | — | 跟候選 3 連動 |

**對齊 KICKOFF §3.1 第 5 條**「±20% 誤差收尾所需後續驗證步驟」:N 值在 closure 前定 → Sprint C 結束時 4 指標誤差能落 ±20%。

---

## 3. NEW Workflow Feature 設計 Sketch 🎯

### 3.1 概念定位

> illegible / cascade / 塗改殘跡 → AI flag 觸發 → 系統通知學生「字跡不清楚 / 答案被塗改,請重寫第 X 題」→ 學生重寫 → 系統重跑 Pass 4 → 期望 needs_human 消失

**核心價值**:
1. **教學工具**:強迫學生養成工整書寫 + 單次定案習慣
2. **系統工具**:減少老師人工 review 的 needs_human 負擔
3. **保留 strict 紀律**:不放寬 F4 / G9 / sorting cascade(對齊 user 2026-06-06 拍板)

**為何不直接放寬 cascade 而走 workflow**:
- 放寬 cascade → AI 紀律失守 → 風險升回 v0.2 灌水
- workflow → cascade 觸發即正向利用(學生收到通知 = 教學)→ 系統+教學 雙贏

### 3.2 觸發條件(AI side)

該 pos 在 Pass 4 grading 結果含:
- `verdict = needs_human`
- `flagged_items.reason` ∈ {`illegible`, `transcription_uncertain`, `sorting_high_risk_swap`}

**例外:`image_marking_out_of_scope`(Q2-1-circle 圖標記題)— 設計就是旁路,不通知學生重寫**(學生圈了就圈了,不該重寫)。

### 3.3 系統流程

```
[AI Pass 4 grade]
   ↓ (含 needs_human + 非 img_bypass)
[Backend: 過濾 reason → 集成「需重寫 pos list」]
   ↓
[通知 channel: LINE / 簡訊 / App push]
   ↓ (學生收到「請重寫題 X」+ 原題截圖)
[學生重寫]
   ↓
[家長 / 老師重拍照片 → upload]
   ↓
[Backend: 重跑 Pass 4 同 blueprint, 新照片, attempt_number+1]
   ↓
[期望 needs_human 消失;若仍 needs_human → 第 N 次失敗後 fall back 老師批改]
```

### 3.4 落地組件(B2 上線時做)

| 組件 | 描述 | 工程量 |
|---|---|---|
| (a) 通知 channel | LINE / 簡訊 / App push 二擇一 | 中(需第三方 channel 整合)|
| (b) 學生重拍 flow | 既有 `BaselineUploadPage` 接 `regrade_attempt` flag | 小(擴 existing endpoint)|
| (c) 老師 dashboard | 顯示「N 個學生待重寫」+「M 個重寫已完成」 | 中(新 page + DB query)|
| (d) Re-grade API | 同 `baseline_test` row + 新 `attempt_number` | 小-中 |
| (e) DB schema | `assessments` 擴 `regrade_attempts[]` jsonb | 小(對齊 migration 009 jsonb 擴展原則)|

### 3.5 不在 sketch 範圍(B2 detailed design 才決)

- 通知頻率 / 重試上限(例:3 次 fail 後 fall back 老師批改?)
- 多學生同題的視覺化(老師批改 dashboard 排序?)
- 跨單元批改延後處理(重寫一題會延遲整單元 grading?)
- 重寫後 cost 加倍處理(TWD 2.57/卷 + retry = ?)
- 學生作弊防範(重寫換成正解?)
- 家長 / 老師代填爭議處理

### 3.6 跟 Sprint C Day 1+ 觀察對齊度

| Failure mode(Sprint C surface) | Workflow 適用? | 教學價值 |
|---|---|---|
| 🆕 塗改殘跡(strict 3 次)| ✅ 直接適用「答案被塗改不清,請重寫」| 強迫單次定案 |
| G9 hedge cascade noise(strict 5 次)| ✅ 適用「字跡不清楚,請重寫」 | 強迫工整書寫 |
| F4 illegible(v0.3 既有)| ✅ 適用(同 v0.3 既有 F4)| 同上 |
| Sorting cascade(Sprint C 沒新觸發)| ✅ 適用(排序題重寫)| 強迫單次定案 |
| **Finding E confident-misread(AI 沒 flag)** | ❌ **不適用**(AI 沒 flag 不觸發 workflow)| FE 殘缝靠候選 1/2 才能解 |

→ **5 個 failure mode 中 4 個 workflow 覆蓋**;**FE 殘缝是 workflow 無法 cover 的盲點**(這是為何候選 1/2 仍需保留在 backlog,不是 workflow 完全取代)。

---

## 4. 觸發條件監控清單(Sprint C 樣本擴充時觀察)

接下來 Sprint C 樣本擴充(s3 / 第 5 paper)時觀察:

| 候選 | 監控指標 | 累積觸發 | 觀察期 |
|---|---|---|---|
| 1 | 假性正確 case(code:correct + GT:incorrect + 0 hedge) | 0(嚴格觸發即動) | 持續 |
| 2 | FE 總數 | 5(N 待定;CLOSURE 前定) | 持續 |
| 3 | noise cluster(同 pos cross-stu hedge) | 1(N 待定)| 持續 |
| 4 | 塗改 + cascade 觸發頻率 | strict 3 + 5 = 8(已滿足) | B2 上線啟動 |
| 5 | 跟候選 3 連動 | — | — |

**SPRINT_C_CLOSURE.md** 寫時須對齊本清單,確認 4 指標誤差 ±20% 收得了。

---

## 5. References + Audit

- `docs/SPRINT_C_DAY1_RESULTS.md` §9.1(5 候選來源 + Finding 細項)
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` §10 / §11(v0.4 候選 + 退路)
- `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3 §0.3 / §2.3 / §7.2
- `docs/PROJECT_HISTORY.md` §10 #19 / §14 2026-06-06 + 2026-06-08~09 + 2026-06-09
- `docs/SPRINT_C_KICKOFF.md` §1.3(禁區)§3.1(收尾)§3.4(失敗 trigger)
- memory `project_b1grade_v04_workflow_feature.md`(2026-06-06 user surface)
- memory `project_b1grade_v03_safety_first.md`(Finding E 緩解非關閉)

---

*End of SPRINT_C_V04_BACKLOG.md(草稿;等樣本擴充後 N 值定 + B2 上線 workflow 落地才動;不寫 v0.4 spec 主文檔直到觸發條件滿足)*
