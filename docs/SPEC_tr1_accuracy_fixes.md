# SPEC — TR1 Pass 1 / Pass 3 準確度修復

狀態:待 Jason 拍板(本檔即 change-control 流程中「web Claude review」版本）
分支：`feature/tr1-pass1-pass3-accuracy`（Phase 0 已開）
前置：Phase 0 recon 已完成（見 Claude Code 盤點報告）

---

## 0. 背景（R01-28 分析 + Phase 0 recon 的事實）

R01-28：283 錯誤，三類，**全是判斷/推算失敗，非感知失敗**（OCR 讀錯數字僅 1 次）：
- ① 配分算不對（63）— Pass 3
- ② 格子數錯 / 幻影格（62）— Pass 1
- ③ 視覺類無能（連連看 26 + 圈選/塗黑 11）— Pass 2 / 學生答案讀取

Phase 0 recon 揭露的缺口：
- **pos 層配分下放完全不存在**：`pass3-prompt.js:184` 自述「pos 層由 server 後處理下放」，但 `server/lib/` 找不到該 module。pos 層 points 直接來自 AI、無安全網。
- **無加總對帳**：`pass3-validate.js` 的 `sum_check.sum` 只抽 big_q 加總、不驗證它等於任何東西。`checkPosCountVsPoints()` 有做「每格X分共Y分 → pos 數反推」但只在 raw_text 命中該 regex 時。
- **Pass 1 prompt 無負面範例 section**：只有 `Phase 2 (c)` 的「印刷文字不算 pos」（v0.4）。
- **無 Gate-2 corrected ground truth**：`output/KH_G1S2_MA_PL/` 只有 `R{01..42}.json`（AI 原始）+ `R{01..28}_review.json`（只記 errors + 自由 note，**非**正確答案）。

本 SPEC 範圍：①②③ 三項修復 + 依 recon 重訂的三層驗證。③ 視覺類幾何 CV 不在本 SPEC（協作者軌道、時程較晚）。

---

## 1. 修復 ① — Pass 3 加總對帳閘（catch；最高優先；零回歸風險）

**目的**：把「靜默算錯配分」變成「抓得到的 `needs_human`」。

**新增** function `reconcilePointSums(assembledBlueprint)`，作用於**已組裝的 post-Pass-3 blueprint**（即含 `answer_positions[].points` 與 sub/big 層 `publisher_points` 的結構，如 `structure_after_pass3.json`）。

> 實作位置：若 `pass3-validate.js` 已能取得組裝後結構（`checkPosCountVsPoints` 已在做跨 Pass 比對，應可），就擴在此檔；否則放在組裝/postprocess 步驟。Claude Code 依實際 call graph 決定，但**必須拿得到 pos.points**。

**檢查鏈**（由細到粗）：
1. 對每個 sub_q（若 `sub_q.publisher_points !== null`）：`Σ pos.points === sub_q.publisher_points`
2. 對每個 big_q（若 `big_q.publisher_points !== null`）：`Σ sub_q.publisher_points === big_q.publisher_points`
3. 全頁（若 page total 已知）：`Σ big_q.publisher_points === page_total`
   - 注意：**國小評量總分不必然是 100**，不要硬性等於 100；page total 未知時只 emit 一筆資訊性的 `page_total = N`，不視為錯。

**null 處理**：任一層為 `null`（未知）→ 不對帳該層，改 emit `points_unresolved` flag（待人工或待 ③ 補）。

**不符處理**：emit 結構化 flag
```
{ type: "point_sum_mismatch", level: "sub_q"|"big_q"|"page", id, expected, actual, delta }
```
並標 `needs_human`。**絕不自動改值**（catch 不 fix；fix 是 ③ 的事）。

**關鍵性質**：本 function **只讀 + 加 flag、不改 blueprint 內容** → 對 R06/R14 零風險（內容不變，只是 flag set 變大）。這也是它能單獨先上、零回歸風險的原因。

---

## 2. 修復 ③ — pos 層配分下放（fix；Phase 1b；可隔離可回退）

**新建** `scripts/derive-pos-points.mjs`（或擴 `derive-subq-points.mjs`，但建議獨立檔便於隔離）。

對每個 sub_q（`P = sub_q.publisher_points`，`N = answer_positions 數`）：
1. **有明寫每格分**（從 Pass 3 `explicit_marks` 的 raw_text 解析到「每格 X 分」且 applies_to 對應此 sub_q/big_q）→ 每 pos = `X`；驗 `N × X === P`，不符 → flag `explicit_per_cell_mismatch`。
2. **else if `P % N === 0`** → 每 pos = `P / N`，`source = "pos_derived_even"`，`confidence = "medium"`。
3. **else**（不能整除、又無明寫）→ **不猜**：每 pos `points = null` + emit `pos_points_nonuniform` flag → `needs_human`。

規則：
- **一律不「全倒最後一格、其餘歸零」**（這是目前 AI 輸出的退化模式，要根除）。
- 每 pos 標 `source` + `confidence`。
- 跑完**接 ① 對帳**：下放後 `Σ pos === P` 必成立，否則是 bug。

### 2.1 Amendment（2026-06-26 user 拍板 invariant + 例外 case）

User 提供出版社規則兩條 invariant，**修正規則 3 的語意 + framing**：

1. **分數永遠是整數**（出版社評量卷規則 — 不出現小數點）
2. **同一小題內，每格分數一定相等**（出版社規則 — 不混合不同 per-pos 配分）

但 invariant 有**合法例外**（R14 Q1-1/Q1-2 證實）：

**all-or-nothing 綁定組**：sub_q 為 5 分，有 2 個答案格，**但現場操作是「兩格都對才給 5 分」**（不能 2.5 + 2.5）。此時 `P % N !== 0` **不是 Pass 1 拆格錯，是合法綁定組**。

→ 推論：若 `P % N !== 0`，可能性二擇一：
- (a) Pass 1 拆格錯（N 算錯）— 對應老師 review 的「共三格 / 應該只有一格」(62 次)
- (b) all-or-nothing 綁定組（多格全對才給 sub_q 分）— 對應 R14 case

兩者 code 端無法區分，**統一 emit flag 留 `needs_human` 拍**。

**規則 3 修改**：
- 原：`pos_points_nonuniform` flag — 框定為「出版社問題」
- 新：**`pos_points_indivisible` flag** — 中性 framing，輸出 `{ sub_q_id, publisher_points, answer_positions_count, hint: "可能 Pass 1 拆格疑似錯誤，或 all-or-nothing 綁定組（多格全對才給 sub_q 分）" }`，連帶 `needs_human`
- pos.points 留 null（**不**寫；Pass 4 grader 看 sub_q 層處理）

**Pass 4 grader 後續 contract**（本 §2 範圍外，留 §3 spec 後續落地）：
- 看到 sub_q.publisher_points 有值 + 所屬所有 pos.points 為 null → 視為 all-or-nothing：全 pos 對才給 sub_q.publisher_points，否則 0 分
- 此規則待 Pass 4 grader 端 spec 同步更新

**衍生 derive-subq-points.mjs 修正**（同 §2 一起做，不留尾巴）：
- 原：`Math.round((bigTotal/count)*100)/100` round 出非整數（違反 invariant 1）
- 新規則 (a) **預跑 cleanup**：對既有 `publisher_points` 為非整數的 sub_q（過去 buggy round 留下的 7.5 / 6.25 等），自動 reset 為 null + `cleaned_note` 記原值。**這是 invariant 1 強制**，不留歷史包袱。
- 新規則 (b) **補算邏輯**：若 `bigTotal % subq_count !== 0` → emit `subq_count_mismatch_with_big_q` flag，**不寫 publisher_points**（保留 null，由 §1 reconcilePointSums emit `points_unresolved`）
- 新規則 (c) **正常補算**：若 `bigTotal % subq_count === 0` → `publisher_points = bigTotal / count`（必整數），標 `source: 'auto_derived'`

**衍生影響**：
- §1 的 `POINT_SUM_EPSILON = 0.05` 容差是 derive-subq-points 浮點副作用的補救；derive-subq-points 修正後 epsilon 可回收（但保留也無害，留作未來偶發整數浮點處理）
- §2 預期 R01-R28 hit `pos_points_indivisible` 對應老師 review 的「共三格 / 應該只有一格 / 不應該存在」類 note（62 次），同時也涵蓋 R14 case 那種合法綁定組
- 同時 surface §3 Pass 1 負面範例要解的同一問題（從另一條路線）

---

## 3. 修復 ② — Pass 1 負面範例 section（catch phantom；走 change-control）

**流程（遵守 `pass1-prompt.js:30` 警告）**：本 SPEC = web Claude review 版 → **Jason 拍板** → Claude Code 才 sync 到 `pass1-prompt.js` + 同步更新 v0.X spec。**不直接 edit `.js`。**

**放置**：prompt 末段【嚴格規則】後，新增獨立【負面範例：哪些不是作答 pos】section（最顯眼，選項 B）。保留現有 v0.4「印刷文字不算 pos」，本 section 是它的具體延伸。

**最高總則（凌駕以下四條，務必置於 section 最前並再次置於最後）**：
> 以下四類是「常見的**多拆/幻影格**來源」，目的是減少把不存在的作答格數進來。**但任何一格只要你無法確定它『不是』作答格，就一律當作 pos 收進來，並標 `needs_human`，交人工判斷。寧可多收一格讓人工刪，絕不靜默丟掉一格。** 漏掉一個真作答格 = 系統永遠不會批改它、也不會有任何 flag 響 = 最嚴重的靜默錯誤。下列四條只在你「確定」時才套用。

**四條負面範例**（從 283 條 note 的重複模式煉出，各附一個真實情境描述、不抄學生資料）：

1. **示意 / 裝飾格**：題目用來「示範、舉例」的方格，不是學生作答格。
   （R03/R04：「這題作答應該只有兩格，有一個是題目中的示意方格不應該被計算」）
2. **印好的範例算式格（限縮）**：**卷面上已經印好的**範例算式 / 示範列式，不算作答 pos。
   ⚠️ **本條只排除「卷上已印好」的算式；學生要自己寫進去的空白列式空間一律算 pos**（部分評量列式本身計分，不可丟）。不確定是印好的還是要寫的 → 套用最高總則（收進來 + `needs_human`）。
   （多份 note：「應該只有兩格，一格是算式」）
3. **重複確認格**：同一答案在卷面重複出現的純確認格，只算一格。
   （「應該只有一格」）
4. **純展示性子題**：完全無作答需求、純說明/展示的子題，不要拆出 pos。
   （「這題不應該存在」，R01-28 出現 13 次）

**規則收束句**（放在 section 末，與最高總則呼應）：「只有確定『學生／老師會用筆寫進去的空格 / 圈選格』才算 pos；確定『不是』才套用上面四條剔除；**只要不確定，一律收進來 + 標 `needs_human`，絕不靜默丟。**」

---

## 4. 三層驗證（依 recon 重訂，避開 ground-truth 缺口）

recon 發現無 corrected ground truth。**不** LLM 解析 note 當答案卷（循環污染、毒化基準）。**不** 全手建 28 份。改用：

### Layer 1 — 回歸（R01-28）
- **(a) 自動 diff** 舊 `R*.json` vs 新 `R*.json`，**排除** `R*_review.json` 已 flag 的位置 → 任一「未被 flag 的 pos」內容改變 = 回歸警示。R06/R14（0 flag）任何改動都要人看。
- **(b) targeted 人工複查**：只看 ①②③ 真正動到的那些 pos 的新輸出，確認原 flag 的錯修好、無新錯。
- **① 特例**：內容不變 → 自動 diff 應為零內容差，只驗 flag 是否正確命中。

### Layer 2 — 同分布 held-out（R29-42）
- 正常跑 Gate 2 複核；量四指標（轉錄準確 / 批改準確 / needs_human 率 / cost）有無改善。

### Layer 3 — 通用 canary（較晚，需教材到位）
- 翰林或南一 1-2 回；看是真修好，還是過擬合康軒 G1S2 排版。

### 通過 / 不通過判準
- **①**：R01-28 內容**零變動** + 對帳 flag **命中所有已知配分錯位置**（對照 `review.json` 的 `p3_` note）。
- **③**：`Σ pos === sub_q` **全綠**；R06/R14 配分**零變動**；新 flag **只落在真非均分處**（無誤報均分題）。
- **②**：R01-28 的 phantom 類 flag（對照 `p1_` note）**減少**；**`needs_human` 率可能上升屬正常**（不確定的格現在改成「收進來 + 標」而非靜默丟，這是預期行為、不算失敗）；**硬性失敗條件 = 任何 R06/R14 的真實 pos 消失**（自動 diff 抓「本來有、現在沒了」的 pos = 製造了靜默漏格）。

### 流程改進（從 R29-42 起，永久）
- Gate 2 複核完，**存整份 `R*_corrected.json`**（完整 corrected blueprint，不只 errors）→ 以後永遠有真 ground truth。

---

## 5. 成本閘（不可省）

- ① 的 code、③ 的 code、本 SPEC = **零 API 成本**。
- 任何**重跑**：估算（單回 > NT$50 先報）→ 單卷 dry-run → 10 題 canary → 全跑。週 NT$600 硬頂（`run-blueprint-batch.mjs` 已有 4 處檢查）。
- 重跑用 `--start-round / --rounds`。R01-28 連續重跑 = 同時做回歸 + 升級藍圖庫（一魚兩吃）。

---

## 6. 禁區 / git 紀律

- **不動** §11 禁區：`grading-prompt.js`(v1)、`/api/upload`、`homework_status`、`TeacherPage`。
  （`pass1-prompt.js:32` 對 `grading-prompt.js` 只是 import 工具 parser，非修改禁區 prompt 本身，OK。）
- commit **只加本 SPEC 涉及的檔案**；**絕不** `git add -A` / `git add .`，以免帶進工作區那 10 個本機 env-path 改動。用明確檔名 add。
- **不 push `origin/main`**（= Railway production 部署，需 Jason 另外授權，視為獨立 Layer 1 決策）。

---

## 7. 執行順序摘要

1. Phase 1a：① `reconcilePointSums`（零成本、零回歸風險）→ 單獨 commit。
2. Phase 1b：③ `derive-pos-points.mjs`（① 驗證之）→ 單獨 commit。
3. Phase 1c：② Pass 1 負面範例 → Jason 拍板本 SPEC §3 後，sync 到 `.js` + v0.X spec → 單獨 commit。
4. 驗證：估算 → dry-run → canary → 重跑 R01-28（Layer 1 回歸）→ R29-42（Layer 2）→ 後續 canary（Layer 3）。
