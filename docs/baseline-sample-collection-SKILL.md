---
name: baseline-sample-collection
description: Guide the user through collecting, photographing, and uploading 30-40 homework samples for Sprint 0 baseline accuracy testing of the "安親班作業批改與遊戲化獎勵系統" (homework-grader) project. Use this skill whenever the user mentions baseline 樣本, 拍照, 紅筆批改, ground truth, /baseline-upload, baseline 報告, /baseline-report, "我要開始拍作業了", "怎麼拍照", "標註樣本", or anything related to Sprint 0 sample preparation. Also use when the user is partway through collection and asks "下一份要拍什麼", "我這份算哪一類", "報告看起來怪怪的". The user has 0 technical background, photographs homework manually with a phone, and cannot afford to mis-tag samples (each mis-tagged sample wastes API budget AND poisons the baseline accuracy dataset).
---

# Baseline Sample Collection SOP

## Why this skill exists

Sprint 0 of the `homework-grader` project requires building a baseline accuracy dataset of 30-40 homework samples. Every sample takes the user real physical effort (photographing, red-pen marking, uploading) and real Anthropic API cost (≈ NT$0.38 per sample for AI grading + ground truth parsing). If a sample is mis-tagged or poorly photographed, that effort is wasted and the resulting accuracy numbers in `/baseline-report` will be misleading — which then leads to wrong decisions in Sprint 3.

This skill exists to make sure every sample is **photogenic, correctly tagged, and useful** before it consumes budget.

---

## When to trigger

Trigger this skill whenever the user is:
- About to start photographing samples
- In the middle of collection and asking which category a sample belongs to
- Uploading via `/baseline-upload` and choosing tags
- Reviewing `/baseline-report` and wondering whether more samples are needed
- Confused about what counts as which failure mode

---

## The 5 Failure Modes (memorize these)

These are the 5 known weak points of the current grading prompt (from `PROJECT_HISTORY.md §7.1`). Every sample should fall into **one or more** of these categories, OR be tagged as `normal` (control group). Knowing which mode a sample exercises is essential — that's how `/baseline-report` slices the accuracy by category.

### Mode 1: `parenthesis` — 括號內填答歸屬錯誤

**Symptom**: Claude treats numbers inside `( )` as belonging to the previous question instead of the current question's answer.

**Sample looks like**:
- Question format: `___ + ___ = ___ ( ___ )`
- Or: 填空題答案寫在「( )」內
- Common in: 數學連加減、單位換算、應用題答案欄

**How to find one**: Look for any 數學題目 where the answer slot is bracketed, especially when bracketed answers appear next to other numbers.

---

### Mode 2: `remainder` — 餘數進位題不讀題只看算式

**Symptom**: Claude looks at the equation `500 ÷ 6 = 83 餘 2` and judges student's answer `83` as correct, when the question actually asks "幾輛車?" — which requires **84** (round up because the remainder still needs a car).

**Sample looks like**:
- 應用題涉及「至少需要幾個 / 幾輛 / 幾組」
- 算式結果有餘數但實際答案要進位
- Common in: 中年級以上的除法應用題

**How to find one**: Look for division word problems where the realistic answer requires rounding up (people, vehicles, boxes), not the raw quotient.

---

### Mode 3: `unit` — 多元素答案漏單位/漏元素

**Symptom**: Question asks two things ("幾顆?剩幾顆?"), student writes both answers, but Claude only compares the first number or ignores units.

**Sample looks like**:
- 題目同時問兩個或以上的數量
- 答案需要寫「X 顆,剩 Y 顆」這種多段式
- Common in: 國小數學分配題、剩餘題

**How to find one**: Look for questions with two question marks `?` or "分別是" / "各是" / "...又..." 句式.

---

### Mode 4: `example` — 範例算式被當學生作答

**Symptom**: The question itself includes a worked example like `例:48 ÷ 8 = 6`, and Claude treats the example as the student's answer.

**Sample looks like**:
- 題目區塊有「例」、「範例」、「Example」字樣
- 題目附了一個已解的算式作為示範
- Common in: 介紹新題型時的第一題

**How to find one**: 課本式作業、新單元第一頁、應用題訓練教材常有「例題」。

---

### Mode 5: `unit_in_answer` — 標準答案有單位但批改只比數字

**Symptom**: Standard answer is `"23 段"` but Claude only compares `"23"` and judges correct, missing that student wrote no unit or wrong unit.

**Sample looks like**:
- 標準答案本身含單位:`5 顆`, `23 段`, `12 公分`, `3 杯`
- 學生若漏寫單位也算錯,但 Claude 可能放過

**How to find one**: 任何「具體物品數量」答案,或「測量結果」答案.

---

### Mode 0: `normal` — 對照組(必須有)

**這不是 failure mode**, but you need 8-10 normal samples as control group. Pick **ordinary** homework with no special trickery — just standard 加減乘除、填空、選擇 — to measure the AI's baseline accuracy when nothing weird is going on.

If `normal` accuracy is already low, the problem is bigger than the 5 failure modes; if `normal` is high and the 5 modes are low, the 5 modes are confirmed.

---

## Sample Distribution Target

Aim for this distribution across 30-40 total samples:

| Category | Tag | Target count | Why this number |
|---|---|---|---|
| 餘數進位題 | `remainder` | 5 | Highest risk, need enough to confirm |
| 多元素答案 | `unit` | 5 | High risk, varies by subject |
| 括號內填答 | `parenthesis` | 4 | Moderate risk |
| 範例算式題 | `example` | 4 | Moderate risk |
| 標準答案含單位 | `unit_in_answer` | 4 | High risk |
| 一般對照組 | `normal` | 8-10 | Baseline reference |
| **Total** | | **30-32** | Statistical floor for slicing |

Also balance across the 3 grading modes (about 1/3 each):
- `with_questions` — 標準答案含題目和正確答案
- `answers_only` — 標準答案只有正確答案
- `no_answer_key` — 沒有標準答案(最易出錯,務必測)

A single sample can carry **multiple failure-mode tags** if it genuinely exercises more than one — e.g. 餘數題的答案是「84 輛」就同時是 `remainder` + `unit_in_answer`.

---

## Photographing checklist

Every sample requires 2 photos (sometimes 3). For each photo, verify all four points:

### Photo 1: 原版作業(學生寫完,老師還沒改)

- [ ] **光線**:自然光最好,或室內白光燈。避免黃光、避免閃光燈反光。
- [ ] **直角**:手機正對作業紙,不要從側邊拍。題目和答案的字都能正面讀出。
- [ ] **完整**:整份作業全部入鏡,包括題號、題目、學生的所有答案。不要切到任何題目。
- [ ] **清晰**:每個字都能用肉眼讀出來。如果你瞇眼看不清楚,Claude 也看不清楚。

### Photo 2: 紅筆改過版本

- [ ] **紅筆顏色明顯**:用真的紅色筆,不要用粉紅、橘色、紫色。
- [ ] **每題都有標記**:對的打勾或留白,錯的打叉/畫線/寫正確答案。**沒改的題目要避免**(讓 Ground Truth 解析時不會猜)。
- [ ] **總分顯眼**:在最上面或最下面用紅筆寫「○ / 100」或「78 分」,圈起來。位置一致(每份都寫在同一個位置最好)。
- [ ] **修正答案寫旁邊**:錯題若有正解,寫在學生答案旁邊清楚的位置。

### Photo 3: 標準答案照片(可選)

- 如果有印刷版標準答案,順便拍一份,系統會自動關聯。
- 沒有也可以,該份樣本走 `no_answer_key` 模式。

---

## Naming convention

When the upload page asks for `sample_label`, use this format strictly:

```
{年級}-{科目}-{主要 failure mode}-{流水號}
```

**Examples**:
- `三年級-數學-remainder-01`
- `四年級-國文-unit-02`
- `五年級-英文-normal-03`
- `三年級-數學-parenthesis-remainder-01`(雙標籤時 mode 用 dash 連接)

Why this matters: 35 份樣本傳完後,你和 AI 都得能一眼看出哪份是哪份。沒命名規範會在 `/baseline-list` 變一團亂。

---

## Upload batching strategy

Don't upload all 30-40 at once. Use this 3-batch strategy:

### Batch 1: Diagnostic (5 samples)
- One sample from **each** failure mode (5 total)
- All with `with_questions` mode
- **Upload, then immediately check `/baseline-report`**

If any failure mode shows 0% accuracy in Batch 1, **stop and discuss with the conversational Claude** before continuing. There might be a bigger problem worth pivoting around (e.g., the Ground Truth prompt itself is broken).

### Batch 2: Coverage (15-20 samples)
- Fill out each failure mode to the target count
- Mix `answers_only` and `no_answer_key` modes
- Check `/baseline-report` again — look for surprises

### Batch 3: Control group + edges (10 samples)
- The 8-10 `normal` control samples
- Any edge cases you discovered while collecting (e.g. "this one looks weird, let me throw it in")
- Final check on `/baseline-report`

This batching also limits **cost exposure** — if something is misconfigured, you discover it after 5 samples (NT$2) instead of 35 samples (NT$13).

---

## Common mistakes to avoid

| Mistake | Consequence | Prevention |
|---|---|---|
| 紅筆模糊不清,Ground Truth 解析判 `uncertain` | 該樣本被排除出統計 | 拍前肉眼檢查紅筆夠清楚 |
| 拍歪了 → Claude 讀題出錯 | AI 批改與 Ground Truth 都不準,雙重污染 | 直角拍,不要側拍 |
| 同一份作業重複上傳兩次 | 同一份樣本佔兩筆,統計偏差 | 上傳前在 `/baseline-list` 搜 sample_label |
| Failure mode tag 亂點 | `/baseline-report` 分組統計失真 | 上傳前看一下本文件 Mode 1-5 定義 |
| 全部都是數學 | 國文/英文無數據,不知道是否一樣壞 | Batch 2 強制至少 3 份國文 + 2 份英文 |
| 全部都是 `with_questions` | 不知道 `no_answer_key` 多差 | Batch 2 強制至少 5 份 `no_answer_key` |

---

## Reading the report

When you check `/baseline-report` after each batch, focus on these three numbers:

1. **`overall.perfect_match_count` / `total_samples`** — 整體有多少份完全相符。低於 50% 表示無人化批改還太早。
2. **`by_failure_mode.<mode>.accuracy`** — 哪個 failure mode 最慘。下一個 Sprint 的 prompt v2 應該優先修這個。
3. **`by_grading_mode.no_answer_key.accuracy`** — 沒有標準答案時準確度多低。決定了「老師沒上傳答案能不能讓 AI 自己批」這個產品決策。

If any of these is **dramatically different from your expectation**, stop and discuss before continuing collection — the dataset itself might be telling you something the original Sprint 0 plan didn't anticipate.

---

## End-of-collection checklist

Before declaring "Sprint 0 樣本收集完成":

- [ ] 至少 30 份樣本上傳完成,`/baseline-list` 顯示 `completed` 狀態
- [ ] 5 個 failure modes 每個都至少 4 份
- [ ] 3 個 grading modes 每個都至少 8 份
- [ ] 至少 8 份 `normal` 對照組
- [ ] 至少 2 個科目代表(光數學不夠)
- [ ] `/baseline-report` 載入正常,所有分組統計都有數字(沒有 `null` / `N/A`)
- [ ] 把 `/baseline-report` 的 JSON 或截圖存一份,交給對話中的 Claude 解讀並決定 Sprint 3 方向

Once all checks pass, the user should tell the conversational Claude: *"baseline 收集完成,這是報告,我們來決定 Sprint 3 做什麼。"*

---

## Communication with the user

The user is 0-tech-background and is doing physical photography work — be encouraging, concrete, and never patronizing. When the user asks "這份算哪一類", give a one-sentence answer with the mode tag, not a lecture. When the user asks "夠了嗎?", check the distribution table above and answer with specific missing counts.

If the user gets stuck or frustrated (this is tedious physical work), it's appropriate to acknowledge that and remind them: *"這 30 份樣本是整個 Sprint 0 唯一靠你的部分,跑完它之後 AI 會接手所有後續工作。"*
