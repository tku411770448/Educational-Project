# Sprint B 啟動文件:規模化能力(B1 兩階段抽取 + B2 掃描工作流)+ 單位 blueprint 經驗值

> **建立日期**:2026-05-30
> **狀態**:🟢 Sprint B 待啟動(本文件 = 起跑文件)
> **路線**:規模化能力驗證 + 經驗值地基(承接 Sprint A 路線 3.5 收尾達標)
> **前置文件**:`docs/SPRINT_A_CLOSURE.md`(技術債 §5 / 元教訓 §6.1)、`docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`(Sprint A 收尾驗證)、`docs/SPRINT_A_INTERFACE_CONTRACT.md`(schema / §11 validator)、`docs/PROJECT_HISTORY.md` §8 鎖定 #11 / #15 / #16 / #17 / #19 / #20
> **撰寫紀律**:累積增量、不重寫;沿用 §X 編號往後加;後續調整一律往下加 §X.Y

---

## 0. 給接手 Claude / Cowork / Claude Code 的開場(30 秒讀完)

- **Sprint A 已收尾達標**(2026-05-28):逐題二元一致率 95/96 = 98.96%、錯答抓取率 27/28 = 96.4%、mode #24 / #25 四份樣本全 0 觸發。
- **但那是「對一份已知卷手工建的藍圖」的 sanity check**(`SPRINT_A_INTERFACE_CONTRACT.md` §7.3 白紙黑字標明),**不是 production-readiness**。Sprint B 要補的就是這一塊 + 建立「單位 blueprint 經驗值」這個地基。
- **Sprint B 主軸**:B1 兩階段抽取(Pass 1 拆 pos / Pass 2 填 expected)+ B2 掃描工作流 + 跨頁整合,跑通 1 個完整單元 × 16 個學生,並把「建一份 blueprint 要多久 / 多少 cost」量出來。
- **新增 4 個元教訓 #12-15**(§3,Sprint A 收尾後 Layer 1 walkthrough 揭露的「web Claude 推論假設錯」),動手前必讀。
- **入場先跑啟動 checklist**(§7):真實狀態查證(git / DB / production validator / Sprint A 真實 cost),報完才進設計。對應元教訓失誤 #9 / #10(web Claude 估高 cost 22 倍、時間 5-10 倍)與分層合作紀律候選 4。

---

## 1. Sprint B 範圍鎖定

### 1.1 必做(範圍 in)

**B1:兩階段抽取(取代 Sprint A Path A 手工建藍圖的過渡方案)**

- **Pass 1**:AI 從**空白卷**拆 pos —— 抽出數量 + 位置,`pos_id` 命名對齊題號(沿用 `Q<大題>-<小題>-<位置 letter>`)。
- **Pass 2**:AI 從**標準答案**抽 `expected.value`,填進 Pass 1 拆出來的 pos。
- **每階段都有人工複核 UI**:對齊 Sprint A 鎖定 #11「人類逐題複核」(`PROJECT_HISTORY.md` §8 line 329)。Pass 1 複核 pos 結構、Pass 2 複核 expected 值。

**B2:掃描工作流**

- 監控本機資料夾(JPG)→ 自動上傳 → 建立 `baseline_test` row。
- 與既有 `BaselineUploadPage` 上傳路徑**共存,不破壞**。

**跨頁整合**

- 1 個單元 = **2 頁**(blueprints 與學生作業都是 2 頁,對齊元教訓 #13)。
- **migration 009 apply 到 Supabase**(`supabase/migrations/009_sprint_a_v2_assessments_and_points.sql`:`blueprints` +3 欄 / 新建 `assessments` 表)—— 清 Sprint A 技術債 #3。
- **跨頁圖檔合併**:採方案 1(2 頁拼 1 張)+ prompt 分頁指令(對齊批改流程選項 α)。
- **`baseline_test` 跨頁儲存**:採方案 1 / 2 / 3 何者,**由 Claude Code 啟動時依真實 cost 測試結果挑**,本 KICKOFF 不預設(Layer 3 + 紀律 4)。

**規模化端到端**

- 16 份學生作業端到端:**1 個單元 × 16 個學生作答**(注意:不是 16 份不同卷子,對齊元教訓 #14)。

**整個單元百分比 UI**

- 對齊鎖定 #16「對題數 / 總題數 × base_points」(`PROJECT_HISTORY.md` §8 line 334)。
- **Sprint B 只實作「顯示」,不啟動 game_points 系統**。

**單位 blueprint 經驗值**

- 把「建一份 blueprint 的中位數時間 + cost」估算寫進 `SPRINT_B_CLOSURE.md`(收尾條件 #7,§4.1)。

### 1.2 不做(範圍 out,明文)

- **B3 跨科目**(國文 / 英文 / 不同題型)。
- **配分問題修復**:對齊元教訓失誤 #8「批改不正確算分數沒意義」,屬 nice-to-have,**不主動 debug**(技術債 #2)。
- **候選 mode #26 `hallucinated_student_answer` 修復**:Sprint B **只累積證據,不修**(留 Sprint C)。
- **老師帳號系統**。
- **遊戲化獎勵 / game_points 完整系統**(只實作百分比顯示)。
- **多老師 / 多班級 schema**(留 Sprint C)。
- **production 部署**:v2 validator push 是獨立決策,**不擋 Sprint B**(技術債 #1)。
- **商品化討論**(留 Sprint B retro 後)。

### 1.3 設計禁區(對齊元教訓失誤 #12)

- ❌ **不採用「AI 座標 / 視覺位置批改」方向** —— 座標批改錯誤率高到無法接受,藍圖架構必須建立在「空白卷掃描優先 + 對照標準答案」。
- ❌ **不採用「AI 自己決定 pos 數量」方向** —— 必須走 Pass 1 從空白卷拆 pos 結構。
- ❌ **不打破既有 `pos_id` 命名對齊題號的原則**。
- ❌(沿用 Sprint A 禁區)不動 `server/lib/grading-prompt.js`(v1,鎖定 #17 line 335)、不動 `/api/upload` 與 `homework_status`(正式系統)、`baseline_tests` 既有 column 只擴 jsonb 不加欄位。

---

## 2. 為什麼 Sprint B 是「規模化 + 經驗值」而非只是「再驗一次」

### 2.1 Sprint A 自己標明它不是 production-readiness

`SPRINT_A_INTERFACE_CONTRACT.md` §7.3 原文:Sprint A 收尾標準是「對一份已知卷手工建藍圖的 sanity check」,production-readiness 必須用 AI 沒見過的卷 + 獨立學生群才算數。98.96% 不等於可上線。Sprint B 把「手工 / 已知卷 / 開發者建」三個過渡條件逐一拔掉:藍圖改由 AI 兩階段抽(B1)、卷子改成真實單元、樣本改成 16 個真實學生作答。

### 2.2 為什麼 B1 要拆成兩階段(Pass 1 拆 pos / Pass 2 填 expected)

對齊禁區(§1.3):pos 結構必須從空白卷拆,不能讓 AI 自己決定數量(失誤 #12 的座標批改、自決數量都是 Sprint A 已知會崩的方向)。先用空白卷把「題目有幾格、在哪」釘死,再單獨抽標準答案填值,兩步各自有人工複核,錯了在哪一步看得出來。

### 2.3 為什麼是「1 單元 × 16 學生」而不是「16 份不同卷」

對齊元教訓 #14。同一個單元同一份藍圖跑 16 個學生,才測得出「一份藍圖攤提到多個學生」的真實規模化收益(這也是 7,200-9,000 blueprint 總工程量推算的基礎,見 §8)。16 份不同卷會把「藍圖建立成本」跟「批改成本」混在一起,量不出單位經驗值。

### 2.4 為什麼經驗值(收尾條件 #7)至關重要

未來總工程量 = 6 年級 × 5 出版社 × 上下學期 × 3 科目 × 40-50 回合 ≈ **7,200-9,000 份 blueprint**。這個數字能不能做、要多少人力 / cost,完全靠 Sprint B 量出來的「單位 blueprint 經驗值」往上推。沒有這個地基,後面所有商業 roadmap(§8)都是空話。

---

## 3. 新增元教訓 #12-15(Sprint A 收尾後 Layer 1 walkthrough 揭露)

承接 `SPRINT_A_CLOSURE.md` §6.1 的失誤 #8-#11(line 120)。模式延續:**web Claude 在現有框架內推論,使用者跳出框架重新定義問題**。

| # | web Claude 推論時假設錯的事實 | 使用者抓到的 | 對 Sprint B 的影響 |
|---|---|---|---|
| 12 | 假設 AI 座標 / 視覺位置批改可行 | 座標批改錯誤率高到無法接受;blueprint 架構必須建立在「空白卷掃描優先 + 對照標準答案」 | 成為 §1.3 第一條禁區;B1 Pass 1 從空白卷拆 pos 的設計就是這條的落地 |
| 13 | 假設 pivot-23-paper 就是完整單元 | 它只是某單元的 **1 頁**,完整單元 = **2 頁**(Sprint A 沒明文記錄這條) | 跨頁整合進範圍(§1.1);收尾條件 #1 / #2 / #4 都以「2 頁」為單位 |
| 14 | 假設 Sprint B 樣本 = 18 份不同卷子 | Sprint B 樣本結構 = **1 個單元 × 16 學生** | 規模化收尾條件 #4 / #5 以「16 份同單元學生作業」計 |
| 15 | 假設 Sprint B 只是「再驗一次正確性」 | Sprint B 也是建立「**單位 blueprint 經驗值**」的基礎,未來 7,200-9,000 blueprint 總工程量推算依賴 Sprint B 數據 | 收尾條件 #7 升為必達;§2.4 + §8 整段為此存在 |

> **建議(留使用者拍板,本 KICKOFF 不自行升級鎖定)**:#12「空白卷掃描優先 + 對照標準答案」這條架構方向、#13「1 單元 = 2 頁」這條事實,Sprint B 收尾時可評估是否升級為正式鎖定決策(#21 / #22)寫進 `PROJECT_HISTORY.md` §8。
> 本 4 條同步建議追加進 `PROJECT_HISTORY.md` §15 失誤記錄表(延續 #8-#11 格式)。

---

## 4. Sprint B 收尾條件

### 4.1 必達(7 條)

1. **Pass 1 從空白卷拆 pos**:1 次跑通 + 人工複核(2 頁),**pos 抽對 ≥ 95%**。
2. **Pass 2 從標準答案填 expected**:1 次跑通 + 人工複核(2 頁),**expected 抽對 ≥ 95%**。
3. **B2 掃描檔 → `baseline_test` row** 端到端時間 **< 2 分鐘 / 份**。
4. **規模化通過數**:**16 份**學生作業、整個單元(2 頁)**端到端完成**。
5. **批改二元一致率**(16 份合計)**≥ 98%**(對齊鎖定 #20 二元判定,`PROJECT_HISTORY.md` §8 line 338)。
6. **整個單元百分比顯示**:16 份每份 UI 顯示「X / 總數 = Y%」。
7. **單位 blueprint 經驗值估算**:寫進 `SPRINT_B_CLOSURE.md`,含**中位數時間 + cost** + **「將誤差降到 ±20% 內所需的後續驗證步驟」**。

### 4.2 早期偵測信號(mid-Sprint review)

- **第 5-6 份學生作業跑完時**做 mid-Sprint review,評估「是否該調整」or「直接跑剩下」。
- 對齊使用者拍板 Q4(P)「**輪 1 跑通才談輪 2,輪 2 視結果決定**」:Sprint B 收尾條件達標即可,**輪 2 非必要**。

### 4.3 失敗 / 退回條件

- Pass 1 / Pass 2 抽對率 < 95% 且人工複核無法在合理時間內補正 → 停下來檢查 B1 prompt 設計,不要硬推 16 份。
- 16 份批改二元一致率 < 98% 且 miss 集中在**非 #26**的新結構性現象 → 暫停,評估是否為新 failure mode(需對齊鎖定 #19 的 2 份重複觸發門檻,`PROJECT_HISTORY.md` §8 line 337)。
- B2 端到端 > 2 分鐘 / 份且瓶頸在 cost 而非工程 → 回 §1.1 跨頁方案重新由 Claude Code 測。

---

## 5. 給每個 agent 的入場守則

### 5.1 給 web Claude(設計 / 裁決 / Layer 1-2 對齊)

- 先讀 `SPRINT_A_CLOSURE.md`(技術債 §5 line 104 + 元教訓 §6.1 line 120)再讀本文件。
- **不要重新評估 Sprint A 結論**(收尾已達標,4 條全過)。
- 使用者拋新觀察時,**先停下來判斷是不是第 16 次「使用者比 AI 早一步」**(§3 模式 + §6 四問)。
- 文件更新走「累積增量、不重寫」,沿用 §X 編號往後加。
- **Layer 2 給「我推薦 X + 一句話理由」**,使用者預設採用;未選方案寫進文件留痕(分層合作紀律候選 3,`SPRINT_A_CLOSURE.md` §6.3 line 143)。

### 5.2 給 Claude Code(code / DB / git / Layer 3 落地)

- **Day 1 先跑 §7 啟動 checklist**(真實狀態查證),報完才進設計 —— 紀律候選 4(`SPRINT_A_CLOSURE.md` §6.3 line 148)。
- B1 Pass 1 / Pass 2 的 prompt 草稿**先在 Project 內提 .md 給使用者看過再進 code**(沿用 Sprint A §5.3 慣例,避免直接寫進 code 才發現方向錯)。
- migration 009 apply 前,先 `SELECT` 確認 DB 當前 schema_version 與是否已有 `assessments` 表(避免重複 apply)。
- 跨頁方案 / `baseline_test` 跨頁儲存方案:**依真實 cost 測試挑**,測試結果報使用者後才定;不憑文件推斷(失誤 #10:真實 cost 曾比 web Claude 估的高 22 倍)。
- 嚴守 §1.3 禁區;`server/lib/grading-prompt.js`(v1)絕對不動。
- 寫給 Claude Code / 自己的指令用**機械條件,不用軟性指示**(失誤 #7:軟性指示會被超譯;見 `sprint-handoff-protocol-SKILL.md` 元行為禁令)。

### 5.3 給 Cowork(UI 補修支援)

- 主要支援:B1 兩階段的**人工複核 UI**(Pass 1 pos 結構複核 / Pass 2 expected 複核)、整個單元**百分比顯示 UI**。
- **不要動批改 pipeline 與 prompt** —— 那是 Claude Code 主線。
- 不破壞既有 `BaselineUploadPage` 路徑(B2 與它共存)。

---

## 6. 元教訓 self-check:本 Sprint 動手前主動問自己

沿用 `SPRINT_A_KICKOFF.md` §6 的四問(濃縮自 Sprint 0 / A 的真實失誤),Sprint B 重大轉折前先過一遍:

1. **「我現在規劃的這步,在 production 階段(7,200-9,000 blueprint)會擴展不出去嗎?」**
2. **「我做的這件事的好壞,什麼時候能驗證?如果要等很久才驗證,是不是該換順序?」**
3. **「我現在量的指標,會不會被某種隱形現象騙過?」**(對齊 #26:AI 碰巧判對 → 一致率抓不到但實際是錯的)
4. **「我預設的工作流程 / 事實本身,有沒有可能是錯的?」**(對齊 #12-15:4 條都是 web Claude 假設錯的事實)

Sprint B 補充第 5 問:

5. **「我現在量的經驗值(時間 / cost),樣本夠不夠讓誤差落在 ±20% 內?還是我在用 1-2 份就外推 9,000 份?」**(對齊收尾條件 #7 + 失誤 #9)

---

## 7. 啟動 checklist(Sprint B 第一天 Claude Code 跑,對齊紀律 4)

進設計前,Claude Code 必須先查真實狀態並報使用者(不憑文件推斷):

- [ ] **查 production 當下跑哪版 validator**(v1 還是 v2?)—— 技術債 #1,Railway 可能仍跑舊 validator。
- [ ] **查 `git status`**(本地未 commit 改動清單)—— 技術債 #7,`SPRINT_A_CLOSURE.md` 記為「11 modified + untracked」。
- [ ] **查 DB 現況**:`baseline_tests` / `blueprints` 真實 schema、**migration 009 是否已 apply**(schema_version 是 sprint-a-v1 還是 sprint-a-v2?是否已有 `assessments` 表?)。
- [ ] **查 Sprint A 結束時的真實 cost 數據**(用來估 Sprint B 預算 + 校正單位經驗值;失誤 #10 真實 cost ≈ NT$4.2/張,非早期假設的 NT$0.19)。
- [ ] **⚠️ 文件同步落差**:project knowledge 內的 `PROJECT_HISTORY.md` 是 **closure 前版本**(Sprint A 仍標 🟢、無 §15)。本文件引用的 §8 鎖定行號(#11=329 / #15=333 / #16=334 / #17=335 / #19=337 / #20=338)是對該版 grep 的真實值;Day 1 **對 live repo 重 grep 校正**,並確認本機更新版 `PROJECT_HISTORY.md`(含 §15 / Sprint A ✅)是否已 commit。
- [ ] **報真實狀態給使用者後才進設計**。

---

## 8. 商業 roadmap 上下文(不擴張 Sprint B 範圍,但寫進 KICKOFF)

使用者三階段商業 roadmap(Sprint B 不實作,只作為「為什麼經驗值重要」的背景):

- **現在**:1 安親班、20 學生(Sprint B 驗證階段)。
- **下一步**:1 品牌、6 安親班(Sprint B 結束後評估)。
- **再下一步**:跨校 + 預備販售商品化(更後面,留 Sprint B retro 後談)。

未來 blueprint 總工程量推算:6 年級 × 5 出版社 × 上下學期 × 3 科目 × 40-50 回合 ≈ **7,200-9,000 份 blueprint**。這個推算依賴 Sprint B 量出的單位經驗值,**收尾條件 #7 至關重要**(§4.1)。

---

## 9. 交互參照(行號為 project knowledge 現有副本之 grep 真實值;Day 1 對 live repo 重 grep)

**鎖定決策(`docs/PROJECT_HISTORY.md` §8)**
- #11(line 329)—— 人類逐題複核(B1 兩階段複核 UI 對齊此條)
- #15(line 333)—— 對抗式選樣紀律
- #16(line 334)—— 點數公式「對題數 / 總題數 × base_points」(百分比 UI 對齊此條)
- #17(line 335)—— v1 prompt 不上 production / 不動 `grading-prompt.js`
- #19(line 337)—— Failure mode 新增門檻「2 份對抗樣本重複觸發」(#26 留 Sprint B 累積)
- #20(line 338)—— 逐題一致率 = 二元判定一致率(收尾條件 #5 公式)

**Sprint A 收尾(`docs/SPRINT_A_CLOSURE.md`)**
- §5 技術債 7 條(line 104)—— #1 validator push / #2 配分 / #3 migration 009 / #4 #26 / #5 pivot-23 structure / #6 跨電腦 checklist / #7 本地未 commit
- §6.1 元教訓 #8-#11(line 120)—— Sprint B #12-15 延續此編號

**Sprint A 收尾驗證(`docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`)**
- §1 達標摘要(line 11)、二元一致率 98.96%(line 17)、錯答抓取率 96.4%(line 18)
- §4 唯一 miss = 候選 mode #26(line 57)

**Sprint A 介面合約(`docs/SPRINT_A_INTERFACE_CONTRACT.md`)**
- §7.3 「sanity check ≠ production-readiness」(Sprint B 補這塊的根據)
- §8.1 預期由 Sprint B 處理的事

**遷移檔**
- `supabase/migrations/009_sprint_a_v2_assessments_and_points.sql`(技術債 #3,Sprint B apply)

---

## 10. 拍板紀錄(2026-05-30,Sprint B Layer 1 walkthrough + Day 1 前 3 問)

> 對齊分層合作紀律候選 3(未選方案寫進文件留痕,`SPRINT_A_CLOSURE.md` §6.3 line 143)。本節為純 append,不改 §1 / §7 原文,以本節為準。

**(i) production validator 驗證做法**
- **拍板**:Claude Code 查 git(origin/main 是否含 validator 修正 commit + Railway 部署 SHA)零成本確認版本。即 §7 checklist 項 1 的具體執行方式。
- **未選**:(A) 跑 mixed-03 retry NT$4.2(留 awaiting_review audit)、(B) 接受推論(~5% 風險)、(C) 看 Railway dashboard logs。
- **理由**:技術債 #1 validator「未 commit、未 push」,Railway 從 git 部署 → 沒 push 不可能上線,git 可零成本定論,毋須花 NT$4.2 買版本答案。

**(ii) migration 009 apply 時機**
- **拍板**:**延到 B1 Pass 1 設計階段才 apply**(非 Day 1)。**本條覆蓋 §1.1「跨頁整合」與 §7 checklist 中將 009 視為 Day 1 前置的措辭**。
- **Gating rule(機械條件,Claude Code 必守)**:① apply 必須早於第一次寫「讀/寫 `blueprints` 新 3 欄(`assessment_id` / `page_number` / `derived_page_points`)或 `assessments` 表」的 code;② apply 前先 `SELECT` 確認當前 schema_version + `assessments` 表是否已存在(避免重複 apply);③ apply 前 eyeball 一次 009 SQL,確認與 CLOSURE 描述一致。
- **未選**:(A) Day 1 立刻 apply。
- **理由**:使用者選更安全的延後,避免過早改 shared DB schema。

**(iii) Sprint B 預算上限 + cost gate**
- **拍板**:**≤NT$200 暫定上限 + 每累計 NT$50 報一次**(嚴格 mid-Sprint cost gate)。對齊失誤 #9 / #10(成本估算曾差 22 倍)。
- **未選**:「≤NT$200 + 僅第 5-6 份 review 對帳」(較寬)、「更低上限重估」。
- **附帶要求(Claude Code)**:估算基礎必須用 §7 checklist 項 4 拉到的 Sprint A 真實 cost(≈ NT$4.2/張),**不得重新假設數字**;每 NT$50 報點時附「累計 cost / 已完成份數 / 推算總額」三數對帳。

---

*End of SPRINT_B_KICKOFF.md*
