# Sprint A Day 3 整合測試結果

> **建立日期**:2026-05-26
> **狀態**:🟡 Day 3 收工。5/6 看點通過(對齊 SPRINT_A_DAY3_KICKOFF.md §2.2.3「修好的徵兆出現」允許結論);§9.2 點數餘數公式方案有結構性問題,Day 4 重新設計
> **前置文件**:`SPRINT_A_DAY3_KICKOFF.md` §2.2.2(看點清單)、§2.2.3(允許結論)
> **對應 commit**:同次收工 commit(見 git log)

---

## 0. 一句話總覽

Day 3 完成藍圖 DB schema 落地 + pivot-01 全對 baseline 跑 v2 兩次。**藍圖 + prompt v2 結構性運作正常**(#21 / #23 / #24 / #25 都觀察到「修好的徵兆出現」、v2 dispatch 正確、blueprint_snapshot 正確 seal);**但 §9.2 點數餘數公式方案連改兩次 prompt 文字均無效**,AI 一律全填 `points_possible=4`、sum=96 ≠ score=100。根因初步判斷:(1) 公式埋在 schema 區塊 comment 內,AI 視為裝飾忽略;(2) 把算分推給 AI 違反鎖定決策 #3。Day 4 開新對話重設計。

---

## 1. 6 個看點結果

| # | 看點 | 結果 | 證據 |
|---|---|---|---|
| 1 | #24 修好徵兆(expected_answer 填值) | ✅ | 24 個 `phase_3_judgments[i].expected_answer` 全部非空 |
| 2 | #25 修好徵兆 | ✅ | `phase_1_structure.matches_blueprint = true` |
| 3 | #21 / #23 修好徵兆 | ✅ | `phase3_count = 24` 對齊 `blueprint.totals.answer_positions = 24` |
| 4 | v2 dispatch 正確 | ✅ | `ai_prompt_version = v2`(server/index.js 依 blueprint_id NOT NULL 判斷,走 v2 path) |
| 5 | blueprint_snapshot 正確 seal | ✅ | `has_snapshot = true`(對齊 §4.3「動態 FK + 靜態 snapshot」雙軌設計) |
| 6 | §9.2 點數餘數公式 | ❌ | AI 全部填 `points_possible = 4`,sum = 24 × 4 = 96;但 `score = 100`,對不上;`validateV2Output` 條件 5 觸發 retry,retry 後仍同樣行為 |

**5/6 通過 — 對齊 SPRINT_A_DAY3_KICKOFF.md §2.2.3 允許結論「#24 #25 修好的徵兆出現」**(Day 3 結束允許下「徵兆出現」,不允許下「已修好」— 後者要等 Day 5 錯答版本 regression)。

---

## 2. §9.2 點數公式真實狀況

### 2.1 兩次 prompt 文字修補嘗試

| 嘗試 | 時機 | 內容 | 結果 |
|---|---|---|---|
| Diff B(早上 commit 0fb58d0)| Day 3 上午 | 在 schema 區塊 `result.questions[]` 上方插入「分數分配公式」comment(floor + remainder + N=19 範例)| AI 跑 1 次:全填 `points_possible = 4`、sum = 96 ≠ score = 100、條件 5 reject |
| Step 6.1(下午,已 reverse)| Day 3 下午 | 在 N=19 範例後追加 N=24 範例 + ⚠ 警告 + 錯誤示範(11 行,L213-223)| AI 重跑:**完全一樣的行為**,全填 4、sum=96 ≠ score=100 |

**兩次 AI 行為完全一致** — 連寫明錯誤示範「全部填 4 → sum = 96 → 對不上 → 會被 reject」的警告,AI 仍照同樣方式做。文字密度不是問題。

### 2.2 根因初步推測

**推測 1:prompt 結構錯誤(主要)**

§9.2 公式埋在「輸出格式」段的 `/* ... */` comment 內(`server/lib/grading-prompt-v2.js` L203-213,在 `"result": { "questions": [` 上方),**不在**「批改原則」段(L242-247,§9.1 reasoning vs feedback 規則所在地)。

- 「輸出格式說明」教 AI JSON 長什麼樣 → AI 把 comment 視為**裝飾**忽略
- 「批改原則」才是教 AI 怎麼做 → 公式根本不在這

連改兩次 prompt 文字都不生效 = 問題不在文字密度,在**結構位置**。對齊 SPRINT_A_KICKOFF.md §6 元教訓 Q4「我預設的工作流程本身有沒有可能是錯的?」— 公式從早上 Diff B 起就放錯位置,後續再加文字都救不回。

**推測 2:違反鎖定決策 #3(Sprint 0)**

鎖定決策 #3 寫明「配分由 server 端自動算(autoAssignPoints 系統)」。Sprint A 早上 Diff B 把算分任務推給 AI prompt,**方向上就錯**。不論 prompt 文字怎麼寫,讓 AI 做不該做的事本身就是 anti-pattern。

---

## 3. Day 4 重設計方向(initial proposal,Day 4 開新對話再敲定)

| 方案 | 內容 | 評估 |
|---|---|---|
| **A** | `points_earned` / `points_possible` / `score` 改由 **server 端後處理算**;prompt 只要 AI 填 `is_correct`(以及 expected_answer / reasoning / feedback)| 對齊鎖定決策 #3;勞動分工乾淨;Day 4 改 server/index.js + grading-prompt-v2.js prompt 文字 |
| **B** | 把 §9.2 公式從 schema 區塊 comment 搬到「批改原則」段或獨立 Phase 4 計分(維持 AI 算分)| 仍違反鎖定 #3;只解推測 1、沒解推測 2 |
| **C** | 其他(Day 4 開新對話討論)| — |

**Day 4 偏好**:走方案 A — 同時解推測 1 跟推測 2 + 對齊鎖定 #3。

---

## 4. KICKOFF §2.2.2 看點表 pending 紀錄

`SPRINT_A_DAY3_KICKOFF.md §2.2.2` 看點表:

- 第 1 / 2 / 3 條(matches_blueprint、expected_answer 非空、phase_3 長度)**通過** ✅
- 第 4 條(retry 計數 == 0)**因條件 5 觸發而 retry 1 次** → 嚴格說 fail,跟第 5/6 條同根因
- 第 5 條(sum(points_earned) === score === 100)**pending**
- 第 6 條(條件 5 觸發次數 == 0)**pending**

第 5 / 6 條(以及衍生的第 4 條 retry 計數)等 Day 4 重設計 §9.2 完成後重跑驗證。

---

## 5. Day 3 累積元教訓(進 Sprint A 元教訓累積)

| 教訓 | 來源 |
|---|---|
| **Day 1 把計畫當完成寫(web Claude 失誤)** — SPRINT_A_DAY3_KICKOFF.md L23 寫「Day 1 Stream A 建 blueprints 表 + FK + 第 1 份藍圖落地」,但 D3.5 sanity check(`scripts/diagnostics/check_blueprint_dispatch.mjs`)確認 DB 端**完全沒落地**(Day 1 commit `133d807` 只 add seed JSON,沒 migration、沒 INSERT、沒 baseline 樣本)| D3.5 診斷 |
| **Day 3 §9.2 公式方案違反鎖定決策 #3(沒事先核對)** — 把算分推給 AI 本身錯方向;早上 Diff B / 下午 Step 6.1 兩次 prompt 修補無效才意識到結構問題,而不是事先核對鎖定區 | Day 3 兩次 A-4 重跑同一錯誤行為 |

---

## 6. Day 3 總成本

NT$0.38(2 次 baseline run × NT$0.19),全在預算內(`SPRINT_A_DAY3_KICKOFF.md` §2.2.1 寫 1 次 ≈ NT$0.19、整天 retry 1-2 次不破 NT$5)。

---

## 7. Day 3 完成的具體 deliverables

對應同次收工 commit:

| Step | Deliverable | 路徑 |
|---|---|---|
| Step 1(B1-full)| Migration:blueprints 表 + baseline_tests.blueprint_id FK + blueprint_snapshot jsonb | `supabase/migrations/008_sprint_a_blueprints.sql` |
| Step 3(B1-full)| pivot-23-paper blueprint INSERT 腳本 | `scripts/seed/insert_blueprint_pivot02.mjs` |
| Step 5(B1-full)| pivot-01 baseline 綁 blueprint 腳本 | `scripts/seed/link_pivot01_to_blueprint.mjs` |
| Step 7.2 | Day 3 結果文件(本檔)| `docs/SPRINT_A_DAY3_RESULTS.md` |
| Step 7.3 | PROJECT_HISTORY §14 milestone | `docs/PROJECT_HISTORY.md` |

**另外(早上 commit 0fb58d0,已 push)**:`server/lib/grading-prompt-v2.js` §9.1 + §9.2 prompt v2 修正 + `docs/SPRINT_A_DAY3_KICKOFF.md` + sister sync 兩處。Day 3 下午 Step 6.1 對 grading-prompt-v2.js 的 N=24 範例追加已 reverse,回到 0fb58d0 狀態,本次收工 commit 內**不**含此檔。

D3.5 診斷腳本(`scripts/diagnostics/check_blueprint_dispatch.mjs`).gitignore 已排除,不進版控。

---

*End of SPRINT_A_DAY3_RESULTS.md*
