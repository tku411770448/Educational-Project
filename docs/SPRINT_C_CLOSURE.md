# Sprint C CLOSURE — C1-a 規模化驗證收尾 + 5th paper / s3 / B2 / v0.4 handoff

> **建立日期**:2026-06-09
> **狀態**:🟡 Sprint C **部分收尾** — C1-a 達 partial pass（§3.1 4/6 條 ✅）;C1-b（s3）卡標答未啟動;C2（B2）次線未啟動。**本檔不打 `v1-sprintC-done` tag**(Sprint C 未全完),僅打包 C1-a 里程碑 + carried-forward。
> **誰寫的**:web Claude（本 session,C1-a 跑完 + GT review 對齊後）
> **誰讀的**:下個 session（Claude Code / web Claude）接 5th paper / s3 / B2 / v0.4
> **前置文件**:`docs/SPRINT_C_KICKOFF.md`（§3.1 收尾條件 / §1.3 禁區 / §6 元教訓）、`docs/SPRINT_C_DAY1_RESULTS.md`（四指標 + Finding 細項,288 行）、`docs/SPRINT_B_CLOSURE.md`（Sprint B 達標基準 + §8 教訓 1-7）
> **撰寫紀律**:累積增量、沿用 §X 編號;後續調整往下加 §X.Y

---

## 1. C1-a 達標摘要

Sprint C 主線 C1-a（paper-38 × 4 學生規模化驗證）於 2026-06-09 跑完並完成 GT review。**這是把「單位 blueprint 經驗值」從 1 份 paper（s2）擴到 2 份（s2 + paper-38）的第一步**,對齊 KICKOFF §0「不用 1-2 份外推 9,000 份」的存在理由。

| 子項 | 範圍 | 狀態 |
|---|---|---|
| C1-a blueprint 雙閘門 | paper-38 Pass 1 33 pos + Pass 2 expected | ✅ Gate 1 程式化 + Gate 2 人工 33/33 全 `o`（2026-06-09 commit `081b212`）|
| C1-a 4 學生批改 + GT | 4 卷 × 33 pos = 132 grade decisions | ✅ 全跑通（0 G8 mismatch / 0 retry）+ 132 row GT review 全填 pending 0 |
| C1-b s3 | s3 blueprint 補完 + 批改 | ⏳ **未啟動** — s3 標準答案仍未尋獲（KICKOFF §0.1 假設 B partial）,只擋次線 |
| C2 B2 掃描工作流 | 監控資料夾 → baseline_test row | ⏳ **未啟動** — 次線,樣本擴充穩定後才啟動 |

**Cost gate**:本輪 TWD 10.27;累計 **TWD 70.37 / NT$200 = 35.2% gate**（對齊 KICKOFF §4 預估 35-38%）;剩餘 ~TWD 130 / 65% 給 5th paper / s3 / B2 / v0.4。

**0 push origin/main**（對齊 §1.3 + Sprint B closure §9.2）。

---

## 2. §3.1 收尾條件逐條對照（誠實版）

| §3.1 收尾條件 | 目標 | 實際 | 達標 |
|---|---|---|---|
| 1. blueprint 雙閘門 | Pass 1 ≥95% + Pass 2 ≥95% | Gate 1=true（33 pos）+ Gate 2 33/33 | ✅ |
| 2. 4 學生 regression + GT 人工核 | yes | 4/4 跑通 + 132 row GT 全填 | ✅ |
| 3. 四指標全報 | 永遠 4 個一起 | strict + loose 並列（§3）| ✅ |
| **4. 批改二元一致率 ≥ 98%** | ≥98% | strict 90.52% / loose 93.97% | ❌ **未達** |
| 5. 單位 blueprint 經驗值寫進 closure | 中位數時間+cost + ±20% 收法 | 本檔 §5 | ⚠️ 數字有,但 ±20% 未收（見 §5 / §6）|
| 6. Finding E 殘縫監控 | 任 1 次假性正確 → 觸發 #19-2 | 3 次再現全 false negative,非假性正確 | ⚠️ 不嚴格觸發 |

**判定:C1-a = partial pass**（4/6 ✅ + 2/6 partial）。§3.4 失敗/退回 trigger **不啟動**:批改 < 98% 的 miss 集中在「已知 + 已 surface」failure mode（非未知新結構性現象),理由見 §3 miss 分解 + §6。

---

## 3. 四指標 final（strict 為主,loose 並列）

對齊 spec §7.2 set-builder formula + 2026-06-09 user GT review（132 row）。

| 指標 | strict | loose | vs s2 v0.3（strict）|
|---|---|---|---|
| 轉錄準確度（塗改排除分母）| **97.35%**（110/113）| 97.39%（112/115）| s2 97.22%,+0.13 pt（持平）|
| 批改準確度 baseline | **90.52%**（105/116）| 93.97%（109/116）| s2 88.89%,+1.63 pt（微高）|
| needs_human 率 | **18.18%**（24/132）| 15.15%（20/132）| s2 11.1%,+7.08 pt（主要 img_bypass 16=12.1% 拉高;扣掉 strict needs_human 6.06% 反低於 s2）|
| cost / 卷 | **TWD 2.57** | 同 | s2 NT$2.19,+17%（33 pos vs 24 pos）|

**strict 為 doc 主軸**（對齊 v0.3 spec 嚴格定義,可直接比 s2 baseline）;**loose 為註解 view**（把「code:nh 但 GT 可判」算 match,虛高 ~3.5 pt,不可直接比 s2）。

**批改 90.52% 的 11 個 miss 分解（重要）**:11 = 3 Finding E（false negative,系統判太嚴）+ 3 塗改（needs_human）+ 5 G9 hedge cascade（needs_human）。即 **8 個過度保守（系統舉手）+ 3 個 false negative + 0 個 false positive**。換言之,90.52% 的損失幾乎全在「安全方向」(系統太謹慎),不是「危險方向」(悄悄放行)。

---

## 4. Findings

### 4.1 🆕 NEW failure mode:塗改殘跡 → AI illegible（2026-06-09 user surface）

user 拍板:「這份還有未來兩份試卷都會有這問題。學生塗改答案 → 紙上同時有新舊答案的淺筆跡。**未來會很常見,得想辦法解決。**」

| # | stu | pos | AI raw | flag | 學生實寫 | expected |
|---|---|---|---|---|---|---|
| 1 | stu-2 | Q2-2-b | null | illegible | `1`（塗改前可能 22）| 22 |
| 2 | stu-3 | Q2-3-c | null | illegible「難確認 70 or 30」| `20`（塗改）| 30 |
| 3 | stu-4 | Q2-3-c | null | illegible「無法排除擦改可能」| `20`（塗改）| 30 |

- 與既有「字跡潦草」illegible 的差別:根因不同（學生改答案留淺印 vs 書寫不工整）,但 **AI 行為 endpoint 相同**（flag illegible → cascade needs_human）。spec 部分涵蓋（AI flag 同款,但根因 spec 沒明文）。
- **stu-4 Q2-3-c AI 自報「無法排除擦改可能」**:超出 spec §0.3 預期的 audit 行為,AI 自己推到塗改根因 → 佐證 user surface 為實證真實現象。
- 落地:併入既有 memory `project_b1grade_v04_workflow_feature.md`「illegible → 學生重寫 workflow」,**B2 上線時做**（v0.4 spec 不立刻寫,對齊 user 2026-06-06 紀律維持）。

### 4.2 case-4 假性正確（塗改方向）— 經 user 人工對圖驗證,這 4 卷已關閉

本 session 對齊出的關鍵點。塗改殘跡邏輯上可往兩個方向出錯:

- 讀錯但跟標答仍不一樣 → 正確判錯（false negative,**看得到,系統太嚴**）
- **讀錯但碰巧跟標答一樣 → 錯誤判對（false positive / 假性正確,看不到,系統太鬆）← 商業上最危險**

第二種正是 Finding E /「假性正確」,只是根因從「AI 過度自信」換成「物理筆跡重疊」。**user 2026-06-09 GT review 時,對 AI 判「對」（code:correct）那堆,是逐格開學生原始照片、確認「AI 讀值 == 學生實寫」才留空同意的**（介面直接顯示學生原始檔照片）。推論:該格 AI 判對 ⇒ AI 讀值 == 標準答案;user 又確認 AI 讀值 == 學生實寫 ⇒ 學生實寫 == 標準答案 ⇒ 真的對,非假性正確。

→ **這 4 卷的 case-4（塗改造成的假性正確）已由人工對圖驗證關閉**（74 個 clean 全經此核對）。

**殘餘風險（窄尾,未來新卷要盯,非現在的洞）**:
1. 某塗改痕跡模糊到連仔細的人都跟 AI 讀成同一個錯方向 → 但 §4.1 那 3 個真正模糊的塗改 AI 都已 flag illegible → 進 needs_human,**沒留在「判對」堆**;夠模糊到能騙人的大多已被擋去人工。
2. caveat 6:AI 判「錯」→ user 因時間有限接受成 stu_err 那堆（31 strict）未逐格對圖。萬一有漏抓,漏的是 **false negative（系統太嚴）**,頂多讓 90.52% 偏樂觀一點,**不會藏假性正確**（假性正確只可能在「判對」堆,而那堆已核）。

### 4.3 Finding E 殘縫 — 累計 5 evidence,Sprint C 無新嚴格觸發

- Sprint C C1-a 3 次 FE 全 **false negative**（code:incorrect + GT:correct）+ 1 次巧合 incorrect → **不嚴格觸發** PROJECT_HISTORY §10 #19-2（嚴格觸發限「假性正確 = false positive」）。
- 累計 FE evidence 5 次（含 Sprint B v0.2 那 1 次 false positive 嚴格觸發過 → user 拍 v0.3 保留紀律,殘縫為已知）;Sprint C 沒新增嚴格觸發。
- Sprint C 樣本擴充 priority（留下個 sprint）:**特別觀察排序題 confident-misread 假性正確**（對齊 §10 #19-1）。

---

## 5. 單位 blueprint 經驗值（§3.1 #5 deliverable）

| 項 | paper-38（33 pos）| s2（24 pos）| 備註 |
|---|---|---|---|
| 中位數 cost / 卷 | TWD 2.57 | NT$2.19 | +17%;cost 隨 pos 數增加（pos +37.5% / cost +17%,effective）|
| 中位數人工 GT 時間 / 卷 | ~5-10 min（實體碼錶）| 待補 s2 比 | KICKOFF §3.1 #5 要求**實體碼錶**計,非 DB timestamp 差 |
| Pass 4 API 時間 / 卷 | ~60s | ~同 | — |

**±20% 收法（誠實）**:目前 s2 + paper-38 = **2 份 paper / 7 學生 total**,仍是「1-2 份外推 9,000 份」基數,**±20% 收不了**。要收到 ±20%,後續需:
1. 第 5 paper（含排序題 + 圖標記題 + 多大題的 sample,同時驗 FE 嚴格觸發 + 塗改頻率）;
2. s3（標答尋獲後）;
3. 累積到 cost / 時間 中位數的離散度落入 ±20% 才算收。

---

## 6. 誠實的 gap（未達標 / 未解,留 handoff）

1. **§3.1 #4 批改 98% 未達**:strict 90.52%。但 11 miss 中 8 過度保守 + 3 false negative + **0 false positive**(§3),損失在安全方向。
2. **±20% 經驗值未收**:2 份 paper 不夠（§5）。
3. **塗改頻率未量化**:這 4 卷 3/132 = 2.27%,但不知是 paper-38 特有還是全 paper 共通（需更多卷）。
4. **⚠️ 框架層最重要的一點 — case-4 這次是「人工對圖」關掉的,不可規模化**:
   - §4.2 的 case-4 關閉,靠的是 user 一格一格用眼睛核 74 個判對格。
   - 但 roadmap 是 7,200–9,000 份 blueprint + B2 自動化 → 目標就是**沒有人逐張核每一張**。一旦抽掉 user 這雙眼睛,塗改造成的假性正確會重新變回真風險。
   - 所以這個 failure mode 真正的解不在「再多核幾卷」,而在 **v0.4 / B2 那條**（學生重寫 / 影像前處理擦掉殘跡 / 老師端 dashboard）—— 那才是「無人逐張核時,誰擋 case-4」的答案。**對齊 KICKOFF §6 自問第 1 條「這步在 production 擴展得出去嗎」**。

---

## 7. Carried-forward / 下個 sprint 候選

| 項 | 觸發 / 前置 | cost 估 |
|---|---|---|
| 第 5 paper 擴 sample | ±20% 經驗值 + 塗改頻率 + FE 嚴格觸發觀察 | ~TWD 15-20 / 卷 × N 學生 |
| C1-b s3 | s3 標答尋獲 → Pass 1 v0.7.1 fallback 落地 + Pass 2 + 人工核 | 不確定（標答未尋獲）|
| C2 B2 掃描工作流 | 樣本擴充穩定後 | 高（UI + DB + 通知）|
| v0.4「illegible / 塗改 → 學生重寫」workflow | B2 上線時做 | 含 B2 |

**延後 / 不做（對齊 KICKOFF §1.2）**:圖標記題批改、v0.4 spec（除非 FE 假性正確再現 1 次嚴格 case）、放寬 F4 / G9 / cascade、候選 mode #26 修復、partial credit、老師帳號 / 多班級 / 遊戲化完整系統 / production 部署。

---

## 8. AI 協作元教訓（Sprint C 累積,沿用 Sprint B §8 往下加）

### 教訓 8:術語落差會讓「已做的驗證」看起來像「沒做」
- 本 session web Claude 一度判斷「驗證機制沒核 judged-correct 堆 → case-4 盲點」;實際 user GT review 時已逐格對圖核過判對堆,只是雙方當時沒用同一個詞講「對圖核 correct 堆」。
- 對齊既有原則「**user 的操作知識會修正 AI 從文件推斷的結論**」:web Claude 從「不填=AI 對齊」default + caveat 6 推斷盲點,user 一句操作事實就修正了。
- takeaway:web Claude 對「文件沒明寫 = 沒做」的推斷要標成**假設**、由 user 確認,不要當定論。

### 教訓 9:過度保守是安全方向,要跟 false positive 分開看
- 90.52% 看似 fail,但拆開 0 false positive。安親班紀律下「系統太嚴（留人工）」遠優於「系統太鬆（悄悄放行）」。
- 報指標時把 miss 拆成 over-conservative / false negative / false positive 三類,比單一準確率誠實得多（對齊「單一準確率不足」元教訓）。

### 教訓 10:人工把關關掉的風險,要標明「不可規模化」
- case-4 這次關了,但靠人眼。closure 必須明寫這是 **N=4 + 人工** 的結論,scale 時要換成自動機制（§6 #4）,否則下個 session 會誤以為 case-4 已永久解決。

---

## 9. 範圍邊界 / 紀律（對齊 KICKOFF §1.3 + Sprint B closure §9.2）

- ❌ 不碰 §11 禁區:`grading-prompt.js` v1 / Make.com 場景 2 / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / students / answer-keys
- ❌ 不改已穩定 B1 v0.7.1 + B1-Grade v0.3 prompt / validate / grader 邏輯
- ❌ 不放寬 F4 / G9 / sorting cascade 紀律
- ❌ 不擴 baseline_tests 既有 column / 不動 Sprint A v2 schema（只擴 jsonb）
- ❌ **不 push origin/main**（Railway production;commit 在 backup branch 跟 main 同步）
- ❌ **本檔不打 `v1-sprintC-done` tag** — Sprint C 未全完（C1-b s3 卡標答 + C2 B2 未啟動 + §3.1 #4 98% 未達）;僅 commit 文件 + carried-forward
- ❌ 不靠 AI 自動 confidence score 當 verdict 等價
- ❌ 不引入 needs_human 之外的 partial correct 狀態

---

## 10. 引用 / 進一步資料

- `docs/SPRINT_C_KICKOFF.md`（§3.1 收尾條件 / §1.3 禁區 / §6 元教訓 self-check）
- `docs/SPRINT_C_DAY1_RESULTS.md`（四指標 + Finding 細項 + caveat,288 行）
- `docs/SPRINT_B_CLOSURE.md`（Sprint B 達標基準 + §8 教訓 1-7）
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`（s2 v0.3 baseline 對比）
- `docs/PROJECT_HISTORY.md` §10 #19 / §14 2026-06-08~09
- memory `project_b1grade_v04_workflow_feature.md`（illegible / 塗改 → 學生重寫）

---

*End of SPRINT_C_CLOSURE.md*
*Generated 2026-06-09 — Sprint C C1-a 規模化驗證收尾（paper-38 × 4 學生 partial pass,§3.1 4/6）;NEW failure mode 塗改殘跡 surface;case-4 假性正確經人工對圖這 4 卷關閉（不可規模化,scale 靠 v0.4 / B2）;±20% 經驗值待 5th paper;cost 35.2% gate;0 push origin/main;不打 `-done` tag（Sprint C 未全完）*
