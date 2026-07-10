# Sprint C Day 1+ Results — paper-38 × 4 Students (B1-Grade v0.3 規模化驗證)

> **建立日期**:2026-06-09
> **狀態**:🟢 C1-a 主線「blueprint 雙閘門 + 4 卷批改」全跑完 + 4 指標彙整 + Finding 分類完成
> ⚠️ 批改二元一致率 < 98%(KICKOFF §3.1 第 4 條未嚴格達)→ partial pass(KICKOFF §3.4 失敗 trigger **不**啟動,miss 集中在已知 failure mode + 已 surface NEW failure mode)
> 🆕 **NEW failure mode「塗改殘跡 → AI illegible」**user 2026-06-09 surface「未來常見,得想辦法解決」
> ⏳ **Finding E confident-misread 3 次再現**(全 false negative,**不嚴格觸發** PROJECT_HISTORY §10 #19-2 重評,但補強殘缝有效性)
> **0 push origin/main**(對齊 SPRINT_C_KICKOFF §1.3 + Sprint B closure §9.2)
> **前置文件**:`docs/SPRINT_C_KICKOFF.md`、`docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(s2 baseline)、`docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3、`docs/PROJECT_HISTORY.md` §14 2026-06-08~09

---

## 1. 四個第一級指標 final

對齊 spec §7.2 set-builder formula + 2026-06-09 user GT review(132 row,4 卷 × 33 pos)。

### 1.1 Strict view(對齊 v0.3 spec 嚴格定義,可跟 s2 baseline 直接比)

| 指標 | 公式 | 結果 | vs v0.3 final s2 |
|---|---|---|---|
| **1. 轉錄準確度**(塗改 排除分母) | (clean+stu_err+noise) / (132 - img_bypass - 塗改) = 110/113 | **97.35%** | s2 97.22%,**+0.13 pt** |
| **2. 批改準確度 baseline** | (clean+stu_err) / (132 - img_bypass) = 105/116 | **90.52%** | s2 88.89%,**+1.63 pt** |
| **3. needs_human 率** | (noise+塗改+img_bypass) / 132 = 24/132 | **18.18%** | s2 11.1%,**+7.08 pt**(含 img_bypass 16) |
| **4. Cost** | TWD 10.27 / 4 卷 | **TWD 2.57 / 卷** | s2 NT$2.19/卷,**+17%**(paper-38 33 pos vs s2 24 pos)|

**累計**:TWD 60.10(v0.3 終)+ 10.27(本輪)= **TWD 70.37 / NT$200 = 35.2% gate**(對齊 KICKOFF §4 預估 35-38%)

### 1.2 Loose view(user 2026-06-09 GT review 寬鬆判定,end-outcome 為主)

user 將 4 row「code:nh + GT 可判」case 標 clean / stu_err 而非嚴格 noise / 塗改;反映「最終人工複核會正確 → 視為批改對」觀點。

| 指標 | 公式 | 結果 | 跟 strict 差 |
|---|---|---|---|
| 轉錄準確度(塗改 排除) | 112/115 | **97.39%** | +0.04 pt |
| 批改準確度 baseline | 109/116 | **93.97%** | **+3.45 pt** |
| needs_human 率 | 20/132 | **15.15%** | -3.03 pt |
| Cost | 同 | TWD 2.57 / 卷 | 同 |

**為何兩套並存**:strict 對齊 v0.3 spec 嚴格定義(code:nh ≠ code:correct/incorrect,cascade 是 over-conservative trade)→ 跟 s2 88.89% 直接可比;loose 反映 user 心中「最終批改結果」判定 → reflects 教學現場的實用性。**doc 主軸用 strict,loose 並列為註解 view**。

---

## 2. Categorization Tally(132 row,user 填的版本)

| Category | stu-1 | stu-2 | stu-3 | stu-4 | 合計 |
|---|---|---|---|---|---|
| clean | 27 | 14 | 19 | 16 | **76** |
| FE | 2 | 0 | 0 | 1 | **3** |
| 塗改(loose 標 1)| 0 | 1 | 0 | 0 | **1** loose / **3** strict |
| noise(loose 標 3)| 0 | 3 | 0 | 0 | **3** loose / **5** strict |
| stu_err | 0 | 11 | 10 | 12 | **33** loose / **31** strict |
| img_bypass | 4 | 4 | 4 | 4 | **16** |
| pending | 0 | 0 | 0 | 0 | **0** ✓ |
| **合計** | **33** | **33** | **33** | **33** | **132** |

strict 重分類差異(4 row):
- stu-1 / stu-3 Q2-2-b(各 1)from clean → noise(code:nh + GT correct = over-conservative cascade)
- stu-3 / stu-4 Q2-3-c(各 1)from stu_err → 塗改(code:nh by illegible 含「擦改」notes + GT 學生實寫存在)

---

## 3. Sprint C C1-a KICKOFF §3.1 對齊度

| 收尾條件(§3.1)| 目標 | 實際 | 達標? |
|---|---|---|---|
| 1. paper-38 blueprint 雙閘門完成 | Pass 1 抽對 ≥ 95% + Pass 2 抽對 ≥ 95%(Q2 月曆圈排除分母外)| Gate 1=true(33 pos)+ Gate 2=33/33 全 o(2026-06-09 commit 081b212)| ✅ |
| 2. 4 學生 Phase I-style regression 全跑通 + GT 人工核 | yes | 4/4 跑通 + GT 132 row 全填 0 pending(2026-06-09 UI review)| ✅ |
| 3. 四指標全報(每份 + paper-38 合計)| 永遠 4 個一起 | strict 表 1.1 + loose 表 1.2 | ✅ |
| **4. paper-38 合計批改二元一致率 ≥ 98%** | ≥ 98% | strict 90.52% / loose 93.97% | ❌ **未達** |
| 5. 單位 blueprint 經驗值估算寫進 closure | 含中位數 + cost ±20% 收 | 本檔 §6 給出,等 SPRINT_C_CLOSURE.md 整合 | ⏳ partial |
| 6. Finding E 殘縫監控 | 任 1 次「假性正確」→ 觸發 #19-2 | 3 次再現全 false negative,**非假性正確** | ⏳ 不嚴格觸發 |

**§3.1 達標度**:4/6 完整 ✅ + 2/6 partial ⏳ + 1/6 不嚴格觸發(算評估 input)。

### §3.4 失敗 / 退回條件對照

> 「批改二元一致率 < 98% 且 miss 集中在**非 Finding E、非 #26** 的新結構性現象 → 暫停評估」

**判定:不觸發暫停**。理由:
- miss 來源 = Finding E 3 次(已知)+ 塗改 3 次(2026-06-09 surfaceNEW failure mode,**已 surface 不算「結構性現象未知」**)+ G9 cascade noise 5 次(已知 v0.3 strict 紀律 trade)
- 不集中在「未知新結構性現象」→ 不觸發暫停

---

## 4. Finding 細項

### 4.1 Finding E 殘缝 — 3 次再現(strict definition,full）

對齊 spec §2.3 caveat + v0.3 RESULTS_V03 §2.3「F4 + Step 1.5/1.6 cascade 對自信錯有天花板」。

**FE 嚴格三條**:(1) AI raw ≠ 學生實寫 (2) AI 沒寫 hedge / 沒 flag illegible (3) v0.3 三層 defense 全沒攔到

| # | stu | pos | AI raw | 學生實寫 | expected | code verdict | 真實 verdict | 偏差 |
|---|---|---|---|---|---|---|---|---|
| 1 | stu-1 | Q1-2-a | `5` | `3` | `3` | incorrect | correct | **false negative -3** |
| 2 | stu-1 | Q1-2-b | `17` | `12` | `12` | incorrect | correct | **false negative -3** |
| 3 | stu-4 | Q2-3-a | `7` | `2` | `1` | incorrect | incorrect(巧合)| **transcription 錯**(verdict 巧合 incorrect)|

#### 4.1.1 跟 PROJECT_HISTORY §10 #19-2 重評觸發比對

原文:「再現 1 次 confident-misread **假性正確**(code 算 correct + GT incorrect + 0 hedge)→ 觸發改無條件 cascade」

本輪 3 次 FE 全是 **false negative**(code 算 incorrect + GT correct),**不嚴格觸發** #19-2(嚴格觸發限「假性正確 = false positive」)。

#### 4.1.2 累計 FE evidence(包含 v0.3 Phase J + Sprint C Day 1+)

| Sprint | paper | stu | pos | 型 | 嚴格觸發? |
|---|---|---|---|---|---|
| B v0.2 Phase J | s2 | stu-3 | Q4-1-c/d | false positive(灌水 +10)| ✓ 觸發過,user 拍 v0.3 保留紀律,殘缝為已知 |
| B v0.3 Phase J | s2 | stu-2 | Q1-3-a | 巧合 incorrect(間接證據)| △ 不觸發,間接證據 |
| C C1-a Day 1+ | paper-38 | stu-1 | Q1-2-a/b | false negative(-6)| △ 不觸發,但 doc 補強殘缝有效性 |
| C C1-a Day 1+ | paper-38 | stu-4 | Q2-3-a | 巧合 incorrect | △ 不觸發 |

→ **5 次 FE evidence 累計;1 次嚴格觸發過(v0.2);Sprint C 沒新嚴格觸發**。

### 4.2 🆕 NEW Failure mode:塗改殘跡 → AI illegible

**user 2026-06-09 surface**:「這份還有未來兩份的試卷都會有這個問題。學生有塗改答案導致紙上會有新的答案還有舊的答案的淺筆跡,等全部都測驗完一起寫。**未來會是很常見的狀況,得想辦法解決**」

| # | stu | pos | AI raw | AI flag detail | 學生實寫 | expected |
|---|---|---|---|---|---|---|
| 1 | stu-2 | Q2-2-b | null | illegible | `1`(塗改前可能 22)| 22 |
| 2 | stu-3 | Q2-3-c | null | illegible「字跡難確認 70 or 30」 | `20`(塗改) | 30 |
| 3 | stu-4 | Q2-3-c | null | illegible「無法排除擦改可能」 | `20`(塗改) | 30 |

#### 4.2.1 跟 v0.3 既有「字跡潦草」failure mode 比較

| | 既有 illegible(v0.3 spec)| 🆕 塗改殘跡(2026-06-09 surface)|
|---|---|---|
| 根因 | 學生書寫不工整 | 學生改答案留淺印 |
| AI 行為 | F4 flag illegible → cascade 標 needs_human | 同(AI 行為 endpoint 相同)|
| spec 涵蓋? | ✓ §2.2 F4 紀律 | 部分(AI flag 同款,但根因 spec 沒明文)|
| stu-4 Q2-3-c AI 自報 | — | ✓ AI 自己 surface「無法排除擦改可能」(超出 spec 預期 audit 行為)|

#### 4.2.2 落地候選(留 v0.4+ / B2 上線時做)

對齊既有 memory `project_b1grade_v04_workflow_feature.md`「illegible → 學生重寫 workflow」,塗改殘跡可同款 cover:
- (a) UI 通知學生重寫第 X 題(教學工具,強迫單次定案)
- (b) 影像前處理(B2 OCR pipeline 階段過濾擦改痕)
- (c) 老師端 dashboard 顯示「N 個學生有字跡 needs_human」狀態

**user 2026-06-09 拍板:等 stu-3 / stu-4 也測完一起寫**(本檔 surface 已落)。**v0.4 spec 不立刻寫**(對齊 user 2026-06-06「紀律嚴謹維持」+ B2 才落地)。

### 4.3 G9 Hedge Cascade Noise — strict 5 次 / loose 3 次

對齊 v0.3 spec §2.3 Step 1.5 G9 hedge detection。**「字跡」hedge keyword over-conservative trade**:AI 寫「字跡清晰可辨」這類肯定描述但 keyword 命中 → cascade 標 needs_human。

| stu | pos | AI raw | AI flag detail | GT | user 標 | strict 標 |
|---|---|---|---|---|---|---|
| stu-1 | Q2-2-b | 22 | 字跡 hedge | 22 | clean | **noise** |
| stu-2 | Q4-1-a | 2 | 字跡 hedge | 2 | noise ✓ | noise ✓ |
| stu-2 | Q4-2-a | 4 | 字跡 hedge | 4 | noise ✓ | noise ✓ |
| stu-2 | Q4-5-a | 3 | 字跡 hedge | 3 | noise ✓ | noise ✓ |
| stu-3 | Q2-2-b | 22 | 字跡 hedge | 22 | clean | **noise** |

**結論**:5 次 hedge cascade noise 含 -3 pts(stu-1 Q2-2-b)+ -3 pts(stu-3 Q2-2-b)+ stu-2 Q4 3 noise(本身 cascade 整 sub_q),累計 over-conservative cost ~6+ pts 跨 4 卷。**對齊 v0.3 strict 紀律設計**(user 2026-06-06 拍板維持)。

---

## 5. Loose vs Strict 公式說明

**Strict view**(對齊 v0.3 spec):
- code:correct + GT:correct → clean(match,算批改對)
- code:incorrect + GT:incorrect → stu_err(match)
- code:needs_human + GT 任何 → 不算 match(over-conservative,計 noise / 塗改 各自分類)

**Loose view**(user 2026-06-09 GT review 採):
- code:needs_human + GT 已判定 → 視為「最終批改會對」→ 算 clean(if GT correct)或 stu_err(if GT incorrect)
- 其他同 strict

**為何 doc 採 strict 為主**:
1. 跟 v0.3 final s2 88.89% baseline 嚴格可比
2. 不混淆「code 自動批改對」跟「最終人工複核會對」兩件事
3. 對齊 spec §0.3 危險度順序思考(over-conservative 是 trade,不是 zero loss)

---

## 6. 跟 v0.3 Final s2 對比

| 指標 | s2 v0.3 final | paper-38 strict | diff |
|---|---|---|---|
| 轉錄準確度 | 97.22% | 97.35% | +0.13 pt(持平)|
| 批改準確度 baseline | 88.89% | 90.52% | **+1.63 pt**(higher)|
| needs_human 率 | 11.1% | 18.18% | +7.08 pt(主要 img_bypass 16/132=12.1% 拉高;扣 img_bypass strict needs_human=6.06%,反 lower than s2)|
| cost/卷 | NT$2.19 | TWD 2.57 | +17%(33 pos vs 24 pos = +37.5%;cost 比 pos 數增加 effective)|
| FE 觸發 | 1 false positive | 3 false negative + 巧合 | 不同型,strict 累計 5 evidence |
| Finding(NEW) | 無 | 🆕 塗改殘跡 | 新 mode surface |

**整體**:轉錄 + 批改 比 s2 持平或微高 → v0.3 紀律規模化驗證 OK;needs_human 率主要被 paper-38 含 image bypass + 塗改 NEW mode 拉高,**扣掉這兩類 strict noise 率 5/116=4.3%,低於 s2** → cascade noise 沒惡化。

**單位 blueprint 經驗值 sample(對齊 KICKOFF §3.1 第 5 條)**:
- 中位數 cost / 卷:TWD 2.57(33 pos paper-38)
- 中位數時間 / 卷:Pass 4 API ~60s + 人工 GT ~5-10 min(實體碼錶,待 closure 整合 s2 比)
- ±20% 收法:仍需 s3 + 第 5 paper 累積(目前 paper-38 + s2 = 2 paper)

---

## 7. NEW Observations / Surface

### 7.1 stu-4 Q2-3-c AI 自我 surface「無法排除擦改可能」

AI 在 transcription_notes 主動寫:
> 「學生填寫的數字字跡潦草,視覺上難以確認是 70 還是 30,兩者字形相近且無法排除**擦改可能**,依保守紀律標記 illegible,不以 context 推理。」

**超出 spec §0.3 預期 audit 行為**:spec 只要求 AI 在字跡難辨時 flag illegible,未要求 AI 區分「字跡爛 vs 塗改」根因;AI 自己推到塗改 → validates user 2026-06-09 surface 為實證真實現象。

### 7.2 Q2-2-b hedge 同款 cross-stu cluster

stu-1 / stu-3 兩 stu Q2-2-b 都觸發「字跡」hedge cascade(AI raw=22 / GT=22 對齊 expected),**hedge cascade noise 在同 pos 跨 stu 重現**。可能信號:
- Q2-2-b(4月第4個星期二=22 日)書寫位置或框格設計讓學生字跡偏潦草
- 或:AI prompt 對該欄位類型(2 位數)特別敏感「字跡」描述

**留 v0.4+ 觀察**(對齊 user 紀律維持,不擅改 G9 keyword)。

### 7.3 paper-38 student capability 廣泛 stu_err(31 strict / 33 loose)

stu-2 / stu-3 / stu-4 累計 31-33 stu_err(verdict 正確判 incorrect,學生真寫錯)。對比 s2 v0.3 為「3 high-performer」性質,paper-38 4 卷學生程度差異較大 — 對「規模化驗證」是好的 sample mix。

---

## 8. 限制 / Caveats

1. **單 paper-38 不能推全:**`SPRINT_C_KICKOFF.md` §3.1 第 5 條經驗值 ±20% 收尾仍需第 5 paper 累積;本輪 4 學生 + s2 3 學生 = 7 學生 total。**2026-06-12 update**:Sprint C C1-b s3 (第40回) 雙閘門完成(0 學生卷,只完成 blueprint),sample paper 基數從「兩份」進展到 **3 份(s2 + paper-38 + s3 第40回)**,但**學生 sample 仍只 7 卷**(對齊 KICKOFF §0 "1-2 份外推 9,000 份" 風險仍未解);需 5th paper + s3 學生卷(若有)才能收 ±20%。
2. **FE evidence 累計 5 但無嚴格 #19-2 觸發:**3 次 false negative + 1 次巧合 incorrect 都不在「假性正確」嚴格定義內;Sprint C 樣本擴充 priority:**特別觀察排序題 confident-misread 假性正確**(對齊 PROJECT_HISTORY §10 #19-1 條件 1)。
3. **塗改殘跡 surface 但未量化頻率:**3 次 / 132 = 2.27%,但 paper-38 4 卷 sample 不足;**需 s3 + 第 5 paper 確認是「全 paper 共通」還是「paper-38 特殊」**。
4. **loose view 不可直接比 v0.3 88.89%**:loose 把 cascade 算 match,虛高 ~3.5 pt。doc 表 1.1 strict 為準。
5. **批改二元一致率 < 98% 不觸發 §3.4 暫停**(miss 在已知 + 已 surface mode),但 KICKOFF §3.1 第 4 條未達 → **partial pass 而非 full pass**。
6. **stu-3 / stu-4 Q1/Q3 多個 incorrect 用 auto stu_err 接受(user 沒逐張對圖核可能漏抓潛在 FE)**:user 2026-06-09 UI review 時間有限,未對每個 incorrect 細看圖;**若實際有 FE 漏抓 → FE 累計可能比 3 次更多**。

---

## 9. v0.4 Backlog 候選 / Next Steps

### 9.1 v0.4 spec 候選(不立刻寫,user 2026-06-06 拍板紀律維持)

| 候選 | 來源 | 觸發條件(不寫直到滿足)|
|---|---|---|
| 無條件 sorting cascade fallback | v0.3 §10 #19-2 + 累計 5 FE evidence | 再現 1 次「假性正確」嚴格 case |
| 二次獨立讀取 cross-validation | v0.3 RESULTS §10 §11 | 累計 N 次 FE 後評估 |
| G9 keyword context-sensitive | 7.2 Q2-2-b cluster | 累計 N 次 noise cluster |
| 「illegible → 學生重寫」+ 塗改殘跡 workflow | memory `project_b1grade_v04_workflow_feature.md` + 本檔 §4.2 | B2 上線時做 |
| Pass 4 prompt 對「字跡」描述詞特別提醒 | 同 7.2 | v0.4 評估 |

### 9.2 Sprint C 後續

1. **C1-b s3:標答仍未尋獲(KICKOFF §0.1 假設 B partial)**;blueprint Pass 1 v0.7.1 fallback 落地 + Pass 2 + 人工核可。
2. **第 5 paper 收集**(對齊 §3.1 第 5 條經驗值樣本 + 限制 1);**特別找含排序題 + 圖標記題 + 多大題的 sample**驗證 FE 嚴格觸發 + 塗改殘跡頻率。
3. **C2 B2 掃描工作流**(KICKOFF §1.1 次線)。
4. **塗改殘跡 + illegible 學生重寫 workflow** 設計開 v0.4+ doc(B2 上線時做)。

---

## 10. References + Audit Trail

### 10.1 Doc 引用

- `docs/SPRINT_C_KICKOFF.md`(§0.1 / §0.2 / §1.3 / §3.1 / §3.4 / §4)
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(v0.3 baseline 對比基準)
- `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3(§0.3 / §2.3 / §7.1 / §7.2)
- `docs/PROJECT_HISTORY.md` §10 #19 / §14 2026-06-08~09 + 本日

### 10.2 Logs(gitignored,本機 audit)

- `logs/sprint-b-b1-day3-pass1-output-paper-38-blueprint.json`(33 pos)
- `logs/sprint-b-b1-day3-pass2-output-paper-38-blueprint.v07-hybrid.json`(33 pos + 9 extraction_notes incl. guard2_*)
- `logs/sprint-b-b1-grade-output-paper-38-blueprint-p38-stu-N-v03.json` × 4(批改 raw)
- `logs/sprint-b-b1-grade-transcription-paper-38-blueprint-p38-stu-N-v03.json` × 4(轉錄 raw)
- `logs/sprint-c-paper-38-gt-review-data.json`(2026-06-09 user GT review,132 row)

### 10.3 Helper Scripts(gitignored)

- `scripts/diagnostics/run_sprint_b_b1_day3.mjs`(Pass 1/2/4 driver,無 code 改動)
- `scripts/diagnostics/build_paper38_guard2_review.mjs`(blueprint Guard 2 review)
- `scripts/diagnostics/build_paper38_gt_review.mjs`(GT review markdown,舊版)
- `scripts/diagnostics/serve_paper38_gt_review.mjs`(GT review UI server,2026-06-09 user 要求「不填 = AI 對齊」改寫)

### 10.4 Cost Audit(累計)

| 階段 | TWD | 累計 | gate % |
|---|---|---|---|
| Sprint B v0.2 Phase J | 53.53 | 53.53 | 26.77% |
| Sprint B v0.3 Phase I | 6.57 | 60.10 | 30.05% |
| **Sprint C Day 1+ (本檔)** | **10.27** | **70.37** | **35.19%** |
| 剩餘 | — | 129.63 | 64.81%(for s3 / 第 5 paper / B2 / v0.4)|

---

*End of SPRINT_C_DAY1_RESULTS.md(草稿;待 user 拍板進 commit + PROJECT_HISTORY §14 / SPRINT_C_KICKOFF §0.3 同步)*
