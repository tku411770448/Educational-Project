# Sprint A CLOSURE

> **建立日期**:2026-05-28
> **Sprint 範圍**:2026-05-22(啟動)~ 2026-05-28(收尾達標)
> **狀態**:✅ **4 條收尾條件全達標**
> **詳細收尾驗證**:`docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`(149 行)
> **路線**:3.5(藍圖 MVP + prompt v2 並行,focus 修 mode #24 / #25)

---

## 1. Sprint A 達標摘要

| 收尾條件 | 目標 | 實測 | 狀態 |
|---|---|---|---|
| 逐題二元一致率(對齊鎖定 #20, `PROJECT_HISTORY.md` §8 line 338) | > 60% | **95/96 = 98.96%** | ✅ 大幅超越 |
| 錯答抓取率 | 6 題抓 ≥ 4(66.7%)| **27/28 = 96.4%** | ✅ 大幅超越 |
| Mode #24 `judgment_without_reference` | 不再觸發 | 4 份全 0 觸發 | ✅ |
| Mode #25 `extraction_count_drift` | 不再觸發 | 4 份 phase_1 detected=24 全對齊 blueprint | ✅ |

詳細數字 + 4 份樣本 96 個 pos 表格 + 唯一 miss 案例分析:
- 摘要 → `docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md` §1, line 11
- 一致率表 → §2, line 26
- 抓取率計算 → §3, line 38
- 唯一 miss(mixed-01 Q1-1-b)→ §4, line 57

---

## 2. Sprint A 重要里程碑(時序)

### Day 1-3(2026-05-22 ~ 24):藍圖 schema + Pass 1/2/3 設計 + seed 落地
- Day 1 commit `4ad9383` / Day 3 commit `0246104`:migration 008 落地、`blueprints` 表上線
- Path A chat-based blueprint extraction(4 passes)
- pivot-23-paper blueprint seed 落地(24 pos × `expected.value`,sprint-a-v1)
- prompt v2 草稿 + Day 3 §9.1 / §9.2 修正

### Day 4 W4(2026-05-26):三盲點揭露 + sprint-a-v2 schema bump
- 跑 Pass 3 真實抽 pivot-23-paper 配分,揭露 **3 個設計盲點**(W3 prompt 階層歸屬 / W1 §4.1 衝突處置 / 塊 2 §5 同義反覆 sanity)
- 撰寫 `docs/sprint_a_day4_w4_results/W4_RETRO.md`(165 行)
- migration 009 設計(`assessments` 表 + `blueprints` +3 欄,**尚未 apply 到 Supabase**)
- row #17 `pivot-23-paper-allcorrect-01` 跑 v2 grading 撞 `points_sum_mismatch` fail(揭發 validator bug)

### Day 5(2026-05-27 ~ 28):三盲點修正設計 + 鎖定 #20 + validator 收斂
- 三盲點修正設計 落地:
  - `docs/BLUEPRINT_PASS3_PROMPT.md` §3.7 / §3.8 範例 7 / 8(型態 c'「每格 X 分,共 Y 分」+ sub_q 含多 pos)
  - `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4 重寫 + §4.4.9 positional bias caveat(line 365)
  - `docs/SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md` §3.5 觀察性 log(line 117)+ L1 非整除均分記錄(line 121)
  - `docs/PATCH_1_blueprint_points_round_design_section_4_4_9.md`(87 行,獨立 patch 檔)
  - `docs/PATCH_2_sanity_checklist_v2_section_3_5.md`(112 行,獨立 patch 檔)
- **新增鎖定 #20**(`PROJECT_HISTORY.md` §8 line 338):逐題一致率 = 二元判定一致率
- **新增 INTERFACE_CONTRACT §11**(line 827):Sprint A Happy Path validator 收斂(Day 5 新增 / 2026-05-28)
- v2 validator code 修正(本地落地,未 push):
  - `server/lib/grading-prompt-v2.js` condition 5:`points_sum_mismatch` → `binary_judgment_invalid`
  - diff 淨增 +25 行(函數 76 → 101 行)
  - dry-run 對 row #17 既有 ai_result PASS(`scripts/diagnostics/quick_verify_new_validator.mjs`)

### Happy Path(2026-05-28):v2 validator 修(本地)+ 4 份 baseline 二元一致率 98.96%
- 4 份對抗式選樣 baseline 上傳(`pivot-23-paper-mixed-01` ~ `mixed-04`)+ link blueprint_id 到 pivot-23-paper
- 走路線 III(不重跑 / 不 push production / 直接從 DB 拉 ai_result 算二元一致率)
- 使用者人類複核完成,Web Claude 算出:**逐題二元一致率 95/96 = 98.96%、錯答抓取 27/28 = 96.4%**
- 唯一 miss:mixed-01 Q1-1-b(候選 mode #26 `hallucinated_student_answer`,證據不足留 Sprint B)
- 落地 `docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`(149 行,本 CLOSURE 主要交互參照)

---

## 3. Sprint A 期間新增/修改的關鍵文件清單

### 新增(全大寫慣例,8 個)
| 檔案 | 行數 | 用途 |
|---|---|---|
| `docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md` | 149 | Happy Path 收尾驗證 raw + 統計 |
| `docs/sprint_a_day4_w4_results/W4_RETRO.md` | 165 | Day 4 W4 三盲點 retro |
| `docs/SPRINT_A_DAY5_KICKOFF.md` | 252 | Day 5 W3/W1/塊 2 設計重寫 handoff |
| `docs/SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md` | 304 | sanity checklist v2(§3.5 觀察性 log) |
| `docs/BLUEPRINT_PASS3_PROMPT.md` | 663 | Pass 3 prompt 完整版(含 §3.7 / §3.8 範例) |
| `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` | 716 | 配分 + round 設計(§4.4 重寫、§4.4.9 caveat) |
| `docs/PATCH_1_blueprint_points_round_design_section_4_4_9.md` | 87 | §4.4.9 獨立 patch |
| `docs/PATCH_2_sanity_checklist_v2_section_3_5.md` | 112 | §3.5 獨立 patch |

### 修改(4 個)
| 檔案 | 修改點(行號)|
|---|---|
| `docs/PROJECT_HISTORY.md` | §8 #20 line 338(新增鎖定 #20)、§9 Sprint A entry line 358-372(標題 🟢→✅ + 附加完成狀態 + 保留 KICKOFF 原文 + 預估 vs 真實對比段)、§14 加 2026-05-28 milestone(line 568 起)、新建 §15 失誤記錄表(line 574 起) |
| `docs/SPRINT_A_INTERFACE_CONTRACT.md` | 新建 §11 Sprint A Happy Path validator 收斂(line 827)、§11.1-11.5(line 829/837/850/863/874)|
| `server/lib/grading-prompt-v2.js` | JSDoc kind 列表(line 357 `'points_sum_mismatch'` → `'binary_judgment_invalid'`)、condition 5 body(line 419-462,76 → 101 行,淨增 +25 行)|
| `supabase/migrations/009_sprint_a_v2_assessments_and_points.sql` | Day 4 W2 新建,**尚未 apply 到 Supabase**(blueprints +3 欄 / assessments 表 schema) |

---

## 4. 鎖定決策新增(Sprint A 期間)

### #20:逐題一致率 = 二元判定一致率
- **位置**:`docs/PROJECT_HISTORY.md` §8, line 338
- **原文摘要**:Sprint A 收尾條件「逐題一致率 > 60%」採二元判定 — 對單一 pos,AI 說「對」vs ground truth 說「對」就算一致(1),不一致就 0;不看 pos.points 數值、不看 AI 給多少分
- **對齊使用者元教訓**:「批改不正確的話算分數沒意義」(失誤 #8,見 PROJECT_HISTORY §15 line 574)
- **對齊**:
  - 鎖定 #16(`PROJECT_HISTORY.md` §8 line 334):點數公式只看「對題數 / 總題數」
  - `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4.9, line 365 positional bias caveat
  - `docs/SPRINT_A_INTERFACE_CONTRACT.md` §11.4, line 863:留 Sprint B 處理配分歸屬

Sprint A 期間僅新增 #20 一條鎖定。其他既有鎖定(#15 / #16 / #17 / #19 等)持續對齊未動。

---

## 5. 已知技術債(留 Sprint B,7 條)

| # | 標題 | 內容 | 阻擋 Sprint B? | 處理時機 | 對應文件 ref |
|---|---|---|---|---|---|
| 1 | Step 3b validator 改動未 commit/push | Railway production 仍跑舊 validator(points_sum_mismatch),mixed-01/03 撞舊 validator fail | 否,獨立決策由使用者拍板 | 使用者拍板任意時點 | `SPRINT_A_INTERFACE_CONTRACT.md` §11.4 line 863 / `HAPPY_PATH_RESULTS.md` §5.1 line 95 |
| 2 | 配分層 positional bias / AI 偶爾算錯 score | ai_score 數值跟 sum(points_earned) 不一致(AI 偶爾算錯),對齊鎖定 #20 不影響系統判定,僅影響 UI 顯示精度 | 否,Sprint B 接 game_points 時自然解決 | Sprint B 規模化階段(用鎖定 #16 公式) | `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4.9 line 365 / `SPRINT_A_INTERFACE_CONTRACT.md` §11.4 line 863 |
| 3 | Migration 009 未 apply 到 Supabase | DB 仍 sprint-a-v1,沒有 `assessments` 表 / `blueprints` 沒新 3 欄(`assessment_id` / `page_number` / `derived_page_points`)| 視範圍 — 若要用 `assessments` / `page_number` 就要 apply | Sprint B 啟動時依範圍判斷 | `supabase/migrations/009_sprint_a_v2_assessments_and_points.sql` / `PROJECT_HISTORY.md` §11 line 405 |
| 4 | 候選 mode #26 `hallucinated_student_answer` 證據不足 | 僅 1 份觸發(mixed-01 Q1-1-b),未達鎖定 #19 門檻 2 份 | 否,Sprint B 規模化時自然累積 | Sprint B 規模化階段 | `HAPPY_PATH_RESULTS.md` §4 line 57 / `PROJECT_HISTORY.md` §8 #19 line 337 |
| 5 | pivot-23-paper.structure 未 UPDATE 新版配分 | DB 仍 seed 版,無 `publisher_points` 欄位;Day 4 W4 跑出的 structure 後處理版仍在檔案 `docs/sprint_a_day4_w4_results/structure_after_pass3.json` | 否,Day 6+ 跑 Pass 3 新版時自然處理 | Day 6+ Pass 3 新版重跑後 | `SPRINT_A_DAY5_KICKOFF.md` §4 禁區「不 UPDATE pivot-23-paper.structure」 |
| 6 | 跨電腦工作 checklist 沒寫(本對話揭露的新缺口)| `PROJECT_HISTORY.md` §12 line 419 只說「兩台電腦小心」,沒具體紀律(git commit/push 時點 / pull 時點 / conflict 處理 / .env 同步 / scripts/diagnostics .gitignore 注意事項) | 否,Sprint B 啟動 walkthrough 時補進 `sprint-handoff-protocol-SKILL.md` | Sprint B 啟動 walkthrough | `PROJECT_HISTORY.md` §12 line 419 |
| 7 | 本地未 commit 改動清單長 | docs / code / scripts 多檔在 working tree,沒 push;部分檔案(`scripts/diagnostics/*`)已在 .gitignore 不會進版控,但 `scripts/seed/link_mixed_to_blueprint.mjs` 進 | 視技術債 #1 拍板(一起 commit/push)| 跟技術債 #1 同時處理 | `git status`(11 modified + untracked) |

---

## 6. Sprint A 期間 Web Claude / 使用者協作元教訓

### 6.1 新增失誤 #8-#11(對齊鎖定 #19 模式,但「失誤」不是 failure mode)

| # | 失誤 | 突破點 |
|---|---|---|
| 8 | Web Claude Day 1-5 過度展開配分歸屬 debug,偏移核心目標(批改正確性) | 使用者跳出框架:「批改不正確的話算分數沒意義」→ 衍生鎖定 #20,Happy Path 跳過配分驗收 |
| 9 | Web Claude 估算 Happy Path 5-6 天 | 使用者讓 Claude Code 查 DB 真實只需 5-8 小時(實際 ~ 1 工作日完成)|
| 10 | Web Claude 假設 cost NT$0.19/張 | Claude Code 查 row #17 真實 cost USD 0.132 ≈ NT$ 4.2/張(高 22 倍)|
| 11 | Web Claude 假設 seed expected 正確 | 使用者提醒「人類複核 blueprint」這條工序漏寫進 `SPRINT_A_KICKOFF.md`,該寫沒寫 |

**共通模式**:Web Claude 容易「在現有框架內推論」,使用者「跳出框架重新定義問題」。

→ 本 4 條同步落地 `PROJECT_HISTORY.md` §15(line 574)失誤記錄表。

### 6.2 分層合作模式試跑(Sprint B 實證後正式定義)

| Layer | 誰管 | 範圍 |
|---|---|---|
| Layer 1 | 使用者管 | 目標 / 範圍 / 優先 / 終止條件 / 紀律 / 預算 |
| Layer 2 | Web Claude 推薦 + 使用者拍 | 設計取向 / 方案選擇 |
| Layer 3 | Web Claude 自主 | 技術細節 / 實作落地 |

Sprint A 末期(Step 3 III-a / Step 3c §11 寫進去 / Happy Path 報告產出)開始試跑。狀態:**試跑中,效果良好但尚未正式入庫**。

### 6.3 4 條紀律候選

1. **每 Sprint 啟動前,Web Claude 主動 review Layer 1**(目標 / 範圍 / 收尾條件 / 漏掉的工序)— 對應失誤 #11
2. **Layer 3 細節 Web Claude 不問,直接執行**(避免無謂 round-trip)— 對應 Sprint A 末期試跑成功經驗
3. **Layer 2 給「我推薦 X + 一句話理由」,未選方案自動寫進文件留痕**(對齊 Step 3a 三案 + 拍 III-a 模式)
4. **跨 Sprint 估算前,Claude Code 強制先跑「真實狀態查證」**(git log + DB SELECT)— 對應失誤 #9 / #10

**紀律狀態**:候選,Sprint B 實證後寫進 `docs/sprint-handoff-protocol-SKILL.md`。

---

## 7. Sprint B Handoff 注意事項

### 7.1 必讀文件清單(順序)
1. `docs/PROJECT_HISTORY.md`(主索引,**最新含 §15 失誤記錄表**)
2. `docs/SPRINT_A_KICKOFF.md`(Sprint A 範圍邊界 — 對照 Sprint B 範圍)
3. `docs/SPRINT_A_INTERFACE_CONTRACT.md`(schema / API / §11 validator 收斂,line 827)
4. `docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`(收尾驗證,149 行)
5. 本 CLOSURE(技術債 §5 + 元教訓 §6 + handoff §7)

### 7.2 範圍邊界提醒
- Sprint A 已驗 v2 批改正確性 → Sprint B 接後續(對齊 `SPRINT_A_KICKOFF.md` §6 分工)
- **不重做已完成的事**(對齊「累積增量、不重寫」紀律):
  - 不重新評估 Sprint A 結論(收尾驗證已完成)
  - 不重新設計 §11 validator 收斂(已對齊鎖定 #20)
  - 不重新討論鎖定 #20 / #16 / #19 / #15(已寫定)

### 7.3 跨電腦工作風險(技術債 #6)
- 切電腦前必須 git commit + push,GitHub 為準(對齊 `PROJECT_HISTORY.md` §12 line 419)
- 本次 working tree 多檔未 commit,跨電腦切換前**必須先處理技術債 #1 + #7**(否則新電腦 git pull 不到本地改動)
- Sprint B 啟動 walkthrough 時補正式 checklist 進 `sprint-handoff-protocol-SKILL.md`

### 7.4 分層合作模式試跑紀錄
- Sprint A 末期開始試跑(本 CLOSURE §6.2)
- Sprint B 啟動時 Web Claude 將主動跑 Layer 1 walkthrough(對齊紀律候選 1)
- Sprint B 結束時評估 4 條紀律是否正式寫進 `sprint-handoff-protocol-SKILL.md`

---

## 8. 本次 PROJECT_HISTORY 同步更新摘要

本 CLOSURE 落地的同時,以下變更已套用至 `docs/PROJECT_HISTORY.md`:

| 變更 | 位置 | 內容 |
|---|---|---|
| 8.1 §9 Sprint A entry 狀態 | line 358-372 | 標題 🟢→✅(「Sprint A 🟢(2026-05-22 啟動)」→「Sprint A ✅(已完成,2026-05-28)」);**改成附加格式**(對齊「累積增量、不重寫」紀律):加「完成狀態」block(達標數字 + 真實耗時 + 新增鎖定 + cross-ref)、**KICKOFF 原文完整保留**為「原始 KICKOFF 規劃」子 block、加「預估 vs 真實對比」段對齊元教訓失誤 #9 |
| 8.2 §14 加 2026-05-28 milestone | line 568 起 | 新 entry「Sprint A 收尾達標」,含一致率 / 抓取率 / 鎖定 #20 / validator 本地修未 push 重點 + cross-ref 本 CLOSURE(純 append,未動既有 entry)|
| 8.3 新建 §15 跨 Sprint AI 協作失誤記錄 | line 574 起(新節)| 4 列失誤 #8-#11 表格,每列 cross-ref 本 CLOSURE §6.1;標註 #1-#7 留 Sprint B handoff walkthrough 補(對齊紀律候選 4)(純 append 新節)|

**Layer 1 flag**:用戶 §8.3 原本指「§9 模式 失誤表(失誤 #1-#7 那個)」,但 PROJECT_HISTORY **沒有此表**(grep 確認)。Layer 3 判斷新建 §15 暫存 #8-#11,#1-#7 留 Sprint B handoff walkthrough 集中入庫。

---

*End of SPRINT_A_CLOSURE.md*
*Generated 2026-05-28 Sprint A 收尾*
