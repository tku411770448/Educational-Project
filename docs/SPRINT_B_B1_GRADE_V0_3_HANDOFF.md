# SPRINT_B_B1_GRADE_V0_3_HANDOFF — 給 web Claude 寫 v0.3 spec draft 的 handoff

> **建立日期**:2026-06-04(Sprint B1-Grade Day 0 晚,Phase J n=3 regression 收尾後)
> **目的**:把 v0.2 spec 落地 Phase A-J + ground truth review 的完整狀態打包給 web Claude,讓它寫 v0.3 spec draft(主題:7 個 fork 拍板 + 6 backlog 落 spec)。
> **誰寫的**:Claude Code(本機 session,Phase J n=3 跑完 + user 人工核 transcription + verdict 確認 81.94%/97.22% 後)。
> **誰讀的**:web Claude(拿這份當 context,寫 v0.3 spec draft;不需先讀 PROJECT_HISTORY / SPRINT_B_B1_GRADE_DRAFT / SPRINT_B_B1_GRADE_RESULTS,本檔含必要摘要;深查再回 repo 看)。

---

## 0. TL;DR

**v0.2 spec(`docs/SPRINT_B_B1_GRADE_DRAFT.md`)Phase A-J 全綠**(commit `e27d64c` + `f01db6d` + `5c549a6` + `0c7dd85`,main = sprint-b/day5-end = `0c7dd85`,ahead origin/main 21,**不 push**)。Phase J 跑 s2 paper × 3 學生 = 72 grade decisions,**4 個第一級指標 final**:

- 轉錄準確度 **68/72 = 94.44%**(4 個 AI 讀錯)
- 批改準確度 baseline **59/72 = 81.94%**;post-Finding-A-fix counterfactual **70/72 = 97.22%**
- needs_human 率 **0%**(spec §0.3 期偏高 → AI 不夠保守)
- cost **NT$1.99/張**(預估 NT$3-6 在底)

**累計 cost TWD 53.53 / NT$200 gate = 26.77%**(預估 27-32% 在底)。

**Phase J 抽 6 finding + 6 backlog**:
- **A (HIGH)**: `compareCheckbox` 沒處理 ○/× → 11/24 Q3 false negative
- **B (LOW)**: checkbox incorrect `points_awarded=null` 而非 0
- **C/D (取消)**: stu-3 證 Pass 2 expected 沒問題
- **G8 候選 (MEDIUM)**: AI `phase_1_alignment.self_check_notes` 主動 surface「圖片 ≠ pos_list」 但 G1-G6a 仍全過(從 pre-flight paper-38 mismatch 抽,user TWD 3.06 wasted)
- **E (HIGH, NEW from ground truth)**: stu-3 Q4 sorting 連填 AI 把 `3` `2` 對調讀成 `2` `3` 剛好 match expected → code 灌水 +10 pts(false positive verdict 比 false negative 更危險;沒人 audit;違 spec §0.3 非對稱保守深層)
- **AI 保守度 (MEDIUM)**: needs_human 率 0% 太低,4 個轉錄錯 AI 全沒 flag
- **Pass 2 v0.5 → v0.7 自動 remap helper (MEDIUM)**: 防下次「雙閘門」對不上需手動建 hybrid

**v0.3 web Claude 該拍 7 forks**(詳 §6):normalize layer 怎麼擴 / G8 G9 怎麼定 / Finding E 修法選哪個 / AI 保守度怎麼 incentive prompt / Pass 2 remap helper 自動度 / metric definition wording 怎麼澄清(避免再算錯) / Sprint C 樣本擴充流程。

---

## 1. Sprint B1-Grade 全貌(Day 0 timeline)

| 階段 | 日期 | 狀態 | commit |
|---|---|---|---|
| **spec v0.1**(Code Claude 對 web Claude high-level spec 填 placeholder + user 拍 4 條)| 2026-06-04 早 | ✅ | `aed61d9` |
| **spec v0.2**(web Claude review 拍 5 條 + 4 lock-point 修)| 2026-06-04 早 | ✅ | `f1d9434` |
| **Phase B-I code 落地**(5 新檔 +1360 行;driver-only baseline + 共用 module)| 2026-06-04 中 | ✅ smoke 183/183 | `e27d64c` |
| **PROJECT_HISTORY §10 §14 第一次補**| 2026-06-04 中 | ✅ | `f01db6d` |
| **Phase J pre-flight mismatch**(user 上傳 paper-38 學生卷,AI 主動 surface)| 2026-06-04 下午 | ⚠ TWD 3.06 wasted | (沒 commit) |
| **Phase J 雙閘門 fix**(A2 hybrid remap)| 2026-06-04 下午 | ✅ 0 cost | (hybrid file gitignored) |
| **Phase J 3 s2 success**(stu-1/2/3 sequential)| 2026-06-04 下午 | ✅ TWD 5.97 | (logs gitignored) |
| **Phase K-L doc**(GRADE_RESULTS.md + PROJECT_HISTORY)| 2026-06-04 下午 | ✅ | `5c549a6` |
| **Transcription ground truth review**(user 人工核 72 pos)| 2026-06-04 晚 | ✅ 94.44% | (filled.md gitignored) |
| **Verdict ground truth review**(user 確認 13 mismatch + 81.94% final)| 2026-06-04 晚 | ✅ | (verdict-review.md gitignored) |
| **GRADE_RESULTS §1 metric 修 + §6 加 Finding E + §8 ground truth + PROJECT_HISTORY §14 同步**| 2026-06-04 晚 | ✅ | `0c7dd85` |
| **v0.3 spec review**(本檔)| 2026-06-04 晚 | ⏳ web Claude pending | TBD |

---

## 2. 當前已落地 code 架構(v0.2 spec)

### 2.1 檔案清單(server-side core)

```
server/lib/
├── pass4-grading-prompt.js     (242 行) PASS4_PROMPT_VERSION='pass4-v0.1' + PASS4_MODEL_CONFIG(sonnet-4-6 / 8192 / temp 0) + buildPosListFromPass1(剝 expected 防偏誤) + callPass4API
├── pass4-grading-validate.js   (262 行) validatePass4Transcription G1/G2/G3/G6a + PASS4_TRANSCRIPTION_FLAG_REASON_SET(5)+ PASS4_COMPARATOR_FLAG_REASON_SET(7 含 sub_q_mixed_verdict) + PASS4_FLAG_SCOPE_SET
├── pass4-grader.js             (705 行) 共用 module 核心: gradeWithBlueprint(transcription, pass1, pass2) 純函式 + normalizeRaw 3 條 + 3 comparator(exact/acceptable/checkbox)+ Step 1 per-pos + Step 2 per-sub_q aggregate + G4/G5/G6b code-side throw + precondition hasFullC1cEndorsement
├── grading-flag-store.js       (150 行) 獨立 schema 15 keys: transformGradingFlags + gradingFlagFilePath(blueprint_id, student_id) + appendGradingFlagsToFile
└── run-logger.js               (改 JSDoc 1 行) passName enum 加 'pass_4_grading_transcription'
```

### 2.2 driver / smoke(gitignored,scripts/diagnostics/)

```
scripts/diagnostics/
├── run_sprint_b_b1_day3.mjs    (~750 行,multi-cmd) 加 grade cmd + runGrade() thin wrapper:precondition check / 讀 Pass1+Pass2 JSON / stitch+compress 學生兩頁 / runWithRetry / gradeWithBlueprint / transformGradingFlags / 摘要報
└── smoke_sprint_b_b1.mjs       (+57 cases) testV4Normalize(3 條+串聯) / testV4Validator(G1/G2/G3/G6a happy + 6 negative) / testV4Grader(3 comparator + 4 旁路 + 4 aggregate case 含混合 needs_human) / testV4Constants
                                 smoke 183/183 全綠(126→183)
```

### 2.3 logs/ 落地 files(gitignored)

- `sprint-b-b1-day3-pass1-output-paper-s2-blueprint.json` — Pass 1 v0.7(過 `hasFullC1cEndorsement`)
- `sprint-b-b1-day3-pass1-output-paper-s2-blueprint.v05-final.json` — Pass 1 v0.5(人工核可)
- `sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v05-final.json` — Pass 2 v0.5 expected(人工核可)
- `sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v07-hybrid.json` — **A2 hybrid**(v05-final Pass 2 的 `Q1-2-a/b → Q1-3-a/b` remap;對齊 v0.7 結構;0 cost)
- `sprint-b-b1-grade-transcription-paper-s2-blueprint-{stu-1,2,3}.json` — AI transcription raw
- `sprint-b-b1-grade-output-paper-s2-blueprint-{stu-1,2,3}.json` — gradeWithBlueprint result(per_pos + per_sub_q + aggregate)
- `sprint-b-b1-grading-flags-paper-s2-blueprint-{stu-1,2,3}.json` — flag store(15 keys schema)
- `sprint-b-b1-grade-transcription-paper-s2-blueprint-s2-stu-1.json`(+ output + flags)的 **第 1 版**(paper-38 mismatch evidence;保留作 v0.3 G8 spec evidence)
- `sprint-b-b1-grade-ground-truth-review.filled.md` — transcription 人工核(94.44%)
- `sprint-b-b1-grade-verdict-review.md` — verdict auto-derive(81.94%/97.22%)
- `sprint-b-b1-runs.jsonl` — append 4 筆 Phase J run records

---

## 3. Pass 4 schema 細節(給 web Claude 知道 data shape)

### 3.1 Transcription output schema(AI 端)

```jsonc
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_4_grading_transcription",
  "phase_1_alignment": {
    "blueprint_pos_count": <int>,                // 應 == pass1Structure leaf 數
    "transcribed_pos_count": <int>,              // 應 == blueprint_pos_count
    "self_check_notes": "<string>"               // AI 自報對齊狀況(此次發現 Finding G8 信號源)
  },
  "transcription": [
    {
      "pos_id": "<string, blueprint match>",
      "sub_q_id": "<string>",
      "big_q_id": "<string>",
      "page_number": <int>,
      "student_raw": "<string|null>",             // null = 找不到 / illegible / unknown_type
      "transcription_notes": "<string|null>"      // optional, AI 自報觀察(Finding 保守度信號)
    }
    // ... 每個 blueprint pos 1 條
  ],
  "extraction_notes": {
    "summary": "<string>",
    "flagged_items": [
      {
        "scope": "pos|sub_question|big_question|structure",
        "pos_id": "<string|null>",
        "sub_q_id": "<string|null>",
        "reason": "illegible|blank|image_marking_out_of_scope|unknown_type|other",
        "detail": "<string>"
      }
    ]
  }
}
```

### 3.2 Grading result schema(code 端,落地 logs/)

```jsonc
{
  "schema_version": "sprint-b-v1",
  "result_type": "pass_4_grading_result",
  "blueprint_id": "<string>",
  "student_id": "<string>",
  "grader_version": "grader-v0.1",
  "graded_at": "<ISO 8601>",
  "input_refs": { pass1_source, pass2_source, transcription_source },
  "grading_pos": [
    {
      "pos_id", "sub_q_id", "big_q_id", "page_number",
      "expected_mode": "exact|acceptable|checkbox|null",
      "expected_repr": "<audit 字串>",
      "student_raw": "<string|null>",
      "student_raw_normalized": "<string|null, normalize 後>",
      "verdict": "correct|incorrect|blank|needs_human",
      "points_awarded": <number|null>,            // Finding B: checkbox incorrect 現在落 null
      "comparator_path": "exact|acceptable|checkbox|needs_human|expected_missing|image_marking|unknown_type|blank",
      "comparator_notes": "<string|null>"
    }
  ],
  "grading_sub_q": [ // per_unit_type aggregate detail ],
  "aggregate": {
    "per_big_q": [...],
    "total_points_awarded": <number>,
    "total_needs_human_count": <int>,
    "max_possible_points": 100
  },
  "grading_notes": { summary, flagged_items[] }
}
```

### 3.3 Flag store schema(獨立,不擴 flag-store.js 11 keys)

15 keys 含 `grading_flag_id` / `blueprint_id` / `student_id` / `scope` / `big_q_id` / `sub_q_id` / `pos_id` / `page_number` / `source`(`pass4_grading_transcription` vs `pass4_grading_comparator`)/ `reason`(來自 2 set)/ `detail` / `upstream_pass2_reason` / `status='pending'` / `resolution=null` / `created_at`。

---

## 4. Phase J 跑出的 finding(完整)

### 4.1 4 個第一級指標 final(post-ground-truth)

| 指標 | 數值 | 說明 |
|---|---|---|
| 1. 轉錄準確度 | 68/72 = 94.44% | AI student_raw === 學生實寫;4 個讀錯 |
| 2-a. 批改準確度 baseline | 59/72 = 81.94% | code verdict 跟 ground truth verdict 一致;13 mismatch |
| 2-b. 批改準確度 post-Finding-A-fix | 70/72 = 97.22% | 修 ○/× normalize 後;剩 2 個 Finding E false positive |
| 3. needs_human 率 | 0/72 = 0% | spec §0.3 期偏高,AI 不夠保守 |
| 4. Cost | NT$1.99/張 | 預估 NT$3-6 在底 |

### 4.2 4 個 AI 轉錄錯

| Stu | pos | AI 讀 | 學生實寫 | Pattern |
|---|---|---|---|---|
| stu-2 | Q1-3-a | `15` | `13` | 數字 5/3 形近,AI 多 1 筆畫 |
| stu-3 | Q1-1-b | `二` | `三` | 中文 二/三 一橫差 |
| stu-3 | Q4-1-c | `2` | `3` | 數字 2/3 對調(跟 Q4-1-d 對換) |
| stu-3 | Q4-1-d | `3` | `2` | 數字 2/3 對調(跟 Q4-1-c 對換) |

**模式**:Sonnet 4.6 vision 對相近字形(5/3、二/三、2/3)有 systematic confusion;Q4 sorting 1234 連填 context 易對調(vision attention 局部 bounding 不準)。

### 4.3 13 個 grading mismatch(baseline)

**11 個 Finding A false negative**(○/× checkbox normalize gap):
- stu-1: Q3-3 / Q3-4 / Q3-5 / Q3-6
- stu-2: Q3-2 / Q3-3 / Q3-4 / Q3-6
- stu-3: Q3-1 / Q3-6 / Q3-8

**2 個 Finding E false positive**(transcription 對調漏進 verdict):
- stu-3 Q4-1-c: AI `2` + expected `2` → code 判 correct;real `3` ≠ `2` → 真 incorrect
- stu-3 Q4-1-d: AI `3` + expected `3` → code 判 correct;real `2` ≠ `3` → 真 incorrect

### 4.4 Finding 完整清單

| Finding | 優先 | 說明 | 修法 |
|---|---|---|---|
| **A** | HIGH | `compareCheckbox` mapping 漏 ○/× | 格式層 normalize: 加 `○ / 〇 → checked`、`全形× / ╳ → unchecked` |
| **B** | LOW | checkbox incorrect `pts=null` 違 G4 | `gradePos` checkbox 路徑即時設 pts(對齊 exact / acceptable) |
| C/D | 取消 | stu-3 寫 14 證 expected=14 + paper 不印固定值 | — |
| **E** | HIGH(NEW) | False positive verdict(transcription 對調漏進)| 見 §6 fork 3 |
| **G8 候選** | MEDIUM | AI self_check_notes 主動 surface「圖片 ≠ pos_list」但 G1-G6a 全過 | 見 §6 fork 4 |
| **AI 保守度** | MEDIUM | 4 個轉錄錯 AI 都沒 flag illegible;needs_human 率 0% | 見 §6 fork 5 |
| **Pass 2 v0.5→v0.7 remap helper** | MEDIUM | Sprint C 樣本擴充避免再手動建 hybrid | 見 §6 fork 6 |

### 4.5 真實 baseline score vs code 自報(spec §3.5「防自欺」紀律)

| Student | Code 自報 | 真實 | post-Finding-A-fix | 真實 post-fix |
|---|---|---|---|---|
| stu-1 | 43 | 43 | 63 | 63 |
| stu-2 | 23 | 23 | 43 | 43 |
| stu-3 | 33 | **23**(Q4-1-c/d 灌水 +10 false positive) | 48 | **38** |
| **平均** | 33.0 | **29.7** | 51.3 | **48.0** |

**Code 自欺 3.3 pts/學生** — 若不靠 user ground truth review,系統灌水永遠不被 audit。對齊 SPRINT_B_B1_PROMPT_DRAFT.md §3.5 「兩層分開報」紀律 — **人工複核 sample 是必要不是 nice-to-have**。

---

## 5. v0.3 候選改動範圍 + 7 forks

下面是 6 backlog → spec/code edit map + 需要 web Claude 拍板的 fork。

### 5.1 Finding A:`compareCheckbox` normalize 加 ○/×(HIGH)

**Spec edit**(`SPRINT_B_B1_GRADE_DRAFT.md`):
- §5.1 Normalize table 加一條:`checkbox 學生表達 → 標準 state` mapping(○ → checked,全形 × → unchecked)
- §0.3 非對稱保守舉例擴(`○/×` 是台灣國小慣例,不在 mapping = systematic false negative)

**Code edit**(`server/lib/pass4-grader.js:82-99`):
```js
function compareCheckbox(expected, studentRaw) {
  const normStu = String(studentRaw || '').trim().toLowerCase()
  let studentState
  if (['checked', '✓', 'v', 'yes', 'y', '已勾', '○', '〇'].includes(normStu)) {
    studentState = 'checked'
  } else if (['unchecked', '✗', 'x', 'no', 'n', '未勾', '×', '╳'].includes(normStu)) {
    studentState = 'unchecked'
  } else {
    // v0.3: 改 needs_human 不是 incorrect(對齊 §0.3 非對稱保守)
    return { matched: 'needs_human', notes: `checkbox: ambiguous state from raw='${studentRaw}'` }
  }
  // ... rest same
}
```

**Fork 1**(web Claude 拍):
- (1a) 只加 ○/× 跟全形 × — 最小改動
- (1b) 加上更多 alias(`正/反`、`對/錯`)— 擴大涵蓋但增 surface area
- (1c) 同 (1a) + 修 ambiguous fallthrough 從 `incorrect` 改 `needs_human`(對齊 §0.3)— **建議,因為 fallthrough 走 incorrect 本身就是 false negative 風險源頭**

### 5.2 Finding B:checkbox `points_awarded` 不一致(LOW)

**Code edit**(`pass4-grader.js`):`gradePos` checkbox 路徑後緒 Step 2 aggregate 統一處理(可能 Step 2 邏輯漏 checkbox path)。

**Spec edit**:無(spec §4.1 G4 已說「incorrect → 0」,只是 code 沒守住);若 §3.2 schema 要明文 checkbox 不能落 null,可加一句。

**Fork**(無 fork — 純 bug 修)。

### 5.3 Finding E:False positive verdict 防護(HIGH,NEW)

**核心問題**:transcription 錯但對調剛好 match expected → code 算 correct → false positive 無人 audit。

3 個修法(可組合):

(3a) **Pass 4 prompt 整體紀律強化**:對 ambiguous 字形(2/3、二/三、5/3、6/9 等) → `student_raw=null` + `extraction_notes.flagged_items` 加 reason `illegible`,**不直接 transcribe**。Spec §0.3 早有此精神,但 Pass 4 prompt 沒明寫紀律 → 加 prompt 段。

(3b) **Q4 sorting 專屬提示**:對 `per_unit_type='小題'` 且 `type='fill_blank'` 且 sub_q 有 ≥3 個 pos 且每個 pos 是單一數字(1-9)— 視為 sorting,prompt 加「sorting 連填易對調,任一不 100% 確定請整 sub_q 全 needs_human」。

(3c) **G9 code-side validator**:`transcription_notes` 含 hedge keyword(`字跡`/`像`/`看起來`/`接近`/`unclear`)→ 強制 `verdict=needs_human`(grader 端,不 retry)。

**Fork 2**(web Claude 拍):
- 選 (3a)(3b)(3c) 哪個 / 哪幾個組合
- 各組合的 trade-off(過嚴 → 人工 burden 高 / 過鬆 → false positive 還在)

### 5.4 Finding G8 候選:`self_check_notes` mismatch 偵測(MEDIUM)

**Pre-flight mismatch story**:user 上傳 paper-38 student 卷給 s2 blueprint;AI 在 `phase_1_alignment.self_check_notes` 寫:

> 注意:圖片內容為第 38 回...,與 pos_list 描述的題目不符。圖片實際內容為:Q1(日曆卡片 2025/3/13...)...以下轉錄依圖片實際版面為準。

但 G1-G6a 全過(AI 強行 fit 24 pos 到實際圖片 → pos_id 對齊 OK 但語意全錯)。User 失 TWD 3.06。

**Code edit**(`server/lib/pass4-grading-validate.js`):`validatePass4Transcription` 加 G8:
```js
const MISMATCH_KEYWORDS = ['不符', '不一致', 'mismatch', '不是', '與 pos_list 描述', '版本', '不同版本', '不同回次']
const selfCheck = (aiResult.phase_1_alignment?.self_check_notes || '')
if (MISMATCH_KEYWORDS.some(kw => selfCheck.includes(kw))) {
  return { kind: 'student_paper_mismatch_suspected', message: `self_check_notes contains mismatch keyword; suspected paper ≠ blueprint. self_check: ${selfCheck.slice(0,200)}` }
}
```

driver 收到 kind `student_paper_mismatch_suspected` → 不 retry,exit 1(對齊 spec §7.4 「AI 圖讀不清整張 BLUR 不 retry」精神)。

PASS4_VALIDATOR_KIND_SET 擴一個 kind;PASS4_TRANSCRIPTION_FLAG_REASON_SET 加 `student_paper_mismatch_suspected`(scope=structure)。

**Fork 3**(web Claude 拍):
- (3a) keyword 集 — 哪些 / 漏哪些 / 對 false positive 風險(學生卷可能正常包含某些字)
- (3b) 是否該 retry 1 次(可能 attempt 2 AI 不寫 mismatch 字)vs 直接 exit 1
- (3c) 偵測到 → exit 1 強制 user 確認 vs 落 flag + 繼續(degraded)

### 5.5 AI 保守度 prompt review(MEDIUM)

**現象**:4 個轉錄錯 AI 全沒 flag illegible;needs_human 率 0% 但 spec §0.3 期偏高。stu-1 paper-38 mismatch 那次 AI 寫 `transcription_notes`「字跡看起來像 70 但結合月曆判讀為 20,保留原樣轉錄所見字形為 20」— **AI 用「結合 ... 判讀為」做主觀 disambiguation,違 spec §0.3 純感知不判斷紀律**。

**Spec edit**(`SPRINT_B_B1_GRADE_DRAFT.md`):
- §2.2 給 AI 段加紀律「對 ambiguous 字形(數字 2/3、5/3、6/9 等;中文 二/三、五/六、八/六 等)優先 `student_raw=null` + flag `illegible`,**不**用 context（月曆、邏輯推理）disambiguate」
- §0.3 加 explicit example「stu-1 Q2-3-c 寫「70 / 20」AI 該 flag illegible 不該推理判 20」

**Code edit**: Pass 4 prompt text in `pass4-grading-prompt.js` 落地此紀律。

**Fork 4**(web Claude 拍):
- (4a) 紀律寫多嚴 — 過嚴 → 人工 burden 高;過鬆 → 仍 false positive
- (4b) 是否引入「confidence score」(AI 自報 high/medium/low) → medium/low 自動 needs_human
- (4c) 對 sorting / Q4 連填特別加碼(對齊 Finding E 修法 (3b))

### 5.6 Pass 2 v0.5 → v0.7 自動 remap helper(MEDIUM)

**現象**:Phase J pre-flight 發現 s2「雙閘門」其實是兩條不同 Pass 1 結構各自過一閘(Pass 1 v0.7 過 C1c + Pass 2 v0.5 人工核可,但 Q1 拆 3 vs 2 sub_q,pos_id 對不上)。user 拍板 A2 hybrid remap(`Q1-2-a/b → Q1-3-a/b`)。

**Sprint C 樣本擴充先決條件**:s3 / paper-38 也會遇同問題(Pass 1 v0.7 跟 Pass 2 v0.5 結構可能差),需 helper。

**Code edit**(新檔 `server/lib/pass2-remap-helper.js` 或加進 grader.js):
```js
export function buildHybridPass2(pass1V07, pass2V05) {
  // 1) 對齊 pos_id 集合: 找 v0.5 vs v0.7 的 pos_id 差集 + 對齊 sub_q label 語意
  // 2) 若差集為「同 sub_q label 不同 sub_q_id」(如 v0.5 Q1-2 = v0.7 Q1-3 都叫「明天」), 自動 remap pos_id
  // 3) 若差集為「結構真不同」(v0.7 多了 sub_q v0.5 沒有), 不 remap, return error
  // 4) 寫 hybrid Pass 2 JSON, 加 audit note
}
```

**Fork 5**(web Claude 拍):
- (5a) 完全自動(看 sub_q label 字相似度 → remap)— 危險,可能語意 misalign
- (5b) Semi-auto:列出建議 remap → prompt user 確認(CLI yes/no)
- (5c) Manual only:提供 build script + 文檔(不 auto detect,user 自己改)
- (5d) **建議用 (5b)**,因為 label 字串相似度不可靠但 user 看一眼就知道。Code Claude 提候選,user 拍 prompt yes/no。

### 5.7 metric definition wording 修正(MEDIUM)

**現象**:Code Claude 第一次寫 GRADE_RESULTS.md §1 把「批改準確度 baseline」算成 27/72=37.5%,是「code 判 correct 比率」而非 spec §7.2「code 跟 ground truth 一致率」(實際 81.94%)。spec 公式寫「correct_verdict / total_pos」字面歧義 — 「correct_verdict」可指「verdict==correct」或「verdict 跟 ground truth 一致」。

**Spec edit**(`SPRINT_B_B1_GRADE_DRAFT.md` §7.2):
- 改公式 wording:`batchacc = |{pos: code.verdict == groundTruth.verdict}| / total_pos`(不用「correct_verdict」歧義詞)
- 加 inline 例子:「stu-3 Q4-1-c code 判 correct + 真實 incorrect → 算 mismatch 不算 correct」

**Fork 6**(web Claude 拍):
- 公式 wording 寫成 1 行 formula vs 多行解釋哪個清楚

### 5.8 Sprint C 樣本擴充流程(MEDIUM,前置)

**現狀**:s2 是唯一過雙閘門的 paper(且還是 hybrid)。s3 / paper-38 都缺 Pass 2 v0.7-aligned。

**Sprint C 需求**:擴 sample ≥ 5-7 paper(per SPRINT_A_CLOSURE §6.3 路線 C 紀律);驗 normalize gap / AI 保守度 / G8 G9 在更多 paper 上的覆蓋率。

**Pass 2 流程選項**:
- (8a) 對 s3 / paper-38 各別重跑 Pass 2 with Pass 1 v0.7 input(cost ~NT$3-6 per paper;需人工 review expected;~5-10 min/paper)
- (8b) 用 Finding 5 remap helper 把 v0.5 Pass 2 remap 到 v0.7 結構(0 API cost,但可能 mismatch)
- (8c) 等 v0.3 spec 落地後再跑 Pass 4 with new (8a)(8b) Pass 2

**Fork 7**(web Claude 拍):
- Sprint C 順序:先 v0.3 code 改 → 再擴 sample / 先擴 sample → 再 v0.3 ?
- 樣本擴充 cost gate(剩 73.23% / NT$146.47 應夠跑 ~20 個 Phase J)
- 是否 s3 直接接 Phase J 還是等 v0.7 prompt 修(s3 v0.7 raw 結構好但 driver 沒落地)

---

## 6. 其他 priority 待辦(PROJECT_HISTORY §10 backlog 全貌)

- [ ] **B2 掃描工作流** — Sprint B 後續(KICKOFF §1.1),B1 全部通過收尾後啟動
- [ ] **HTTP 5xx 區分重試** — Day 3 s2 Pass 2 觸發 4× 529;改 driver runWithRetry(獨立低優先;可跟 v0.3 一起做)
- [ ] **圖標記題批改能力**(月曆圈) — Sprint C 評估(對齊 v0.5 §8.4 out-of-scope);v0.2 Phase J n=3 s2 沒觸發此題型
- [ ] **經驗值樣本不足** — Sprint C 主軸(對齊 §5.8 fork 7)
- [ ] **留 v0.4+ 不鎖**(對齊 spec §8.3):`per_unit_type='小題'` partial credit / checkbox 細節擴(若新樣本有)/ prompt cache / DB schema `gradings` table / v0.7.1-style caller fallback for Pass 4 / partial credit

---

## 7. 累積教訓(從 v0.2 → v0.3 拉)

### 教訓 1:人工複核 ground truth = 必要不是 nice-to-have(Phase J 最大 takeaway)

Code 自報 baseline 33.0 vs 真實 29.7 = 3.3 pts/學生 灌水。**若無 user 人工核 Finding E false positive 永遠不被發現**。Sprint C 樣本擴充必須包含 ground truth review SOP(每 paper × 學生 都人工核 transcription + verdict,2 mins/paper × stu)。

### 教訓 2:False positive > False negative 危險度(Finding E 抽出)

- False negative(學生對被判錯):學生/家長抱怨 → 自動暴露
- False positive(學生錯被判對):沒人發現 → 系統灌水永遠不被 audit

**spec §0.3 「兩種代價不對稱 → comparator 應單向偏向 needs_human」深層精神**;之前 v0.1 → v0.2 強調「不要把對的判錯(needs_human 而非 incorrect)」,但 Phase J surface 了**「不要把錯的判對」更危險**。

### 教訓 3:AI vision 對相近字形 systematic confusion

5/3、二/三、2/3、6/9 等視覺相近字形 AI 在 4 個 pos 有讀錯;尤其 Q4 sorting 連填 1234 context 易對調(stu-3 c/d 對調 2 跟 3)。**「結合 context 判讀」是 AI 本能行為,違 spec §0.3 純感知紀律**(AI 不應該根據月曆推理判 70 vs 20)。

### 教訓 4:spec wording 含糊 → 跑出來容易自己算錯 metric

`correct_verdict / total_pos` 公式 — 「correct_verdict」字面可指「verdict==correct」或「verdict 跟 truth 一致」。Code Claude 第一次寫 §1 metric 表算成 37.5%(「code 判 correct 比率」)而非 81.94%(「跟 ground truth 一致率」)。**spec 公式應寫成 unambiguous formula 不該靠詞義**。

### 教訓 5:雙閘門紀錄 ≠ 雙閘門對齊(v0.1 caveat 寬度)

v0.1 spec §7.1 caveat 寫 s2 雙閘門已過(`hasFullC1cEndorsement=true` AND `Pass 2 人工核可`),但實際是**兩條不同 Pass 1 結構各自過一閘**。Spec 應該明文 caveat「**同一 blueprint 文件**過雙閘門」才算合格。

### 教訓 6:gitignored 文件不入 commit 但 audit trail 必要(spec evidence)

filled.md / verdict-review.md / hybrid Pass 2 / Phase J transcription/grading_result 共 9 個檔在 logs/(gitignored)。但 spec §8.3 evidence 應**寫在 commit doc 內**(GRADE_RESULTS.md §8),不靠 gitignored 文件保留 audit。Done.

### 教訓 7:cost 預估上限不是下限

Phase J 預估 NT$3-6/張,實際 NT$1.99/張(output 短 / 重 checkbox / 短 transcription)。**預估往高估標靠譜,但 dispatch 仍按上限報 cost gate** — 對 NT$200 預算尾巴幾段不會吃驚。

---

## 8. 不該做的(對齊 v0.3 邊界)

- ❌ **不擴 v0.3 範圍到 partial credit / 月曆圈 / B2 工作流**(留 v0.4+ / Sprint C)
- ❌ **不碰 §11 禁區**(`grading-prompt.js` v1 / Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`)
- ❌ **不改 Pass 1 / Pass 2 prompt 或 validate**(B1-Grade 是新 consumer,不動 producer)
- ❌ **不建 UI / B2 掃描工作流**(對齊 spec §6.2 driver-only baseline,Phase G route 仍不實作)
- ❌ **不擴 baseline_tests / 不動 Sprint A v2 schema**
- ❌ **不 push origin/main**(Railway production;commit on `sprint-b/day5-end` backup branch — 跟 main 同步)
- ❌ **不引入 needs_human 之外的「partial correct」狀態**(spec §1.2 baseline 二元;v0.4+ 再評)
- ❌ **不靠 AI 自動 confidence score 當 verdict 等價**(Finding 保守度 fork 4b 可評估但慎重;AI confidence 自報可靠度未驗)

---

## 9. 給 web Claude 寫 v0.3 spec 的具體建議

### 9.1 spec doc 寫作位置

對齊 v0.1 → v0.2 流程:**改 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 → v0.3**(不開新檔)。v0.3 footer 加 revision note(類似 v0.2 footer)。

### 9.2 v0.3 必含段(對齊 7 forks)

- **§0.3** 非對稱保守加 Finding E 深層精神(false positive > false negative 危險度)
- **§2.2** AI 給段加保守度紀律(對 ambiguous 字形 → null + flag illegible,不用 context disambiguate)
- **§3.2** schema 修 checkbox `points_awarded` null bug(若需明文)
- **§4.1** Validators 加 G8(self_check_notes mismatch 偵測)+ G9(transcription_notes hedge keyword 偵測,選 fork 2 (3c) 才加)
- **§4.2** PASS4_TRANSCRIPTION_FLAG_REASON_SET 加 `student_paper_mismatch_suspected`(對齊 G8)
- **§5.1** Normalize 加 ○/× → checked/unchecked 一條 + (若 fork 1c)ambiguous fallthrough 改 `needs_human`
- **§6.3** 共用 module 加 `pass2-remap-helper.js`(對齊 fork 5 選項)
- **§7.1** caveat 改寫「同一 blueprint 文件過雙閘門」(對齊 教訓 5)
- **§7.2** metric formula 改 unambiguous wording(對齊 fork 6)
- **§7.4** 失敗 case 加「mismatch 偵測 → exit 1 不 retry」(對齊 fork 3)
- **§8** 加 v0.2 → v0.3 web Claude review 拍板紀錄 + lock-point 修

### 9.3 web Claude 該回答的關鍵問題(7 forks 重申)

1. (§5.1) Finding A normalize:(1a) 小 / (1b) 大涵蓋 / **(1c) 修 fallthrough → needs_human**(建議)
2. (§5.3) Finding E 修法選哪個:(3a) prompt 整體紀律 / (3b) Q4 sorting 專屬 / (3c) G9 hedge keyword / 組合
3. (§5.4) Finding G8 keyword 集 + 偵測後 retry 還是 exit 1
4. (§5.5) AI 保守度 prompt 寫多嚴 + 是否加 confidence score 機制
5. (§5.6) Pass 2 remap helper auto / semi-auto / manual(建議 semi-auto)
6. (§5.7) metric formula wording 怎麼寫不歧義
7. (§5.8) Sprint C 樣本擴充順序:先 v0.3 code → 再擴 sample / 先擴 sample → 再 v0.3?

### 9.4 spec 寫作建議(對齊先前 v0.1 / v0.2 pattern)

- 保持 v0.2 § 編號穩定(§0-§9 不動,§8.5 加 v0.2 → v0.3 拍板紀錄;§9 Phase plan 不需大改 — v0.3 主要是 prompt / normalize / validator 改)
- 沒 design 變動的段不重寫(只 patch 必要 §)
- v0.3 在 footer 紀錄 web Claude 拍 N 條(對齊 v0.2 footer pattern)

---

## 10. 引用 / 進一步資料

- `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 — 當前 spec
- `docs/SPRINT_B_B1_GRADE_RESULTS.md` — Phase J n=3 結果 + ground truth(§8 重要)
- `docs/PROJECT_HISTORY.md` §10 優先 8(B1-Grade overview)+ §14 2026-06-04 entries(timeline)
- `docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.7.1 §8.18 — Pass 1/2 平行 v0.7.1 經驗(driver retry 機制)
- `docs/SPRINT_B_DAY3_RESULTS.md` §10 — paper-s2 baseline blueprint 結構
- `server/lib/pass4-grader.js` — 共用 module 核心 code(`gradeWithBlueprint` / `normalizeRaw` / `compareCheckbox`)
- `server/lib/pass4-grading-prompt.js` — Pass 4 prompt text(v0.3 主要改動對象)
- `server/lib/pass4-grading-validate.js` — Validators(G1-G6a;v0.3 加 G8 / G9)

---

*End of SPRINT_B_B1_GRADE_V0_3_HANDOFF.md*
*Generated 2026-06-04 Sprint B1-Grade Day 0 晚 — Phase J n=3 + ground truth review 收尾後;對齊 v0.7.1 SPRINT_B_DAY6_STATUS_REPORT.md handoff pattern;給 web Claude 寫 v0.3 spec draft 用*
