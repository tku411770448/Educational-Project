# Sprint B CLOSURE — 給 web Claude 寫 Sprint C / B2 / v0.4 spec 的 handoff

> **建立日期**:2026-06-06
> **目的**:把 Sprint B 全段(B1 blueprint extraction + B1-Grade Pass 4 grading)完整狀態打包給 web Claude,讓 web Claude 決定:(1) Sprint C 樣本擴充啟動;(2) B2 掃描工作流啟動;(3) v0.4 spec 是否要寫;(4) NEW product feature「illegible → 學生重寫 workflow」何時設計
> **誰寫的**:Claude Code(本機 session,Sprint B 全段收尾後)
> **誰讀的**:web Claude(拿這份當 context,寫 Sprint C / B2 / v0.4 spec;不需先讀 SPRINT_B_B1_PROMPT_DRAFT / SPRINT_B_B1_GRADE_DRAFT 細節,本檔含必要摘要;深查再回 repo)

---

## 1. Sprint B 達標摘要

Sprint B 全段(2026-06-01 ~ 2026-06-06,~6 天)完成 **B1 blueprint** + **B1-Grade Pass 4 grading** 兩個 sub-sprint。

| 子 sprint | 範圍 | 狀態 |
|---|---|---|
| **B1**(blueprint extraction)| Pass 1 + Pass 2 共 7 個版本迭代(v0.1 → v0.5 → v0.6 → v0.6.1 revert → v0.7 → v0.7.1)| ✅ 完成,3 paper(第38回 / s2 / s3)各跑過(s2 有 hybrid Pass 2 v07-hybrid;s3 Pass 1 v0.7 raw 結構好但 driver 沒落地 v0.7.1 fallback)|
| **B1-Grade**(Pass 4 grading)| spec 3 個版本(v0.1 → v0.2 → v0.3)+ Phase A-K 全套(spec / code / Guard 2 / re-regression / results doc / history)| ✅ 完成,s2 paper × 3 stu = 72 grade decisions,雙閘門完成(Gate 1 程式化 + Gate 2 人工核可) |
| **B2**(掃描工作流)| KICKOFF §1.1 規劃 | ⏳ **沒啟動**,留 Sprint C 或新 sub-sprint |

**Cost gate 收尾**:累計 **TWD 60.10 / NT$200 = 30.05% gate**(完美對齊 spec §7.1 預估 27-32% 在底)— 剩餘 **TWD 139.90 / 70%** 額度足夠跑 Sprint C 樣本擴充 ~20 個 Phase I-style regression。

**Sprint B 全段 commits**(自 origin/main 起 **28 commits not pushed**):
1. B1 v0.7 + v0.7.1(8 commits 2026-06-02 ~ 06-04)
2. B1-Grade spec + code(5 commits 2026-06-04)
3. B1-Grade Phase J ground truth + Finding E(2 commits 2026-06-04)
4. B1-Grade v0.3 handoff + spec + Guard 2 + Phase B-D + E-G + I-J-K + amend(8 commits 2026-06-04 ~ 06-06)
5. PROJECT_HISTORY 同步更新散在中間

**Smoke test**:從 Sprint A 結束 108 → Sprint B 結束 **239/239 全綠**(B1 +18 / B1-Grade Phase G +57 v0.3 cases + amend)

---

## 2. Sprint B 重要里程碑(時序)

### 2026-06-01 ~ 06-02:Sprint B Day 1-2 啟動 + B1 設計鎖板
- 對齊 SPRINT_A_CLOSURE §7.1 必讀 + KICKOFF §1.1 範圍
- B1 Pass 1 / Pass 2 spec v0.1 → v0.5 五輪迭代 + web Claude review 過(commit `d2b9c60`)
- 5 個 server/lib(prompt/validate/flag-store)+ driver/smoke 落地(commits `6fd64d5` / `0032302`)

### 2026-06-02 ~ 06-03:Sprint B Day 3 + Day 4 v0.6 — 三 paper 真跑 + C1b/C7b validator
- Day 3 跑第 38 回 + s2 + s3 三份 paper Pass 1/2(累積經驗值樣本 1 → 3 份)
- Day 4 v0.6 加 C1b/C7b validator(canonicalize Pass 1 totals + Pass 2 covered)+ Pass 1 prompt 強化「括號識別 + 拆題保守」
- Day 4 v0.6.1 Phase G regression revert:Pass 1 prompt 「強化拆題」 矯枉過正(s3 過拆 Q1-2 7 pos / Q1-5 phantom),revert 改動只留 validator(commit `40b84de`)
- **教訓**:「prompt 強化指令」風險高,**ground truth 信號(每格分數)反而更有效**

### 2026-06-04:Sprint B Day 5/6 — v0.7 + v0.7.1 收尾
- Day 5/6 v0.7 落地:Pass 1 prompt 加 Phase 2 (e) scoring extraction(extraction-only,4 欄;**嚴守 v0.6.1 教訓不碰拆題**);新加 `validateC1c` + `applyC1cFlags` + 5 system reasons(commits `51b4a27` / `0618aeb` / `1bc274b`)
- **v0.7 意外副作用**:s3 raw 結構意外對齊 round 2 真實(Q1-5 phantom 消失,過拆消失)— **scoring extraction 讓 AI 重視 ground truth,降低過拆 / phantom 傾向**;ground truth 信號比 v0.6 指令 prompt 更有效(印證 Day 4 教訓)
- Day 6 v0.7.1 driver/route caller fallback 落地(commit `60e6cc3`):driver / route C1 self_check fail 時,若 `hasFullC1cEndorsement(parsed)===true`,caller 端跳過 BLOCK 改走「success-with-warning」(`result_status='fallback_success'`)
- **新 helper `hasFullC1cEndorsement`**(B1-Grade Pass 4 grading 直接消費)

### 2026-06-04 (Day 6 晚) :Sprint B1-Grade Day 0 啟動 — 平行新批改路徑
- Sub-sprint B1-Grade 拉出(B1 blueprint 下游消費者,**不**動 §11 禁區 `grading-prompt.js` v1 / Make.com 場景 2)
- spec v0.1(commit `aed61d9`)→ v0.2(commit `f1d9434`,web Claude review 5 拍板 + 4 lock-point 修)
- Phase A-I 落地 5 新檔 +1360 行(commit `e27d64c`):`pass4-grading-prompt.js` / `pass4-grading-validate.js` / `pass4-grader.js` / `grading-flag-store.js` + `run-logger.js` JSDoc 改;smoke 126 → 183(+57 Pass 4 cases)

### 2026-06-04 (Day 6 下午 / 晚) :B1-Grade Phase J n=3 regression(s2)
- **Pre-flight mismatch**(user 上傳 paper-38 學生卷給 s2 blueprint):AI 主動在 `phase_1_alignment.self_check_notes` surface「圖片 ≠ pos_list」,但 G1-G6a 全過(AI 強行 fit 24 pos)→ user 失 TWD 3.06 → **抽出 v0.3 Finding G8 候選**
- **Pre-flight 雙閘門 fix**:s2 「雙閘門已過」實際是兩條不同 Pass 1 結構各自過一閘(Pass 1 v0.7 過 C1c / Pass 1 v0.5 過人工核),pos_id 對不上 → user 拍板 **A2 hybrid remap**(Q1-2-a/b → Q1-3-a/b 明天 panel)→ 0 cost
- **3 次 s2 success**(stu-1 43/100 / stu-2 23/100 / stu-3 33/100 baseline,TWD 5.97;commit `5c549a6`)
- **Ground truth review**(commit `0c7dd85`):user 對 72 pos transcription 人工核;**轉錄準確度 68/72=94.44%** / **批改準確度 baseline 81.94%**(GRADE_RESULTS.md §1 metric 修正 27/72=37.5% 算錯)/ **Finding E 抽出**(stu-3 Q4-1-c/d AI 把 `3`/`2` 對調讀成 `2`/`3` 剛好 match expected → code 灌水 +10 pts → **false positive verdict 比 false negative 更危險**,違 spec §0.3 非對稱保守深層)

### 2026-06-04 (晚 2nd) :v0.3 spec review handoff doc
- `docs/SPRINT_B_B1_GRADE_V0_3_HANDOFF.md` 488 行(commit `83b91c6`),對齊 SPRINT_B_DAY6_STATUS_REPORT v0.7.1 handoff pattern
- 7 forks + Code Claude 建議 → 等 web Claude review

### 2026-06-05 (Day 1) :v0.3 spec + Phase H 補 s2 Guard 2
- v0.3 spec(commit `6e462d8`):web Claude review 拍 7 forks + 1 lock-point 修;835 → 1100+ 行
  - F1=1c(○/× normalize + ambiguous fallthrough)/ F2=主修排序題 needs_human + 3a/3c 輔助 / F3=G8 tight keyword + exit 不 retry / F4=只 4a(prompt 紀律,不引 confidence score)/ F5=5b semi-auto + 兩 guard / F6=set-builder formula / F7=先 v0.3 → 擴 sample
  - Lock-point:§7.1 caveat 改「**同一份 blueprint 文件**過雙閘 + 承認 s2 是 hybrid」
- Phase H 補 s2 v07-hybrid Guard 2 round 2 finalized(commit `5aedfb0`):user 對 24/24 expected 人工核可全 `o` → **s2 v07-hybrid 雙閘門正式完成**(Gate 1 程式化 + Gate 2 人工)

### 2026-06-05 (Day 1 中後) :v0.3 Phase B-D + E-G code 連改
- Phase B-D(commit `7f4e690`)+ spec §2.3 改純結構 `isSorting`(不綁 per_unit_type — 因 s2 Q4 是 `per_unit_type='格'` 卻是 sorting,綁 '小題' 漏網,Finding E 防護空轉):
  - **B**(`pass4-grading-prompt.js` v0.1 → v0.2):F4 保守度紀律 + sorting 題型特別提示 + 反例 stu-1 Q2-3-c + G8/G9 預告
  - **C**(`pass4-grading-validate.js`):加 G8 student_paper_mismatch_suspected validator + `PASS4_MISMATCH_KEYWORDS`(6 詞)+ `PASS4_HEDGE_KEYWORDS`(7 詞)+ `findKeywordHit` helper + reason 集擴 5→6 / 7→9
  - **D**(`pass4-grader.js`):compareCheckbox 加 ○/× alias + ambiguous fallthrough → needs_human + Step 1.5 G9 hedge detection + Step 1.6 sorting cascade(條件式)+ `isSorting` 純結構偵測 + grader_version v0.1 → v0.2
- Phase E-G(commit `83d7bed`):
  - **E**:NEW `server/lib/pass2-remap-helper.js`(F5 = 5b semi-auto + 兩 guard):`buildHybridPass2Candidate()` + Guard 1 語意 1:1 配對失敗 → blockers + `applyRemaps()` 寫 hybrid w/ Guard 2 reminder
  - **F**:server/index.js `runWithRetry` 加 G8 進 no-retry list + driver `runGrade` 偵測 G8 → exit 1 帶解釋 banner + NEW gitignored `scripts/diagnostics/build_hybrid_pass2.mjs` CLI 一次性 hybrid 建構
  - **G**:smoke +57 v0.3 cases(keyword sets + G8 / G9 / compareCheckbox v0.3 / isSorting 純結構 / sorting cascade 條件式 / pass2-remap-helper 5 / applyRemaps 6 / labelSimilarity 5)→ **183 → 239/239 全綠**(超過 spec §9.2 Phase G 215 目標)

### 2026-06-05 (Day 1 晚) :v0.3 Phase I+J+K — re-regression n=3 + results doc
- Phase I(commit `9cabdb6`):re-regression s2 3 stu w/ v0.3 code(student_id `s2-stu-N-v03` 避免覆蓋 Phase J audit)
  - stu-1 60(v0.2: 43, +17)/ stu-2 40(v0.2: 23, +17)/ stu-3 28(v0.2: 33, -5);平均 42.7(v0.2: 33.0,含 Finding E 灌水 +10)
  - **三層改善 confirm**:F1=1c 救 11 false neg(deterministic 徹底修)/ F4 4 次 hit(Q2-3-c cross-stu 3 + stu-3 Q2-3-b 新)/ Step 1.6 cascade 1 次 hit(stu-3 Q4)
  - needs_human 率 8/72=11.1%(v0.2 0%);cost NT$2.19/張;累計 30.05% gate
- Phase J:`docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(~260 行)— 11 sections + §2.3 caveat 誠實版「Finding E 緩解非關閉」+ 退路 + 重評時機 + v0.4 backlog
- Phase K:PROJECT_HISTORY §10 + §14 同步

### 2026-06-06 (Day 2) :v0.3 ground truth review + user 拍板紀律維持 + NEW product feature
- User 對 v0.3 Phase I 72 pos transcription 人工核;6 個 AI 主動 null+illegible case 全 `o`
- **User 拍板 2026-06-06**:
  - **「我覺得目前的紀律嚴謹是好的,應該保留」**(明文不放寬 F4 / G9 / cascade)
  - **NEW product feature 候選**:「**illegible → 學生重寫 workflow**」— 把 v0.3 警覺度從「批改副作用」轉成「教學工具」(學生寫不工整 → AI flag → 系統通知「請重寫第 X 題」;雙贏:教學價值 + 減 needs_human 負擔)
- **4 個第一級指標 final**(對齊 spec §7.2 set-builder formula):
  - 轉錄準確度:**70/72 = 97.22%**(+2.78% vs v0.2 final 94.44%)
  - 批改準確度 baseline:**64/72 = 88.89%**(+6.95% vs v0.2 81.94%)— 8 個 mismatch 全是「code=needs_human, GT=correct/incorrect」過度保守 trade
  - **trade-off 全貌**:0 false positive ✅ / 0 false negative ✅(F1 徹底修)/ 8 over-conservative — **完全對齊 spec §0.3 v0.3「FP > FN > over-conservative 危險度順序」深層精神**
  - cost NT$2.19/張 / 累計 TWD 60.10 / **30.05% gate**(預估 27-32% 完美收尾)
- doc amend(commit `63c0f7b`):`SPRINT_B_B1_GRADE_RESULTS_V03.md` §1 metric final + §9.1 NEW feature + §9.2 strict 紀律明文;PROJECT_HISTORY §10 + §14 同步;memory `project_b1grade_v04_workflow_feature.md` 新增

---

## 3. Sprint B 期間新增/修改的關鍵文件清單

### 新增(全大寫慣例,7 個 spec / handoff / results doc + 1 backlog index)

| 檔 | 用途 | 大小 |
|---|---|---|
| `docs/SPRINT_B_B1_PROMPT_DRAFT.md`(對齊 v0.7.1)| B1 Pass 1/2 spec 主檔(v0.1 → v0.7.1 一檔多版)| ~1300 行 |
| `docs/SPRINT_B_DAY3_RESULTS.md` | B1 Day 3 三 paper 真跑紀錄(第 38 回 / s2 / s3)| ~600 行 |
| `docs/SPRINT_B_DAY6_STATUS_REPORT.md` | v0.7.1 handoff 給 web Claude | ~520 行 |
| `docs/SPRINT_B_B1_GRADE_DRAFT.md`(v0.3) | **B1-Grade Pass 4 spec 主檔**(v0.1 → v0.3 一檔多版,**Sprint B 最重要文件之一**)| ~1100 行 |
| `docs/SPRINT_B_B1_GRADE_RESULTS.md` | v0.2 Phase J n=3 results + ground truth review §8 | ~200 行 |
| `docs/SPRINT_B_B1_GRADE_V0_3_HANDOFF.md` | v0.3 spec review handoff 給 web Claude | 488 行 |
| `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` | **v0.3 Phase I results + 2026-06-06 ground truth + user 拍板 + NEW feature**(**Sprint B 收尾關鍵)** | ~260 行 |
| `docs/SPRINT_B_CLOSURE.md` | **本檔**(Sprint B 收尾 handoff)| ~400 行 |

### 修改(2 個)

| 檔 | 改動 | 影響面 |
|---|---|---|
| `docs/PROJECT_HISTORY.md` | §10 加 優先 7(v0.7.1)+ 優先 8(B1-Grade);§14 加 Sprint B 全段 milestone(2026-06-02 ~ 06-06 共 8 條)| 中央狀態追蹤 |
| `docs/KICKOFF.md` | B1 / B1-Grade 進度標記(對齊 §1.1)| Sprint B/C handoff 路徑 |

### Server-side code 新增(B1 + B1-Grade)

| 檔 | 用途 |
|---|---|
| **B1**(Pass 1 + Pass 2 改動;**§11 禁區 `grading-prompt.js` v1 / `/api/upload` 等不動**)| |
| `server/lib/pass1-prompt.js` | Pass 1 prompt v0.7 + extraction-only scoring(commit `51b4a27`)|
| `server/lib/pass1-validate.js` | C1/C2/C3/C5/C5b/C5c/C6 + v0.7 C1c + `hasFullC1cEndorsement` helper |
| `server/lib/pass2-prompt.js` | Pass 2 prompt v0.5 |
| `server/lib/pass2-validate.js` | C1-C7 + v0.6 C7b canonicalize |
| `server/lib/flag-store.js` | Pass 1/2 共用 flag schema(11 keys)|
| `server/lib/run-logger.js` | JSONL run record(15 欄 + cost computation) |
| `server/index.js` | Pass 1/2 routes + `runWithRetry` + v0.7.1 fallback path + v0.3 G8 no-retry |
| **B1-Grade**(Pass 4,全新 5 server/lib + 1 NEW helper;**不**動 §11 禁區)| |
| `server/lib/pass4-grading-prompt.js` | Pass 4 prompt v0.2 + buildPosListFromPass1(剝 expected)+ `callPass4API` |
| `server/lib/pass4-grading-validate.js` | G1/G2/G3/G6a + **NEW v0.3 G8** + keyword sets + reason 9 種 |
| `server/lib/pass4-grader.js` | **共用 module 核心**:`gradeWithBlueprint()` + Step 1/1.5/1.6/2 + isSorting + grader v0.2 |
| `server/lib/grading-flag-store.js` | 獨立 schema 15 keys(不擴 flag-store.js 11 keys)|
| **`server/lib/pass2-remap-helper.js`(NEW v0.3 Phase E)** | F5 = 5b semi-auto + 兩 guard:`buildHybridPass2Candidate()` + `applyRemaps()` |

### Gitignored audit / driver / smoke(本機 only,不入 commit)

- `scripts/diagnostics/run_sprint_b_b1_day3.mjs`:driver multi-cmd(pass1 / pass2 / grade)+ v0.3 G8 banner
- `scripts/diagnostics/smoke_sprint_b_b1.mjs`:smoke 239/239 cases
- `scripts/diagnostics/build_hybrid_pass2.mjs`:NEW v0.3 Phase F 一次性 CLI(F5 流程)
- `scripts/diagnostics/build_s2_guard2_review.mjs` + `finalize_s2_guard2.mjs`:Phase H s2 Guard 2 build + finalize
- `scripts/diagnostics/build_v03_gt_review.mjs`:v0.3 ground truth review builder
- `logs/sprint-b-b1-*-paper-s2-blueprint*.json`:Pass 1/2/4 outputs(s2 hybrid 雙閘門 evidence + Phase J/I audit)
- `logs/sprint-b-b1-grade-*-review*.md`:transcription / verdict / Guard 2 review markdown(filled + 原)

---

## 4. 鎖定決策新增(Sprint B 期間,B1 + B1-Grade)

### B1 v0.7 + v0.7.1 鎖點(對齊 SPRINT_B_B1_PROMPT_DRAFT.md §8)

1. **scoring extraction-only**(v0.7):Pass 1 prompt §1.3 加 Phase 2 (e) 抽 scoring(4 欄;**嚴守 v0.6.1 教訓不碰拆題**)
2. **C1c validator**(v0.7):用 scoring 反推 pos / sub_q 數比對 leaf;3 case + 3 防呆;**FLAG 不 BLOCK 不 canonicalize**
3. **`hasFullC1cEndorsement` helper**(v0.7.1):嚴於 `validateC1c().ok` — 要求每個 big_q 都被 scoring 主動覆蓋驗證 + 加總=100;**B1-Grade Pass 4 grading precondition**
4. **Caller-side fallback for Pass 1 C1 fail**(v0.7.1):4 條 precondition 全中才觸發(`!success` / `validation.kind='self_check_inconsistent'` / `parsed.structure.big_questions.length>0` / `hasFullC1cEndorsement(parsed)===true`);Pass 2 不對稱實作(YAGNI)
5. **不改 prompt 解結構問題**(v0.6.1 教訓):「ground truth 信號」(scoring extraction)比「指令式 prompt」(強化拆題)有效 — 整個 Sprint B 最大 takeaway

### B1-Grade v0.1 + v0.2 + v0.3 鎖點(對齊 SPRINT_B_B1_GRADE_DRAFT.md §8)

#### v0.1 user 拍 4 條
1. Sub-sprint 名稱 B1-Grade(平行新批改路徑,不擠 Sprint C)
2. 學生卷 input = 同 blueprint 兩頁
3. 先寫 spec doc 再進 implementation
4. 第一輪 regression 3 張學生卷 minimal

#### v0.2 web Claude 拍 5 條 + 4 lock-point 修
- A: G4/G5/G6b code 端 throw 不 retry
- B: GRADING_FLAG_REASON_SET 分 2 set
- C: driver-only baseline + 核心抽共用 module(route 留 UI 階段)
- D: `per_unit_type='小題'` 混合才 needs_human(revert 均分)
- E: flag store 獨立 schema(不擴 11 keys)
- Lock-point:#3 加 v0.1 caveat / #4 改獨立 schema / #5 帶原 reason / #6 revert 均分

#### v0.3 web Claude 拍 7 forks + 1 lock-point 修(**B1-Grade 最終鎖板**)
- F1=**1c**:最小 ○/× alias + ambiguous fallthrough → needs_human(不判 incorrect)
- F2=**主修排序題結構性 needs_human**(3b)+ 3a(prompt 紀律)+ 3c(G9 hedge keyword)輔助
- F3=**G8 tight keyword + exit-not-retry + exit 帶解釋**(6 詞:不符 / 不一致 / mismatch / 與 pos_list 描述 / 不同版本 / 不同回次;**user 拍板拿掉「不是」/「版本」泛詞**)
- F4=**只 4a(prompt 紀律)**,不引 confidence score
- F5=**5b + 兩 guard**:5b 機制(code 用相似度找候選 + user 逐筆 CLI yes/no)+ Guard 1 語意 1:1 配對失敗 → 拒絕 + Guard 2 hybrid 縫好仍要過人工核 expected;**明確不做相似度自動套用**
- F6=**set-builder formula** 重定義四指標
- F7=**先 v0.3 code → 擴 sample**;s3 等 blueprint 穩
- Lock-point:**§7.1 caveat 改「同一份 blueprint 文件過雙閘 + 承認 s2 hybrid」**

#### v0.3 + 2026-06-06 ground truth review 後 user 拍 2 條
- **「目前的紀律嚴謹是好的,應該保留」**(明文不放寬 F4 / G9 / sorting cascade)
- **NEW product feature 候選「illegible → 學生重寫 workflow」**(把警覺度轉成教學工具,B2 上線時做)
- **Step 1.6 sorting cascade 採條件式**(不無條件):理由保留自動化;殘縫待資料證實再切退路(對齊 spec §2.3 caveat + PROJECT_HISTORY §10 退路紀錄)

### §2.3 caveat 誠實版精神(Sprint B 最重要紀律,**整個 v0.4+ 設計都要記住**)

> 「條件式 cascade 對 confident-misread-無-flag case 無效;單次重跑「讀對」不算殘縫關閉」

- Finding E v0.3 = **「緩解」**(prompt 紀律 + 條件式 cascade)**非「關閉」**
- confident-misread 殘縫為已知:**AI 自信誤讀且 transcription_notes 完全沒標不確定** 的 case(原 Phase J Finding E case)
- Phase I stu-2 Q1-3-a 直接證據:AI v0.2 + v0.3 都自信讀「15」(real=13)沒寫 hedge 沒 illegible,**prompt 對「自信錯」有天花板**
- 退路 + 重評時機已記 PROJECT_HISTORY §10:再現 1 次 confident-misread 假性正確 → 直接觸發無條件 cascade

---

## 5. 4 個第一級指標 final(B1-Grade Pass 4 v0.3 Phase I n=3 s2)

對齊 spec v0.3 §7.2 set-builder formula:

| 指標 | v0.3 final | v0.2 baseline(Phase J)| 改善 |
|---|---|---|---|
| **轉錄準確度** | **70/72 = 97.22%** | 68/72 = 94.44% | **+2.78%** |
| **批改準確度 baseline** | **64/72 = 88.89%** | 59/72 = 81.94% | **+6.95%** |
| **needs_human 率** | 8/72 = 11.1% | 0/72 = 0% | v0.3 主動 trade |
| **Cost** | NT$2.19/張 | NT$1.99/張 | 微升(v0.3 prompt 加 F4 紀律段)|

**Trade-off 全貌**(完全對齊 spec §0.3 危險度順序):
- **0 false positive** ✅(v0.2 是 2 個灌水 = stu-3 Q4-1-c/d 對調)
- **0 false negative** ✅(v0.2 是 11 個 = Q3 ○/× normalize gap)
- **8 over-conservative**(留人工 — F4 6 illegible + sorting cascade 2 拉一起)

→ **v0.3 用 8 過度保守 trade 掉 v0.2 的 2 灌水 + 11 誤殺**,完全守住 spec §0.3 v0.3「FP > FN > over-conservative 危險度順序」深層精神。

---

## 6. 已知技術債(留 Sprint C / B2 / v0.4 評估)

### 6.1 Finding E confident-misread 殘縫(高優先觀察)
- **狀態**:緩解非關閉(對齊 §2.3 caveat);殘縫 = AI 自信誤讀 + 無 hedge + happens to match expected
- **觸發退路條件**(再現 1 次即動,不累積樣本):
  - (a) 排序題 sub_q 一律 needs_human(最簡 / 殺自動化)
  - (b) 任一格判 correct → 整 sub_q needs_human(較聰明)
- **直接證據**:stu-2 Q1-3-a v0.2 + v0.3 都讀「15」(real=13);Phase I 沒造成 false positive 是偶然(expected=14 跟 AI=15 / real=13 都不一致)

### 6.2 B2 掃描工作流還沒啟動(高優先)
- KICKOFF §1.1 規劃但 Sprint B 沒做
- 建議:**B1-Grade Pass 4 已可消費 blueprint + 學生卷;B2 該設計 → Sprint C 或新 sub-sprint?**

### 6.3 樣本不足(中優先)
- 目前 1 paper(s2)× 3 stu = 72 grade decisions
- Sprint C §9.3 計畫:paper-38 / s3 各跑 `build_hybrid_pass2.mjs` + Guard 2 → 再 Phase I-style regression(+2 × 3 = 6 stu + 48 grade decisions / paper)
- 累計可達 5-7 papers × 3 stu = ~100+ grade decisions(對齊 SPRINT_A_CLOSURE 路線 C「不追統計顯著,驗假設」)
- 預算:剩 NT$140 / 70%,夠跑 ~20 個 Phase I-style regression

### 6.4 s3 paper 還沒可用做 grading 樣本(低優先)
- Pass 1 v0.7 raw 結構好但 driver 沒落地 v0.7.1 fallback(commit `60e6cc3` 後 Phase G 沒觸發 fallback,API 非決定性)
- Pass 2 v0.7-aligned 沒跑
- 等 Pass 1 v0.7.1 真實案例觸發 fallback + Pass 2 v0.7-aligned 跑出來人工核可後接 Grading

### 6.5 圖標記題批改能力(留 Sprint C 評估)
- 第 38 回 Q2 月曆圈 4 個星期四(本質要圖座標識別)
- 對齊 spec v0.2 §1.2 out-of-scope(`type=unknown` → `verdict=needs_human` 不批改)

### 6.6 partial credit + checkbox 細節 + prompt cache + DB schema(留 v0.4+)
- 對齊 spec §8.3 待 baseline 資料累積

### 6.7 v0.4 spec 寫不寫?(對齊 user 2026-06-06 拍板)
- **不預設要寫** — 等 Finding E 殘縫再現 1 次或 NEW workflow feature 需要時才寫
- 紀律維持原則:不要因「想升 v0.4」而修動已穩定的 v0.3

---

## 7. NEW product feature 候選(2026-06-06 user surface)

### 7.1 「illegible → 學生重寫 workflow」(B2 上線時做)

把 v0.3 F4 + Step 1.5/1.6 警覺度從「批改副作用」轉成「教學工具」:

**設計概念**:
- 學生寫不工整 → AI flag illegible / cascade → 系統發通知「字跡不清楚,請重寫第 X 題」
- **安親班 / 家長受益**:強迫學生養成工整書寫習慣(教學價值)
- **系統受益**:減少人工複核 needs_human 負擔(學生自己重寫不留模糊 case)
- **比 v0.4 「放寬 F4」優越**:保留 strict + 加 UX layer(對齊 user 拍板「紀律嚴謹應保留」)

**落地候選**(等 Sprint C 後評估):
- (a) UI 通知:F4 illegible / cascade pos → 學生 App / 家長 line 通知「請重寫第 X 題」
- (b) 教師端:批改 dashboard 顯示「N 個學生有字跡 needs_human,等學生重寫」狀態
- (c) 重寫流程:學生重寫後 → 重跑 Pass 4(同 stitched 圖 / 或新照片)→ 期望 illegible 消失

---

## 8. AI 協作元教訓(Sprint B 累積)

### 教訓 1:ground truth 信號 > prompt 指令(整個 Sprint B 最大 takeaway)
- v0.6.1 revert + v0.7 scoring extraction 印證:「強化 prompt 指令」(矯枉過正)< 「客觀 ground truth 信號」(scoring extraction 讓 AI 重視真實)
- 衍生 v0.3:prompt 紀律(F4)對「AI 自信錯」有天花板;**ground truth review 必要不是 nice-to-have**(對齊 Phase J 跨 stu 灌水 3.3 pts/學生 教訓)

### 教訓 2:False positive > False negative > Over-conservative 危險度順序
- Phase J Finding E 抽出:false positive(灌水)沒人 audit,違背安親班「家長要相信」紀律
- v0.3 鎖板:寧可 over-conservative(留人工 = 老師再判)也不要 false positive
- 對齊 spec §0.3 v0.3 「深層精神」段

### 教訓 3:條件式 vs 無條件 trade-off
- 紀律維持(保留自動化)+ 條件式 cascade(對 confident-misread 殘縫無效)
- 退路(無條件 cascade)+ 重評時機(再現 1 次即觸發)記 PROJECT_HISTORY §10
- **「緩解非關閉」誠實版精神**:不要為了 commit 訊息漂亮就說「Finding E 關閉」

### 教訓 4:雙閘門紀錄 ≠ 雙閘門對齊
- v0.1 spec §7.1 caveat 漏寫「同一份 blueprint 過雙閘」,實際 s2 是兩條不同 Pass 1 各自過一閘 → pos_id 對不上
- v0.3 lock-point 修:明文「**同一份 blueprint 文件**過雙閘」
- 教訓:**spec wording 任何「兩條件 AND」都要明文鎖定主詞同一**

### 教訓 5:gitignored 文件不入 commit 但 audit trail 必要(spec evidence)
- B1-Grade audit:transcription / verdict / Guard 2 review filled.md + run.jsonl + hybrid JSON audit fields 全 gitignored
- 但 spec evidence 應**寫在 commit doc 內**(GRADE_RESULTS_V03.md §1 / §8 / §3 / §5 全列了 review 結果)
- 教訓:**gitignored 文件可丟,但對應的紀錄一定要寫進 commit doc**

### 教訓 6:cost 預估上限不是下限
- B1 + B1-Grade 預估 Phase J / I 各 NT$3-6/張,實際 NT$1.99/NT$2.19/張
- 累計 30.05% gate vs 預估 27-32%,完美在底
- 教訓:**cost 預估往高估標靠譜,user 不會吃驚**

### 教訓 7:user 拍板紀律嚴謹維持 ≠ over-engineering
- 2026-06-06 user 拍板「目前的紀律嚴謹是好的,應該保留」
- 對齊「false positive > over-conservative」精神;**紀律緊不是 bug,是 design intent**
- 衍生 NEW workflow feature(把警覺度變教學工具)而不是放寬紀律

---

## 9. Sprint C / B2 / v0.4 Handoff 注意事項

### 9.1 必讀文件清單(順序)

1. **本檔**(`SPRINT_B_CLOSURE.md`)— 全段狀態 + 紀律 + 邊界
2. `docs/PROJECT_HISTORY.md` §10 優先 7 (B1) + 優先 8 (B1-Grade) + §14 2026-06-04 / 05 / 06 多條
3. `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3(spec 主檔,**重點看 §0.3 / §2.3 caveat / §7.1 / §7.2 / §9 phase plan**)
4. `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(v0.3 baseline + 2026-06-06 ground truth + user 拍板)
5. 兩個 project memory(會自動載入)— safety_first + workflow_feature
6. `docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.7.1(B1 spec,**深查 v0.7 scoring extraction 教訓**)
7. `docs/KICKOFF.md` §1.1(B2 範圍 — Sprint C 啟動時參考)

### 9.2 範圍邊界提醒(對齊 PROJECT_HISTORY §11 禁區 + Sprint B 新加)

- ❌ **不碰 §11 禁區**:`grading-prompt.js` v1 / Make.com 場景 2 / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`
- ❌ **不改已穩定 B1 + B1-Grade prompt / validate / grader 邏輯**(v0.7.1 / v0.3 已 user 拍板紀律維持)
- ❌ **不放寬 F4 / G9 / sorting cascade 紀律**(user 2026-06-06 拍板)
- ❌ **不擴 baseline_tests / 不動 Sprint A v2 schema**
- ❌ **不 push origin/main**(Railway production;commit on `sprint-b/day5-end` backup branch,跟 main 同步)
- ❌ **不靠 AI 自動 confidence score 當 verdict 等價**(對齊 F4 拍板)
- ❌ **不引入 needs_human 之外的 partial correct 狀態**(spec §1.2 baseline 二元)

### 9.3 給 web Claude 寫 Sprint C / B2 / v0.4 spec 的關鍵問題

1. **B2 工作流啟動嗎?** 還是 Sprint C 先擴 sample?(KICKOFF §1.1 規劃但 Sprint B 沒做;B1-Grade Pass 4 已可消費 blueprint + 學生卷,B2 該設計 → 需 web Claude 決定優先序)
2. **Sprint C 樣本擴充先做哪份 paper?** 
   - paper-38(已有 Pass 1 v0.7,但 Q2 月曆圈 type=unknown 留 Sprint C)
   - s3(Pass 1 v0.7 raw 結構好但 Pass 2 v0.7-aligned 沒跑)
   - 建議:先 paper-38(更穩);s3 等 blueprint 穩(對齊 F7 + §9.3)
3. **v0.4 spec 寫不寫?**(對齊 user 2026-06-06 拍板「目前的紀律嚴謹是好的,應該保留」)
   - **預設不寫** — 等 Finding E 殘縫再現 1 次或 NEW workflow feature 需要時才寫
   - 不要因「想升 v0.4」就動 spec
4. **NEW workflow feature「illegible → 學生重寫」何時設計?**(等 Sprint C 後 / B2 上線時做)
   - UI 設計:學生 App vs 家長 line vs 教師 dashboard
   - 重寫流程:同 stitched 圖 vs 新照片
   - 對齊 v0.3 strict 紀律 + 加 UX layer
5. **累計 cost 30% 用了;剩 70% / NT$140 額度怎麼分配?**
   - Sprint C 擴 sample:~20 個 Phase I-style regression × NT$2-3 = ~NT$50
   - B2 開發 + 測試:~NT$30
   - 剩 ~NT$60 buffer 給 v0.4 spec / 重跑 / 觀察殘縫再現

### 9.4 跨電腦工作風險(對齊 SPRINT_A_CLOSURE §7.3)
- 不 push origin/main:**跨電腦時 user 要先 pull → 本地有未 push commits 會衝突**
- 解法:user 切電腦前手動 push 到 `sprint-b/day5-end`(對齊 GitHub 為準紀律,且 origin/main 不影響 Railway prod)

### 9.5 兩 project memory 自動載入(下次 session 接手用)

| Memory | 內容摘要 |
|---|---|
| `project_b1grade_v03_safety_first.md` | v0.3 加 3 條保守保護;Finding E 緩解非關閉;退路 + 重評時機 |
| `project_b1grade_v04_workflow_feature.md` | v0.4 紀律維持(不放寬)+ NEW workflow feature「illegible → 學生重寫」(B2 上線時做) |

---

## 10. 引用 / 進一步資料

- `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3(spec 主檔,1100+ 行)
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(v0.3 baseline + ground truth + user 拍板)
- `docs/SPRINT_B_B1_GRADE_RESULTS.md`(v0.2 Phase J n=3 results + §8 ground truth)
- `docs/SPRINT_B_B1_GRADE_V0_3_HANDOFF.md`(v0.3 spec review handoff 488 行;Sprint B 過程 reference)
- `docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.7.1(B1 spec 主檔,~1300 行)
- `docs/SPRINT_B_DAY6_STATUS_REPORT.md`(v0.7.1 handoff;Sprint B 中段 reference)
- `docs/SPRINT_B_DAY3_RESULTS.md`(B1 三 paper 真跑紀錄)
- `docs/PROJECT_HISTORY.md` §10 優先 7 + 優先 8 + §14 2026-06-02 ~ 06-06 milestone
- `docs/SPRINT_A_CLOSURE.md`(Sprint A 收尾模式參考,本檔對齊此 pattern)
- `docs/KICKOFF.md` §1.1(B2 範圍規劃)

---

*End of SPRINT_B_CLOSURE.md*
*Generated 2026-06-06 — Sprint B 全段(B1 + B1-Grade)收尾;28 commits not pushed origin/main;cost 30.05% gate;對齊 v0.3 strict 紀律維持 + Finding E 緩解非關閉 + NEW workflow feature 候選;給 web Claude 決定 Sprint C / B2 / v0.4 spec 優先序*
