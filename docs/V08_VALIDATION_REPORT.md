# TR1 v0.8 Prompt 驗證報告

> **建立日期**:2026-06-27
> **對齊**:`docs/SPEC_tr1_accuracy_fixes.md` §3 + §4 Layer 1
> **PR**:#4(TR1 Phase 1c §3,Pass 1 prompt v0.7 → v0.8)
> **資料來源**:`logs/v08-validation/*.pass1.json`(gitignored)+ `logs/v08-validation/marks.json`(gitignored,user web UI 後驗)+ `output/KH_G1S2_MA_PL/R*_review.json`(老師原始 audit)
> **驗證工具**:`scripts/diagnostics/rerun-pass1-v08-validation.mjs` + `scripts/diagnostics/serve-v08-validation.mjs`(都 gitignored)

---

## 1. 最終 verdict

✅ **v0.8 通過驗證,保留**(已 merged in PR #4)。

17 卷 sample(40% of R01-R42)確認 v0.8 prompt 大幅修對 phantom case,**3 個真實 regression**(R24 × 2 + R02 × 1)集中在「分類填空」+「圈選干擾選項」題型,**非系統性缺陷**,信噪比 ≈ **9:1**。

### ⚠️ Framing 釋疑(避免誤解)

**3 個 regression 是 hypothetical,不是現況 bug**:
- `output/KH_G1S2_MA_PL/R*.json` 內 **本來就是 v0.7 Pass 1 結果**(commit `6be786c` 跑的)
- v0.8 prompt 只在 `logs/v08-validation/R*.pass1.json`(gitignored)做過驗證 rerun,**從未 copy 回 output/**
- 所以「R24 Q4-1 砍剩 2 pos」是「**如果**未來用 v0.8 取代 v0.7」會發生的事 — 不是現在 output/ 有 bug
- → **目前 R02/R24 audit data 仍是 v0.7,不需要立刻修正**

**Regression 標記的用途**:
- 未來 R29-R42 重跑 v0.8 時,若卷面有同類題型(雨傘分類 / 干擾選項圈選 / 多選項干擾),要肉眼複查
- 若未來真的要 cherry-pick v0.8 改進回 R02/R24,要避開這 3 個 sub_q
- 留作 v0.9 prompt 設計參考(描述風格 + 干擾選項 + 雙語意 case 等)

---

## 2. 執行摘要

| 維度 | 數值 |
|---|---|
| Sample size | 17 卷 / 42 卷 (40%) |
| API cost | **NT$46.82** (< NT$50 single gate;~7.8% 週 NT$600 budget) |
| 跨層級變動 | 25 個 sub_q-level MISSING + 50 個 sub_q-level ADDED entries(cross-check 抽出) |
| 自動分類修對 | ~43 個(cross-check 對應 user p1_ flag) |
| 人工複查 questionable | 30 個(透過 web UI 一一對照空白卷 + 標答 + v0.7/v0.8 結構) |
| **最終結果** | **27 修對 ✅ + 3 真實 regression ⚠️**(case #11 R02 Q4-2 user 後驗確認誤點,reclassify 為 regression) |

---

## 3. Phase 分階段結果

| Phase | 卷 | Cost | MISSING | ADDED | 通過 R06/R14 對照組? |
|---|---|---|---|---|---|
| A | R06, R14 | NT$4.39 | 0 | 0 | ✅ |
| B | R03, R04, R05, R11, R28 | NT$14.89 | 10 | 20 | (不適用) |
| C | R02, R07, R09, R10, R20, R24, R26, R27, R29, R30 | NT$27.54 | 15 | 30 | (不適用) |
| **總** | **17 卷** | **NT$46.82** | **25** | **50** | ✅ Phase A 嚴格通過 |

---

## 4. v0.8 修對的大宗信號(對齊老師原意)

老師 review 留的 phantom note,v0.8 prompt 主動修對:

| 卷 | sub_q | 老師 note | v0.8 行為 |
|---|---|---|---|
| R04 | Q1-1~Q1-4 | 「共三格」(4 次) | dropping 第 4 pos `-d` × 4 ✅ |
| R05 | Q3-1, Q3-2 | 「應該只有一格」 | dropping 第 2 pos `-b` × 2 ✅ |
| R07 | Q3-5, Q3-6 | 「只有四格」 | dropping 第 5 pos `-f` × 2 ✅ |
| R26 | Q1-1~Q1-3 | 「共3格」 | dropping 第 4 pos `-d` × 3 ✅ |
| R26 | Q4-1, Q4-2 | 「共4格」 | dropping 第 5 pos `-e` × 2 ✅ |
| R28 | Q6-1 | 「共4格」 | dropping 第 5 pos `-e` ✅ |
| R28 | Q6-2 | 「共3格」 | dropping 第 4, 5 pos ✅ |
| R04 | Q3-1, Q3-2 | 「應該要有 5/8 格」 | +5/+6 pos ✅ |
| R20 | Q2-1~Q2-5 | 「應該要有兩格,一格是算式」 | +5 pos(每 sub_q +1 算式格)✅ |
| R26 | Q2-1, Q2-2 | 「共7格」 | +4 pos ✅ |
| R11 | Q3-1 | 「應該是 36 格 4*9」 | +4 pos ✅ |
| R27 | Q1-3, Q1-4 | (user 後驗:該 sub_q 不該存在)| **dropping 整個 sub_q × 2** ✅ |

→ 老師 review 留的 62 次「示意格 / 該幾格」phantom note,v0.8 在 sample 內**幾乎全部正確修正**。

---

## 5. ⚠️ 3 個真實 regression(non-systemic;**output/ 已是 v0.7,不需立即修**)

> User 2026-06-27 拍 Option C:不立即 cherry-pick v0.8 進 R02/R24/R26。下方 regression 是「v0.8 若取代會發生」的問題,留作未來 cherry-pick 評估時對照。

### 5.1 Case #7:R24 Q4-1 MISSING Q4-1-c, Q4-1-d

**verdict**:⚠️ regression
**user note**:
> 這裡其實有四格,左邊兩格是要填文字來形容類別的名子(標準答案是說文字僅供參考),右側兩個是要寫文字描述的雨傘數量。所以應該是要有四格。但是 AI 標示的 ABCD 並無法幫助閱讀者知道對應的位置是哪個。

| | v0.7 | v0.8 |
|---|---|---|
| pos 數 | 4(Q4-1-a/b/c/d)| 2(砍掉 c/d)|
| 是否對齊實體 | ✅ 對(實體 4 格)| ❌ 缺 2 格 |

**衍生 v0.9 backlog**:pos.notes 用 ABCD label 對人類 reader 不易判實際位置,可考慮 v0.9 prompt 加「描述用相對方位(左上 / 右下 / 第 N 列)」。

---

### 5.2 Case #17:R24 Q2-4 ADDED_SUB_Q

**verdict**:⚠️ regression
**user note**:「這題不應該存在」

| | v0.7 | v0.8 |
|---|---|---|
| Q2-4 sub_q | 沒有 | 多拆出來(2 pos:選項「夠」/「不夠」)|

---

### 5.3 Case #11:R02 Q4-2 — v0.8 多拆 d(user 後驗確認誤點)

**verdict (final)**:⚠️ regression(user 2026-06-27 後驗確認)
**user note**:
> 這裡反而是 v0.7 捕捉的內容和描述比較接近,這題應該只要保留 v0.7 old 的 Q4-2-a Q4-2-a

| | v0.7 | v0.8 |
|---|---|---|
| pos 數 | 3(Q4-2-a/b/c)| 4(+ Q4-2-d) |
| 描述對齊實體 | ✅(user 認可)| ❌(多拆)|

**衍生 v0.9 backlog**:雙重 acceptable 答案 case 不該硬拆成多 pos(此 case「v0.7 已對」即停)— 留 v0.9 prompt design 評估。

---

## 6. 後續行動清單

| # | 動作 | 範圍 | 優先 |
|---|---|---|---|
| 1 | **不立即修正 R02/R24/R26**(2026-06-27 拍 Option C)| output/ 已是 v0.7,不動。3 處 regression 留作未來 cherry-pick 評估 | 🟢 已決定 |
| 2 | **R29-R42 重跑用 v0.8 作 baseline** | 既然 v0.8 通過,對未審 14 卷重跑 Pass 1 給老師審。**重跑時要肉眼複查**雨傘分類 / 干擾選項 / 多選干擾 case(對齊 §5.1-5.3 regression pattern) | 🟡 中(軌道一推進) |
| 3 | **v0.9 prompt backlog 兩條候選** | (a) pos label「相對方位」描述改進(§5.1 衍生);(b) 雙重 acceptable 答案不該過拆(§5.3 衍生) | 🔵 一般(留 v0.9 design 評估) |
| 4 | **未來 cherry-pick 評估** | 若決定 v0.8 改進進 R02/R24,需 Option B(`output/corrected/`)流程;本次 Option C 不執行 | 🔵 低(等 R29-R42 closure 後評估) |

---

## 7. 紀律對齊

- ✅ SPEC §4 Layer 1 階梯執行(dry-run → R06/R14 對照 → canary → 抽樣)
- ✅ SPEC §4 line 111 硬性失敗條件嚴格定義(R06/R14 真實 pos 消失)→ **0 命中,通過**
- ✅ SPEC §5 成本閘(單卷估 / NT$50 single / NT$600 週)→ **本驗證 NT$46.82 在限內**
- ✅ User 2026-06-06「strict 紀律維持」+ 2026-06-27 invariant 拍板(SPEC §2.1)
- ✅ 對齊 `docs/TR1_R01-R28_ERROR_ANALYSIS.md` §3.2 三大類診斷(示意格誤算 62 次)

---

## 8. References

- `docs/SPEC_tr1_accuracy_fixes.md`(SPEC §3 prompt 改動 + §4 驗證流程)
- `docs/SPRINT_B_B1_PROMPT_DRAFT.md` §8.19 v0.7.1 → v0.8 拍板紀錄
- `docs/TR1_R01-R28_ERROR_ANALYSIS.md`(283 錯誤量化背景)
- PR #4 https://github.com/bbhsunbox-stack/homework-grader/pull/4 (TR1 Phase 1c §3 落地)
- `scripts/diagnostics/rerun-pass1-v08-validation.mjs`(驗證 driver,gitignored)
- `scripts/diagnostics/serve-v08-validation.mjs`(web UI,gitignored)
- `logs/v08-validation/marks.json`(user 後驗 raw marks,gitignored)
- `logs/v08-validation/R*.pass1.json`(v0.8 Pass 1 outputs,gitignored)

---

*End of V08_VALIDATION_REPORT.md*
*v0.8 prompt 確認保留 — R24 兩個 regression 留下個 task 手動修;R29-R42 可用 v0.8 baseline 重跑供老師審。*
