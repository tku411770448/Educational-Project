# Sprint C 啟動文件:樣本擴充(C1)+ B2 掃描工作流(C2)

> **建立日期**:2026-06-08
> **狀態**:🟢 Sprint C 待啟動(本文件 = 起跑文件,web Claude 撰寫;**等 Day 1 pre-flight 回報後正式鎖板**)
> **路線**:規模化「驗證深度」—— 先把 B1 + B1-Grade 從「1 paper × 3 stu」擴到多 paper 多 stu(C1),再串 B2 掃描工作流(C2)
> **前置文件**:`docs/SPRINT_B_CLOSURE.md`(全段狀態 §1 / 技術債 §6 / handoff §9)、`docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3(spec 主檔 §0.3 / §2.3 caveat / §7.1 / §7.2)、`docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(v0.3 baseline + 2026-06-06 user 拍板)、`docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.7.1、`docs/PROJECT_HISTORY.md` §8 鎖定 #11 / #15 / #16 / #17 / #19 / #20
> **撰寫紀律**:累積增量、不重寫;沿用 §X 編號往後加;後續調整一律往下加 §X.Y

---

## 0. 給接手 Claude / Cowork / Claude Code 的開場(30 秒讀完)

- **Sprint B 已收尾達標**(2026-06-06):B1 blueprint(v0.7.1)+ B1-Grade Pass 4(v0.3)兩個 sub-sprint 完成。s2 paper × 3 stu = 72 grade decisions,四指標 final:轉錄 97.22% / 批改 88.89% / 0 false positive / 0 false negative / 8 over-conservative / needs_human 11.1% / cost NT$2.19 張。
- **但這只建立在「1 份 paper(s2)」上**。Sprint C 的存在理由就是「驗證 B1 + B1-Grade 不只對 s2 成立」+「把單位 blueprint 經驗值量到誤差 ±20% 內」(對齊 SPRINT_B_KICKOFF §2.4 / §6 自我提問第 5 條:不用 1-2 份外推 9,000 份)。
- **Sprint C 主軸(使用者 2026-06-08 拍板)**:
  1. **C1 樣本擴充(主線,先做)** —— paper-38 × 多學生先跑通,再評估 s3。
  2. **C2 B2 掃描工作流(次線,C1 達標後啟動)** —— closure §6.2 高優先未啟動項。
- **圖標記題(月曆圈)、v0.4 spec 明文 parked**(§1.2)。
- **入場先跑 Day 1 pre-flight(§7)**:真實狀態查證(git / DB / production validator / 本機素材齊不齊),報完才進設計。對應 closure §9.4 跨電腦風險 + KICKOFF §7 紀律。

### 0.1 Day 1 pre-flight 結果(2026-06-08,假設已解)

- **假設 A → 已確認**:4 份學生卷為第38回,8 張照片皆 **20260608 09:38xx**(今天新拍),與 6/1 那 16 張舊照片完全不同批 → 無 Phase J 誤配風險。路徑見 §4。
- **假設 B → 部分解**:第38回標準答案 = `Downloads/20260601_094742.jpg`(已在手);**s3 標準答案仍未尋獲**(只擋 s3 / C1-b 次線,不擋 paper-38 主線)。
- **migration 009 → 已套用**(Supabase 已有 `assessments` 表)→ **不重跑**。
- **paper-38 Pass 2 → 不存在**(只有 Pass 1)→ C1-a 第一個收費步驟 = 跑 paper-38 Pass 2 + Guard 2。
- **待後續查(非 C1 blocker)**:production 跑 v1/v2 哪條(鎖定 #17 latent);`migrations/` vs `supabase/migrations/` 兩個 008 內容不一致(repo 衛生)。
- **動圖前安全閘**:批改花錢前,Claude Code 先 read-only 開 9 張圖核對(是第38回 / 頁序 / 手寫無紅筆 / 答案紙正確)。

### 0.2 paper-38 雙閘門完成(2026-06-09,0 API cost)

**Sprint C C1-a 第一個里程碑達成**(對齊 §3.1 第 1 條 paper-38 blueprint 雙閘門):

- **Gate 1 程式化**:`hasFullC1cEndorsement=true`(Pass 1 33 pos / 4 big_q 全 scoring 主動覆蓋 + 加總=100,Q1:18+Q2:39+Q3:18+Q4:25)
- **Gate 2 人工核可**:**33/33 全 `o` round 2 finalized**(reviewer user bbhsunbox@gmail.com,2026-06-09T14:44:38+08:00)

**hand-remap chain**(對齊 SPRINT_B_DAY3_RESULTS §4「人工修正落地 JSON 不重跑 API」pattern):Pass 1 Q1-2-d phantom 刪(30→29)+ Q2-1-circle 兩邊補 4 pos type=unknown(29→33,Q2 月曆圈 4 星期四旁路 needs_human)+ Pass 2 Q4 v0.5 → v0.7 remap(1 sub_q×5 → 5 sub_q×1,保 1:1 人對排名)。4 backup 留 logs/(audit chain)。詳 `PROJECT_HISTORY.md` §14 2026-06-08~09 條目。

**狀態**:paper-38 v0.3 正式 ready → 可進 Phase J grade 4 學生卷(§4 路徑,4 卷 × ~NT$2-3 = ~NT$8-12,4 卷 cost 預估約佔 §4 NT$12-15 範圍下限,剩餘額度仍 ~70%)。

### 0.3 paper-38 4 學生 Phase J + GT review 完成(2026-06-09,partial pass)

**Sprint C C1-a 4 學生批改 + GT 評估完成**(對齊 §3.1 第 2/3/4 條):

- **4 卷 Phase J 全跑通**(0 G8 mismatch / 0 retry / TWD 10.27 = TWD 2.57/卷,對齊 §4 預估)
- **132 row GT review 全填**(2026-06-09 user via localhost:3001 UI;pending 0 ✓)
- **4 指標 final strict view**:轉錄 97.35% / 批改 baseline 90.52% / needs_human 18.18% / cost TWD 2.57/卷 — 對齊 SPRINT_B_B1_GRADE_RESULTS_V03 §1 s2 baseline,批改 +1.63 pt / 轉錄持平

**§3.1 對齊度**:4/6 ✅ + 2/6 partial + 1/6 不嚴格觸發 → **C1-a partial pass**(批改 90.52% < 98% 目標,但 §3.4 失敗 trigger 不啟動,miss 集中在已知 + 已 surface failure mode)。

**🆕 NEW failure mode surface**(2026-06-09 user 拍板):
- 「塗改殘跡 → AI illegible」strict 3 次再現;併入既有 v0.4 illegible→學生重寫 workflow,B2 上線時做
- FE 殘缝 3 次再現(全 false negative),不嚴格觸發 PROJECT_HISTORY §10 #19-2 但補強有效性;累計 5 evidence

**完整 doc**:`docs/SPRINT_C_DAY1_RESULTS.md`(288 行,strict + loose view 並列)。

### 0.4 s3 (第40回) 雙閘門完成(2026-06-12,TWD 3.41 / 累計 36.9% gate)

**Sprint C C1-b s3 第一個里程碑達成**(對齊 §1.1 C1-b s3 次線):

- **SA 解 §0.1 假設 B partial**:s3 SA = `Downloads/20260601_095205.jpg`(第40回 SA,user 2026-06-12 拍)
- **v0.7.1 fallback 端到端第一次自然 fail case 驗證落地**(對齊 PROJECT_HISTORY §10 優先 7):0 cost 從 v0.7-phase7 raw 落地;C1b canonicalize 觸發
- **Pass 2 TWD 3.41**(1 attempt,covered=41/missing=0/matches=true,C7b canonicalize 觸發)
- **Guard 1 PASS**:blocker=0,41↔41 1:1 對齊不需 remap
- **Guard 2 41/41 全 `o` finalized**(2026-06-12T10:07:14+08:00 by user)

**本輪 = KICKOFF §1.1 C1-b 設計第一段「blueprint 雙閘門完成」**;第二段(grading)等 s3 學生卷才接(對齊 §1.1 原文「s3 學生卷使用者目前未提供 → 這輪可能只貢獻 blueprint 抽取驗證」)。

**Sample 進展**:s2 + paper-38 = 2 份 → 3 份(s2 + paper-38 + s3 第40回);學生 sample 仍 7 卷未變,5th paper + s3 學生卷(若有)未補。

**累計 cost**:**TWD 73.78 / 36.9% gate**。

**完整 doc**:`docs/PROJECT_HISTORY.md` §14 2026-06-12 條目。

**🆕 NEW naming convention surface**(user 2026-06-12):「未來代號跟實際物件對齊」(sa40 / es40 / stu1-p40);既有 s2/s3/paper-38 不回頭改;memory `feedback_naming_convention_physical_object.md`。

---

## 1. Sprint C 範圍鎖定

### 1.1 必做(範圍 in)

**C1 樣本擴充(主線)**

- **C1-a:paper-38 × 4 學生(手上素材,先做)**
  - 前置:確認第38回 blueprint(Pass 1 v0.7 + Pass 2 expected)已過雙閘門(Gate 1 程式化 + Gate 2 人工核可)。Pass 2 若未完成,先補跑 + Guard 2 人工核可(對齊鎖定 #11)。
  - 第38回 Q2 月曆圈:維持 `type=unknown / verdict=needs_human`(§1.2 parked),**排除在批改指標分母外,不擋整份**。
  - 4 份學生卷各跑 Phase I-style regression(同 s2 v0.3 流程)→ 4 × 約 33 pos ≈ 130+ grade decisions。
  - 每份完成後人工核 ground truth(transcription + verdict),對齊 closure 教訓 1「ground truth review 必要,非 nice-to-have」。
- **C1-b:s3(次線,blueprint 補完後才接批改)**
  - s3 現況(closure §6.4):Pass 1 v0.7 raw 結構好但 driver 沒落地 v0.7.1 fallback;Pass 2 v0.7-aligned 沒跑。
  - 先讓 Pass 1 v0.7.1 fallback 真實觸發落地 + 跑 Pass 2 + 人工核可,blueprint 站穩後**才**接批改(對齊 F7「s3 等 blueprint 穩」)。
  - s3 學生卷使用者**目前未提供** → s3 這輪可能只貢獻「blueprint 抽取驗證」,不一定有 grading 樣本(Day 1 回報後定）。

**C2 B2 掃描工作流(次線,C1 達標後啟動)**

- 監控本機資料夾(JPG)→ 自動上傳 → 建立 `baseline_test` row,與既有 `BaselineUploadPage` 上傳路徑**共存,不破壞**。
- 1 單元 = **2 頁**;端到端 < 2 分鐘/份。
- 跨頁圖檔合併 / `baseline_test` 跨頁儲存方案:**由 Claude Code 依真實 cost 測試挑**,本 KICKOFF 不預設(沿用 Layer 3 + 紀律 4)。

### 1.2 不做(範圍 out,明文)

- **圖標記題批改**(第38回 Q2 月曆圈 / 圖座標識別)—— parked,維持 `type=unknown → needs_human`(closure §6.5)。使用者要拉進來需另行拍板。
- **v0.4 spec** —— 預設不寫;等 Finding E 殘縫再現 1 次或 NEW workflow feature 需要才寫(closure §6.7 + user 2026-06-06 拍板)。
- **放寬 F4 / G9 / sorting cascade 紀律** —— user 2026-06-06 明文拍板維持。
- **NEW workflow feature「illegible → 學生重寫」實作** —— 跟 B2 上線綁,C2 階段才評估設計,本輪不實作(closure §7.1)。
- **候選 mode #26 修復** —— 只累積證據,不修(留後)。
- **partial credit / checkbox 細節 / prompt cache / DB schema 改動** —— v0.4+(closure §6.6)。
- **老師帳號 / 多班級 schema / 遊戲化 game_points 完整系統 / production 部署 / 商品化討論**。

### 1.3 設計禁區(沿用 closure §9.2)

- ❌ **不碰 §11 禁區**:`server/lib/grading-prompt.js`(v1)、Make.com 場景 2、`TeacherPage`、`StudentContext.jsx`、`games.config.js`、TTS、點數規則、`/api/upload`、`students`、`answer-keys`。
- ❌ **不改已穩定的 B1(v0.7.1)+ B1-Grade(v0.3)prompt / validate / grader 邏輯**(user 拍板紀律維持)。
- ❌ **不擴 `baseline_tests` 既有 column / 不動 Sprint A v2 schema**(只擴 jsonb)。
- ❌ **不 push origin/main**(Railway production;commit 在 backup branch,跟 main 同步)。
- ❌ **不靠 AI 自動 confidence score 當 verdict 等價**(對齊 F4 拍板)。
- ❌ **不引入 needs_human 之外的 partial correct 狀態**(spec §1.2 baseline 二元)。

---

## 2. 為什麼 Sprint C 主線是「樣本擴充」而不是「先做 B2」

- **經驗值是商業 roadmap 的地基**:未來總工程量 ≈ 6 年級 × 5 出版社 × 上下學期 × 3 科目 × 40-50 回 ≈ **7,200-9,000 份 blueprint**(SPRINT_B_KICKOFF §8)。能不能做、要多少人力 cost,全靠「單位 blueprint 經驗值」往上推 —— 而這個數字現在只建在 1 份 paper 上。
- **B2 不直接解鎖樣本擴充**:B2 是「學生作業照片的攝入管線」,目前樣本擴充的瓶頸不在攝入(diagnostic driver 已能跑 paper),而在 paper-38 / s3 的 blueprint 是否站穩 + 有沒有學生卷。所以先擴樣本,B2 列次線。
- **驗證時機快**:樣本擴充每跑一份就能驗(對齊 §6 自問第 2 條);B2 是工程管線,可後置而不影響「核心抽取+批改可不可信」的判斷。

---

## 3. Sprint C 收尾條件(草案,待 Day 1 回報後鎖板)

### 3.1 C1 必達

1. **paper-38 blueprint 雙閘門完成**:Pass 1 pos 抽對 ≥ 95% + Pass 2 expected 抽對 ≥ 95%(人工核;Q2 月曆圈排除在分母外)。
2. **paper-38 × 4 學生 Phase I-style regression 全跑通** + 每份 ground truth 人工核完成。
3. **四指標全報(每份 + paper-38 合計)**:轉錄準確度 / 批改準確度 / needs_human 率 / cost —— **永遠四個一起報,不可只報過濾後準確度**(measurement discipline)。
4. **paper-38 合計批改二元一致率 ≥ 98%**(對齊鎖定 #20 二元判定)。
5. **單位 blueprint 經驗值估算**寫進 `SPRINT_C_CLOSURE.md`:含**中位數時間 + cost**(人工複核時間用**實體碼錶**計,不用 DB timestamp 差)+「將誤差降到 ±20% 內所需的後續驗證步驟」。
6. **Finding E 殘縫監控**:任一份出現「AI 自信誤讀 + 無 hedge + 碰巧 match expected」→ 記錄並評估是否觸發無條件 cascade 退路(closure §6.1,再現 1 次即動)。

### 3.2 C1 早期偵測(mid-review)

- **第 2 份學生卷跑完時**做 mid-review,評估「直接跑剩 2 份」or「調整」。
- s3 是否納入本輪 grading,中途依「s3 blueprint 是否站穩 + 有無學生卷」決定。

### 3.3 C2 必達(C1 達標後)

- B2 掃描檔 → `baseline_test` row 端到端 < 2 分鐘/份,與 `BaselineUploadPage` 共存不破壞。

### 3.4 失敗 / 退回條件

- Pass 1 / Pass 2 抽對率 < 95% 且人工複核無法合理時間補正 → 停下檢查,不硬推 4 份。
- 批改二元一致率 < 98% 且 miss 集中在**非 Finding E、非 #26** 的新結構性現象 → 暫停,評估新 failure mode(對齊鎖定 #19 兩份重複觸發門檻)。

---

## 4. 本輪素材路徑(2026-06-08 已確認)

第38回學生卷 4 份(8 張,20260608 新拍,未經紅筆批改):

| 學生 | page1 | page2 |
|---|---|---|
| stu-1 | `Downloads/20260608_093810.jpg` | `Downloads/20260608_093819.jpg` |
| stu-2 | `Downloads/20260608_093831.jpg` | `Downloads/20260608_093837.jpg` |
| stu-3 | `Downloads/20260608_093849.jpg` | `Downloads/20260608_093855.jpg` |
| stu-4 | `Downloads/20260608_093908.jpg` | `Downloads/20260608_093914.jpg` |

- **第38回標準答案(Pass 2 用)**:`Downloads/20260601_094742.jpg`
- **s3 標準答案**:未尋獲 → 只擋 C1-b 次線;主線 paper-38 不受影響。
- **成本**:C1-a 約 NT$12-15(Pass 2 1 次 + 4 學生 Pass 4 × ~NT$2.19);剩餘額度約 NT$140 / 70%,足夠。每 NT$50 報一次。

---

## 5. 給每個 agent 的入場守則

### 5.1 web Claude(設計 / 裁決 / Layer 1-2 對齊)
- 先讀 `SPRINT_B_CLOSURE.md`(§1 / §6 / §8 / §9)再動。
- **不要重新評估 Sprint B 結論**(已達標)。
- 使用者拋新觀察時,先停下判斷是不是又一次「使用者比 AI 早一步」(closure §8 模式)。
- Layer 2 給「我推薦 X + 一句話理由」,使用者預設採用;未選方案寫進文件留痕。
- **每輪推理/裁決結束附一段可複製貼給 Claude Code 的機械條件式指令區塊**(該做/不該做明列)。

### 5.2 Claude Code(code / DB / git / Layer 3 落地)
- **Day 1 先跑 §7 pre-flight**(真實狀態查證),報完才進設計。
- 任何新 prompt / spec 草稿先在 repo 提 .md 給使用者過再進 code。
- 嚴守 §1.3 禁區;`grading-prompt.js`(v1)絕對不動;**不 push origin/main**。
- 指令用機械條件,不用軟性指示(軟性指示會被超譯)。
- 跑任何 API 前先估 cost,> NT$50 報使用者等核可(對齊 sprint-handoff-protocol cost gate)。

### 5.3 Cowork(UI 補修支援,本輪次要)
- 主要支援:四指標顯示 / ground truth 複核 UI(若需要)。不動批改 pipeline 與 prompt。

---

## 6. 元教訓 self-check(動手前主動問自己)

1. 這步在 production(7,200-9,000 blueprint)會擴展不出去嗎?
2. 我做這件事的好壞,什麼時候能驗證?要等很久就該換順序。
3. 我量的指標會不會被隱形現象騙過?(對齊 #26 / Finding E 自信誤讀)
4. 我預設的工作流程 / 事實本身,有沒有可能是錯的?(對齊 closure §8 #12-15 模式)
5. 我量的經驗值樣本夠不夠讓誤差落在 ±20% 內?還是在用 1-2 份外推 9,000 份?

---

## 7. Day 1 pre-flight checklist(Claude Code 第一天跑,報使用者後才進設計)

進設計前必須先查真實狀態(不憑文件推斷):

- [ ] **git 狀態**:`git branch --show-current` / `git status` / `git log --oneline -25` / `git tag --list` —— 確認 28 個未 push commit 在哪個 branch、是否仍未 push origin/main。
- [ ] **PROJECT_HISTORY 同步**:對 **live repo** grep §8 鎖定行號(#11/#15/#16/#17/#19/#20),確認本機更新版(含 §15 / Sprint A ✅ / Sprint B milestone / §10 優先 7+8)是否已 commit。(project knowledge 副本仍停 v5,以 live repo 為準。)
- [ ] **production validator 版本**:Railway 當下跑 v1 還是 v2(技術債 #1)。
- [ ] **DB 現況**:`baseline_tests` / `blueprints` / `assessments` 真實 schema;**migration 009 是否已 apply**(schema_version?是否已有 `assessments` 表?)—— 已 apply 就**不要重跑**。
- [ ] **本機素材盤點**(對齊本文件假設 A / B):
  - 第38回 Pass 1 v0.7 output、Pass 2 output(有沒有?過雙閘了嗎?)
  - s3 Pass 1 v0.7 raw、Pass 2(有沒有跑?)、s3 標準答案影像在不在本機
  - s2 blueprint(雙閘門 hybrid evidence)位置
  - diagnostic scripts:`build_hybrid_pass2.mjs` / `run_sprint_b_b1_day3.mjs` / `smoke_sprint_b_b1.mjs` / Guard 2 builder 是否都在
  - `logs/` 內現有 Pass 1/2/4 output 清單
- [ ] **學生卷上傳路徑**:確認第38回 4 份學生卷(使用者手上)要走哪條路進系統(現有 `BaselineUploadPage` / driver 手動指路徑)。
- [ ] **smoke test 現況**:跑一次確認仍 239/239 全綠(無 cost,本機)。
- [ ] **報真實狀態給使用者後才進設計;本階段不跑任何收費 API、不動任何檔案、不 push。**

---

## 8. 交互參照

- `docs/SPRINT_B_CLOSURE.md` §1 達標 / §6 技術債 / §9 handoff 注意事項
- `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3 §0.3 危險度順序 / §2.3 caveat 誠實版 / §7.1 caveat / §7.2 set-builder formula
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` 四指標 final + 2026-06-06 ground truth + user 拍板
- `docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.7.1(B1 spec;v0.7 scoring extraction 教訓)
- `docs/PROJECT_HISTORY.md` §8 鎖定 #11/#15/#16/#17/#19/#20 / §10 優先 7+8 / §14 Sprint B milestone
- `supabase/migrations/009_sprint_a_v2_assessments_and_points.sql`(技術債 #3)

---

*End of SPRINT_C_KICKOFF.md(草稿;Day 1 pre-flight 回報後鎖板)*
