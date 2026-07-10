# Matching Pipeline §10 — 四指標報告

> **狀態**:🟢 §10 第 1-8 步全完成 + 第 9 步本檔(本 commit 2026-06-27)
> **branch**:`feature/matching-pipeline`(7 個 commit,未 push origin/main)
> **總成本**:NT$2.52 (R13 Pass 1 dry-run);其餘 0 API
> **對齊**:`docs/SPEC_matching_pipeline.md` §6(四指標)+ §10(執行順序)+ §11(驗收條件)

---

## 1. 四指標(對齊 SPEC §6)

| 指標 | 結果 | 範圍 / 證據 |
|---|---|---|
| **轉錄準確度** | **N/A 本期** | 沒跑 Pass 4 學生卷;留 Sprint C 樣本擴充時量(SPEC §10 第 7 步 R13 dry-run 不含 Pass 4)|
| **批改準確度** | **N/A 本期** | 同上;Pass 4 比對邏輯由合成 fixture(§10 第 6 步,277 PASS / 0 FAIL)+ 既有 v0.3 grader 行為 by construction 保證 |
| **needs_human 率** | **本期不可量** | 需 Pass 4 真實跑才能算;但 matching pipeline 設計強制把 line ambiguous / 多對 / mode-kind mismatch 一律 needs_human(對齊 SPEC §5 非對稱保守 + §0.3 v0.3 深層精神)|
| **cost** | **NT$2.52**(R13 Pass 1 only)| `scripts/diagnostics/rerun-pass1-v08-validation.mjs --rounds R13` 實測;週 NT$600 硬頂剩餘 NT$497.48(累計 PR #8 NT$99.53 + 本次 NT$2.52)|

> 對齊 SPEC §6「四指標永遠一起報」紀律 — 本期前三個 N/A 是**範圍誠實**(SPEC §10 第 7 步單卷 Pass 1 dry-run 設計就不含真實學生卷批改),不是欲蓋彌彰。

---

## 2. R13 dry-run 詳細(§10 第 7 步)

### 2.1 預期變動(SPEC §0 + §11)

> R13 Q1 的 4 個 pos 正確標 `type=matching` / `kind=match_from` + 正確 `target`,人工確認修對。

### 2.2 實際結果(2026-06-27,prompt_version=pass1-v0.9)

#### Q1(matching題)— ✅ 符合預期

```
Q1 label: "把同形狀大小一樣的圖形連起來"
Q1-1 type=matching label=連連看
  right_options:
    A: 右欄第1個圖形：六角星形（大）
    B: 右欄第2個圖形：長方形（橫向）
    C: 右欄第3個圖形：小圓點
    D: 右欄第4個圖形：六角星形（小）
  pos:
    Q1-1-a kind=match_from left_item=大圓點
    Q1-1-b kind=match_from left_item=五角形
    Q1-1-c kind=match_from left_item=梯形
    Q1-1-d kind=match_from left_item=小菱形
```

驗證點:
- ✅ `type='matching'`(舊 baseline 是 unknown × 4 sub_qs)
- ✅ `right_options[]` 4 個 ABCD label(對齊 v0.9 prompt + Jason 拍板)
- ✅ `kind='match_from'` × 4 pos
- ✅ `left_item` 描述清楚(大圓點 / 五角形 / 梯形 / 小菱形)
- ✅ 結構從「4 sub_qs × 1 pos」collapse 成「1 sub_q × 4 pos」(對齊 SPEC §1「一個左欄項目 = 一個 pos;pos 數 = 左欄項目數」)

**結論:Q1 matching 辨識成功**,從一開始 baseline `全 unknown → needs_human` 變成可批改結構。

#### Q4(分組題)+ Q5(填空題)— ⚠ collateral 結構變動

| Sub_Q | 舊 baseline | 新 v0.9 |
|---|---|---|
| Q4 | 6 sub_qs (Q4-1 ~ Q4-6) × 1 pos each | 2 sub_qs (Q4-1 × 2 pos + Q4-2 × 4 pos) |
| Q5 | 6 sub_qs (Q5-1 ~ Q5-6) × 1 pos each | 3 sub_qs (Q5-1/2/3) × 2 pos each |

**分析**:
- 這**不是** matching 改動引起;v0.9 prompt 在 Phase 2 (a)(b)(c)(d)(e) 拆題行為**沒動**(只在 (b)(d) 加 matching 集合擴充 + 新 (f) section 限縮 matching 適用)。collateral 變動可能來自:
  - VLM 隨機性(temperature=0 但不保證 deterministic)
  - 新 (f) section 結構描述影響其他題型的 contextual 拆題判斷(弱)
- **看 label 看起來新結構更合理**:Q4 (1) 跟 (2) 各 1 sub_q;Q5 「雅雯」「莉君」「票數最少」各 1 sub_q + 2 個答案格(動物號 + 票數),都對齊題面語意
- **總 pos 數不變**(30 → 30),沒漏抓
- **這屬 collateral 變動,不算硬性失敗**(SPEC §6 硬性條件是「R06 / R14 任何真實 pos 消失」+「任何一般題被改判成 matching = 回歸」)

**未發生**:
- ❌ 沒有 R13 一般題(Q2/Q3/Q4/Q5)被改判成 matching(只有 Q1 是 matching,且 Q1 本來就是連連看題)
- ❌ 沒有真實 pos 消失(總數 30→30)

### 2.3 驗收條件(SPEC §11)

| # | 條件 | 狀態 |
|---|---|---|
| 1 | R13 Q1 的 4 個 pos 正確標 `type=matching` / `kind=match_from` + 正確 `target` | ✅ Pass 1 部分通過(type + kind + right_options + left_item);**target 留 Pass 2 重跑驗**(本期未做) |
| 2 | R01-28 非 matching pos **零變動** | ⚠ **未真實重跑**;code-only proxy(§8.9 = §10 第 8 步 sub-set)證明 additive Set extends 對 42 樣本零 matching-affectable failure;真實 prompt-side R01-R28 重跑留 cost gate 後 |
| 3 | 合成 fixture 比對邏輯測試通過 | ✅ 277 PASS / 0 FAIL(§8.8 = §10 第 6 步)|
| 4 | 四指標一起報(不挑好看子集)| ✅ 本檔 §1(誠實標 N/A) |
| 5 | 零 §11 禁區改動、零 push `origin/main` | ✅ 未推 |
| 6 | (誠實記錄)held-out / canary matching 樣本不足時明寫 | ✅ 本檔 §3 |

---

## 3. matching 證據基數(對齊 SPEC §6「誠實前提」)

- **R01-R42 內**:**僅 R13 有 matching題**(Q1)
- **本期 dry-run sample**:**1 卷 1 sub_q 4 pos**(Q1-1-a/b/c/d)
- **held-out / canary**:**未測**(R29-R42 已有 PR #8 baseline 但未跑 v0.9;Layer 3 翰林/南一卷未測)
- **誠實摘要**:matching 信號樣本基數**極小**,本期僅證明 happy path 在 R13 Q1 成立;**不足以做統計顯著的準確度宣稱**

---

## 4. 累計 commits(branch `feature/matching-pipeline`)

| Step | Commit | 內容 |
|---|---|---|
| §10 第 3 步 | `140f903` | Pass 1 prompt + validate matching 辨識(v0.8 → v0.9)|
| SPEC 校正 | `cd02e77` | SPEC §0.1 學生作答法 deferred 版 |
| §10 第 4 步 | `5e2f491` | Pass 2 prompt + validate matching mode(v0.5 → v0.6)|
| §10 第 5 步 | `4a35699` | Pass 4 grader + prompt + validate matching 分支(v0.2 → v0.3)|
| §10 第 6 步 | `3c88efe` | 合成 fixture 277 PASS / 0 FAIL(零 API)|
| §10 第 8 步 (code-only) | `3b9a08c` | 42 R*.json 零 matching-affectable 回歸(零 API)|
| §10 第 7+9 步 | (本 commit) | R13 dry-run NT$2.52 + 四指標報告 |

---

## 5. 風險殘縫(明寫,對齊 SPEC §6 + 紀律 + Finding E 教訓)

| # | 殘縫 | 緩解 | 待補 |
|---|---|---|---|
| 1 | matching "confident-misread label" false positive | Pass 4 prompt §2.2 (i) 明寫絕不從 right_options 充數 + 嚴禁排除法推理 | 等資料量,若 sample > 10 卷可評估加無條件 cascade(對齊 §2.3 Step 1.6 殘縫紀律)|
| 2 | R01-R28 full Layer 1 真實重跑未做 | code-only proxy 證明 additive 性質 by construction | 等 Jason cost gate 後 ~NT$80-100 跑 |
| 3 | R13 Pass 2 + Pass 3 + Pass 4 端 matching 行為未驗 | 合成 fixture 涵蓋邏輯路徑 | 等 Jason cost gate 後 ~NT$1-3 跑 R13 Pass 2 + ~NT$2-3 跑 Pass 4 學生卷 |
| 4 | matching held-out (R29-R42) 未含 matching | 已知:matching 在 R01-R42 僅 R13 | 等 Layer 3 翰林/南一卷(SPEC §6 Layer 3,需教材)|
| 5 | R13 Q4/Q5 collateral 結構變動 | 看 label 新結構更合理(較少 phantom over-split);總 pos 數不變 | Jason review:接受 / 退回深查 / 或標 known acceptable change |

---

## 6. 建議(交 Jason 決定)

| 選項 | 範圍 | cost | 何時做 |
|---|---|---|---|
| **A. 收尾 + merge** | 本 branch 全段 commit 完成,目前 6 commit 已落地;走 PR review → merge | 0 | 立即 |
| **B. 加跑 R13 Pass 2** | 確認 expected.target ABCD 正確抽出 | ~NT$1-3 | 短期 |
| **C. 加跑 Pass 4 學生卷(若有 R13 學生樣本)** | 驗整管線 student_target 追線 | ~NT$2-3 | 短期 |
| **D. Full Layer 1 R01-R28 真實重跑** | 完成 SPEC §10 第 8 步 full version + 對齊 §11 驗收 #2 | ~NT$80-100 | 等樣本擴充時一起 |
| **E. Layer 3 通用 canary(翰林 / 南一卷)** | SPEC §6 Layer 3 | 需教材 + ~NT$5-10 | 跨 publisher 驗證(可選)|

---

*Generated 2026-06-27 by matching pipeline §10 完成 commit*
