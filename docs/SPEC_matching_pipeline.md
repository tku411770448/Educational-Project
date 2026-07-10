# SPEC — 連連看(matching)題型管線

狀態:web Claude review 版 → **Jason 已拍板「現在做」(2026-06-27)** → Claude Code 跑 Boot Sequence + Pre-Work 5 閘門、對照 PROJECT_HISTORY §8/§11 無衝突後實作。
分支:`feature/matching-pipeline`(**從 main 開新 branch**;不要在 `feature/r29-r42-v08-baseline` 上做)。
前置:Phase 0 偵察已完成(本檔 §0 引用其事實)。
落地位置:本檔請放入 repo `docs/`(Claude Code 讀不到 Project Knowledge,只讀 repo `docs/`)。

---

## 0. 背景與事實基礎(來自 R13 偵察,不可推翻)

**失效層級已確認 = 結構/schema 缺口,非感知失敗。**
Pass 1 認得出連連看(主動標 unknown + flag「左欄與右欄連線配對」);Pass 2 內部 notes 也讀得懂「左側 X 與右側對應圖形之間的連線」。但 Pass 2 只有 3 個 expected mode,沒有欄位能表達「配對關係」,只好把連線硬塞成 checkbox。**AI 看得出來、讀得懂,壞掉的是「沒有資料結構記下這條線連到哪」。**

偵察確認的現況事實:
- pipeline 用 `sub_q.type`(**不是 `question_type`**;`question_type` 全 repo 0 hit)。
- Pass 2 `expected` 只有 3 mode(`pass2-prompt.js` L74–80):`exact` / `acceptable` / `checkbox`。
- 無 `matching` mode、無 `pairs` / `student_pairs` / `correct_pairs` 任何配對欄位。
- `pass4-grader.js` 對 unknown type → 一律 `needs_human`,**無 matching 分支**。
- `grading-prompt.js`(v1)L101 有舊 matching 邏輯 = **§11 禁區,新 pipeline 沒接,本 SPEC 完全不碰**。
- Pass 1 對連連看現行行為:標 `type="unknown"` + `flagged_items(reason="unknown_type")` + `ambiguous_pos_count`(「連線無明確格子,pos 數認定需人工」)。
- Pass 2 對連連看現行行為:4 個 pos 全被當 `kind=checkbox` / `expected={mode:"checkbox", expected:"checked"}`。
- 老師 review 原意:**「連連看的答案應該用數字標示要對應到哪個圖片」**。

設計方向(Jason 2026-06-27 拍板):**依靠 VLM 直讀連線,先排除已知結構問題;CV(含協作者幾何 CV 提案)只在 VLM 證明讀不出交叉線時才當後備,本 SPEC 不含任何 CV。**

### 0.1 作答法決策(Jason 2026-06-27)— 連連看「寫代號」作答法 → **暫緩,不採用**

**狀態:暫緩(2026-06-27)。** 曾考慮在 Jason 自有安親班讓學生「寫代號」(右欄編標籤、左項旁寫對應代號)取代畫線,把讀線降為單字 OCR。**經評估執行困難(要全年段學生照同一標序標籤、卷面印的「連起來」與新指示衝突、學生自標帶回標序噪音並製造 case-4),Jason 決定暫緩、留待未來想清楚再議。**

**對本 SPEC 的影響(關鍵,不要把該停的和不該停的一起停):**
- **作答法是『學生怎麼答』的優化層,不是 matching 結構修法本身。** 暫緩它**不取消** matching 結構修法(§1–§5 主體):因為連連看的預設、以及出版社印製卷的唯一可能,本來就是**學生畫線**;而結構修法正是讓「畫線的連連看」**從『全部 unknown → needs_human』變成可批改**的東西。
- 因此:**學生輸入假設回到「畫線」。Pass 4 以『讀線』為主路徑(原 §5 的 B 路徑),寫代號路徑(原 §5 的 A 路徑)整段標為 deferred、保留在 SPEC 供未來復活,本期不啟用。**
- `right_options` 的標籤仍要保留,但**純內部用**(讓 Pass 2 記「左① → 右項 X」、Pass 4 表達線連到哪項);學生看不到、也不寫,所以「用字母還是數字」是內部選擇,對學生無影響。

**未來復活此作答法時的已知結論(留存,免得重想):**
- 自製教材 → **預印標籤**最乾淨(純單字 OCR、近零審核、無標序 case-4);學生自標只拿部分紅利且帶回標序噪音。
- 真要做,優先做預印路線,別走學生自標。
- 何時值得復活,取決於**先把畫線路徑的 needs_human 率量出來**(見下方決策待辦):若畫線審核率可接受,可能根本不需要改作答法。

> 範圍提醒:本段僅關作答法。圈選的類比作法併入 §9 圈選偵察評估,不在本 SPEC。

---

## 1. 建模決策(本 SPEC 的地基,實作不可偏離)

- **一個「左欄項目」= 一個 pos**,`pos.kind = "match_from"`。`pos_id` 與題號對齊(§8 鎖定)。
- **pos 數 = 左欄項目數**。這解決 `ambiguous_pos_count`:**數左欄項目,不數線**。
- **右欄項目枚舉成帶 label 的選項集**,存在 sub_q 層;label 是 Pass 1 指派的內部正規標籤(甲乙丙… 或 1,2,3…),用途是當配對目標。
- **每個 match_from pos 的答案 = 它連到的右欄項目 label。**
- **答案有兩種輸入模態(對齊 §0.1)**:① **寫代號**(學生在左項旁寫右欄 label)= 主要、易讀;② **畫線**(學生畫線連到右項)= fallback、難讀。兩者最終都歸結成同一個 `student_target`(一個右欄 label),所以建模不變,差別只在 Pass 4 怎麼讀(見 §5)。
- **標籤集全程單一**:`right_options` 的 label、標準答案的 `target`、學生寫的代號,三者**必須用同一套標籤**(例如都用 ABCD)。Pass 1 指派 label 時,若卷上已印標籤就**沿用卷上的**;若未印,Pass 1 自行指派的 label 必須與 §0.1 開放問題敲定的學生作答標籤一致。
- **預設一對一**(每個左欄項目剛好連一個右欄項目);多對/一對多視為 edge case → flag + needs_human,本期不展開保證。
- 對齊老師原意(用標籤指出對應到哪個圖片)。

**為什麼選這個建模(而非 sub_q 層放 pairs 陣列):**
完美套進既有 per-pos 架構 → ① 配分(Pass 3)不用改,pos 照常分分數;② 批改(Pass 4)走 per-pos 比對,「無序集合」自然成立(每 pos 獨立);③ needs_human 掛在 pos 層(既有機制,不必新建 pair-level 旗標);④ 不碰座標,避開「座標式批改」鎖定拒絕項。

---

## 2. Pass 1(拆格)變更

> change-control:本 SPEC = web Claude review 版;落地時 Claude Code 同步更新 pass1 prompt 的版號與對應 spec 註記,不可只改 `.js` 不記版本。

- 新增 `sub_q.type = "matching"` 的辨識,**務必保守**:只有明確呈現「左欄 / 右欄、學生畫線配對」的題目才歸 matching。**不確定 → 維持現行行為(`unknown` + flag),絕不把一般題靜默改判成 matching**(這是本 SPEC 最大的回歸風險來源)。

- **辨識信號(綜合判斷,結構為主、文字為輔;2026-06-27 Jason 提案納入)**
  - **主要信號(結構,判定主依據)**:版面呈現左、右兩欄(或兩組)項目,且學生以畫線把兩欄項目兩兩相連。
  - **輔助信號(指令文字,佐證用)**:題目指令出現「連」「連起來」「連到」「連連看」「配對」「對應」「相連」等用語。
  - **務必排除的誤判語境**:「連」出現在非配對語境時**不算** matching,例如「連續」(連續的數)、「連加 / 連減」、幾何的「相連 / 連接兩點」、文字題的「連同」或人名。
  - **判定規則**:結構信號成立 + 文字信號佐證 → matching;**只有文字信號、無兩欄畫線結構 → 不是 matching**(這是防連續題被誤判的關鍵);兩者皆弱或衝突 → 維持 `unknown` + flag,絕不靜默改判。
  - **注意(VLM 行為)**:這是給 VLM 的語意提示,不是字串比對。prompt 寫法須是「指令動詞 ＋ 兩欄畫線結構」一起判,不可寫成「出現某字即判定」。結構為主也讓辨識在不同出版社排版上更穩(對齊 §6 Layer 3 通用 canary)。
- matching sub_q 的輸出結構(additive,新欄位):
  - `sub_q.right_options: [{ "label": "A", "desc": "正方形" }, ...]`(枚舉右欄;**label 由 Pass 1 依位置規則指派:由上而下 = A, B, C, D…**;右欄若分多列,順序規則需在 prompt 寫死)。
  - **這些 label 純內部識別用**(作答法已暫緩,§0.1):學生看不到、也不寫;只用來讓 Pass 2 記「左① → 右項 A」、Pass 4 表達「線連到哪一項」。標籤用 ABCD 或其他符號皆可,只要藍圖內一致。
  - `answer_positions`:每個左欄項目一個 pos:
    `{ "pos_id": "Q1-1", "kind": "match_from", "left_item": "<左欄項目描述>", ... }`
- **僅在已確認是 matching 時**,停用對連連看硬塞 checkbox / 丟 unknown 的舊行為。
- 保留最高總則:**不確定某子題是不是 matching,或不確定左欄有幾項 → 收進來標 `needs_human`,寧可人工判,絕不靜默丟。**

---

## 3. Pass 2(填答)變更 — 新增第 4 個 mode(additive,向後相容)

- 新 mode(一對一):`{ "mode": "matching", "target": "<右欄 label>" }`
- 多對 edge case:`{ "mode": "matching", "targets": ["甲","丙"] }` + flag(**本期只 flag,不保證準確**)
- 對每個 `match_from` pos:填它**應該**連到的右欄 label(來自標準答案)。
- 無法確定標準配對 → `expected = null` + `extraction_notes.flagged_positions[]`,**新增 reason `"matching_ambiguous"`**(擴充現有 reason 集 `missing_from_answer_key / blank / illegible / ambiguous / other`)。
- **向後相容**:舊 `R*.json` 不含此 mode,驗證照舊通過(純 additive)。

> **schema 約束檢查(實作前必做)**:確認 `mode` / `kind` 是否被 DB enum 或 zod `strict` enum 限制。
> - 若是 → 用**新編號 migration / additive 擴充** enum,**絕不編輯舊 migration**。
> - 若否(只是字串)→ 直接加,無 migration。
> 先確認再動,不要假設。

---

## 4. Pass 3(配分) — **不改,僅驗證**

- `match_from` pos 對配分而言是普通 pos。TR1 已落地的 `reconcilePointSums` / `derive-pos-points.mjs` 應原樣運作(`P` 分 / `N` 個左欄項目,整數均分;不均 → 既有 flag)。
- Claude Code 只需**驗證**:matching sub_q 能跑過 Pass 3 對帳閘、`pos.points` 正確寫入。
- **不新增任何 Pass 3 邏輯。**

---

## 5. Pass 4(批改學生卷)變更 — 新增 matching 比對分支

- 對 `kind = "match_from"` 的 pos,VLM 取得 `student_target`(輸入假設 = **學生畫線**,見 §0.1):
  - **(B) 畫線(主路徑;本期實作)**:讀學生這條線連到哪個右欄項目 → 對應到藍圖 `right_options` 的內部 label → `student_target`。線**無法 100% 確認**連到哪 → `needs_human`,reason `"matching_line_ambiguous"`;**絕不猜**。
  - **(D) 未作答**:沒線、左項旁也空白 → 視為未作答(沿用既有空白處理)。
  - **(A) 寫代號 — ⏸️ deferred,本期不實作**:作答法已暫緩(§0.1)。以下保留供未來復活,**現在不寫 code**:學生照範例自標時,讀左項旁代號 → 驗證學生右欄標序 → canonical 直接比、非 canonical 回推、回推不了或代號非法 → needs_human;完全沒標右欄只能假設正規標序(高風險、盲審抽樣)。
  - **(C) 線與代號並存 — ⏸️ deferred**:屬作答法情境,隨 (A) 一起 deferred。本期只有畫線,不會遇到。
- 比對:`student_target === expected.target` → `correct` / `incorrect`。
- **非對稱保守(對齊既有原則 + case-4)**:只有 student_target 明確時才可判 `correct`;畫線追蹤不明 → `needs_human`,絕不猜。
- 移除「matching → unknown → 一律 needs_human」的舊 fallback,改走上面分支。
- **驗證器檢查(同 §10 schema 調查精神)**:Claude Code 落地 Pass 4 前須確認 `pass4-grading-validate.js`(或對應檔)是否有 verdict-reason 的嚴格 Set;若有,additive 擴入本期會用到的 reason(`matching_line_ambiguous`;deferred 的 reason 等復活時再加),與該 commit 同推,否則新 reason 進不來。
- pos 層 verdict 的 `needs_human` 沿用 `pass4-grading-validate.js` 既有機制(學生卷批改階段本來就有)。

---

## 6. 四指標 + 三層驗證(對齊鎖定的驗證序列)

**四指標永遠一起報**(轉錄準確度 / 批改準確度 / needs_human 率 / cost);matching pos 標 `needs_human` 者**不算進批改準確度分母**(對齊既有「uncertain 不入分母」)。

**Layer 1 — 回歸(R01–28)**
- 自動 diff 舊 vs 新 `R*.json`,排除已被 `R*_review.json` flag 的位置。
- **硬性通過條件**:所有**非 matching** pos 內容零變動(尤其 R06 / R14 控制組零變動)。**任何一般題被改判成 matching = 回歸,停手回報。**
- **R13 預期變動**:Q1-1~Q1-4 從 `checkbox` 變成 `type=matching` / `kind=match_from` + 正確 `target`。人工確認這 4 個 pos 修對。

**Layer 2 — 同分布 held-out(R29–42)**
- 若出現 matching 題 → 量四指標。
- R29–42 是**凍結 held-out**,照常跑 Gate 2,**勿污染**。

**Layer 3 — 通用 canary(較晚,需教材)**
- 翰林 / 南一含連連看的卷 1–2 份 → 驗是否過擬合康軒排版。

**誠實前提**:matching 在現有 R01–42 稀少(已知僅 R13)。所以主要證據來自 **R13 + 主動到藍圖庫找 matching 樣本**,不是大數量統計。

**合成資料紀律(對齊鎖定)**
- **可**建一份合成 matching fixture 做「比對邏輯的單元 / 回歸測試」(grading logic injection,鎖定允許的合法用途)。
- **不可**用合成 matching 卷量準確度(鎖定:合成資料對準確度無效)。

**case-4 殘餘風險(明寫,不可省)**
- 「自信誤讀卻巧合正確」= 不觸發信心旗標的假性正確,商業上最危險。
- **本期輸入 = 學生畫線(§0.1 作答法已暫緩)**,所以 case-4 主要的窩就是**畫線追錯卻落在正確答案上**(交叉線尤甚)。
- 要求:`correct` 只在 student_target 明確時給;畫線追蹤不明 → 一律 `needs_human`,絕不猜。
- **盲審佇列應特別抽樣「畫線判 correct」的 pos** —— 不可只靠 VLM 自報信心。
- (作答法未來若復活,學生自標的標序 case-4 風險見 §0.1,屆時一併納入盲審。)

---

## 7. 成本閘(不可省)

- 本 SPEC 的 code = 零 API 成本。
- 任何重跑順序:**估算(單回 > NT$50 先報)→ 單卷 dry-run(先跑 R13)→ 10 題 canary → 全跑**。週 NT$600 硬頂、每消耗 NT$100 回報。
- matching 樣本少,預估成本低,但閘門照走、先報數字等 Jason 點頭。

---

## 8. 禁區 / git 紀律

- **不碰 §11 禁區**:`grading-prompt.js`(v1,含其舊 matching 邏輯)、`/api/upload`、`homework_status`、`TeacherPage`、`StudentContext.jsx`、`games.config.js`、TTS、點數規則。
- **結果 schema 頂層扁平 + 巢狀 result 物件(§8 鎖定)不重組**;本 SPEC 只 additive 加 mode / kind / 欄位。
- commit **只加本 SPEC 涉及的檔案**;**絕不 `git add -A` / `git add .`**(working tree 那 10 個 env-path 改動不入任何 commit,用明確檔名 add)。
- **不 push `origin/main`**(= Railway production 部署,需 Jason 另外授權,獨立 Layer 1 決策)。
- migration 一律**新編號檔**,不改舊檔。
- **不在 `feature/r29-r42-v08-baseline` 上做**;開 `feature/matching-pipeline`。**PR #8 是獨立軌道,照原訂等 audit,與本 SPEC 無關。**

---

## 9. 非目標(本期明確不做)

- **不做 OpenCV / 任何 CV / 新套件**(VLM 直讀證明讀不出交叉線之前不上;這是 Jason 的方向決定)。
- 不碰其他題型(圈選 / 塗黑 / 排序…)。**註(2026-06-27 Jason 提案延伸)**:圈選類日後可沿用同款「文字信號(圈 / 圈出 / 圈選)＋ 結構信號」的辨識原則,但有三點不同須留意——① 圈選是**不同的建模問題**(從選項集合圈出**子集合** = subset selection,與 matching 的 per-pos label 不同);② 文字信號更吵(圓圈 / 圈圈),且涵蓋不全(還有塗黑說「塗」、勾選說「勾」);③ 既有 `checkbox` mode 可能已部分涵蓋(每選項一個 checkbox)、也可能需新 mode。**因此圈選不在本 SPEC 併做**(一次一個目標,避免拖累 matching 驗證);先做一份像 R13 那樣的圈選偵察確認現況,再決定是否需要新 schema。
- 不做多對多的通用解(僅 flag edge case)。
- 不改 Pass 3 配分邏輯。
- 不上 production。

---

## 10. 執行順序摘要

1. Boot Sequence + Pre-Work 5 閘門(回報 git log / tag / status / branch + 複述會碰到的 §8/§11)。
2. 確認 schema 約束(DB enum / zod strict?)→ 決定是否需新編號 migration。
3. Pass 1:matching 辨識(保守)+ `right_options` + `match_from` pos(單獨 commit)。
4. Pass 2:第 4 mode `matching` + reason `matching_ambiguous`(單獨 commit;change-control 同步版號)。
5. Pass 4:matching 比對分支 + 非對稱保守(單獨 commit)。
6. 合成 fixture:比對邏輯回歸 / 單元測試(零 API 成本)。
7. R13 dry-run:估算 → 跑 → 人工確認 4 個 pos 修對 + Pass 3 對帳過。
8. Layer 1 回歸:R01–28 自動 diff(R06 / R14 零變動)。
9. 四指標報告 → 交 Jason。
10. (Jason 決定後)Layer 2 / Layer 3。

---

## 11. 驗收(收尾條件)

- R13 Q1 的 4 個 pos 正確標 `type=matching` / `kind=match_from` + 正確 `target`,人工確認修對。
- R01–28 非 matching pos **零變動**(回歸通過);R06 / R14 控制組零變動。
- 合成 fixture 比對邏輯測試通過。
- 四指標一起報(不挑好看子集)。
- 零 §11 禁區改動、零 push `origin/main`。
- (誠實記錄)held-out / canary 的 matching 樣本若不足,在報告明寫「matching 證據基數小,僅 R13 + N 份」,不假裝統計顯著。
