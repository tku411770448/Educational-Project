# SPRINT_B_DAY6_STATUS_REPORT — 給 web Claude 寫 v0.7.1 spec draft 的 handoff

> **建立日期**:2026-06-04(Sprint B Day 6,v0.7 Phase 7 收尾後)
> **目的**:把當前 Sprint B B1 系統的完整狀態打包給 web Claude,讓它寫 v0.7.1 spec draft(主題:driver C1 fail handling)以及評估其他 priority 待辦。
> **誰寫的**:Claude Code(在使用者本機 session)。
> **誰讀的**:web Claude(拿這份當 context,寫 v0.7.1 spec)。
> **隨手撈的話**:這份報告假設讀者沒看過 PROJECT_HISTORY / SPRINT_B_B1_PROMPT_DRAFT / SPRINT_B_DAY3_RESULTS;若想深查就回 repo 看那些檔(本檔末段列引用)。

---

## 0. TL;DR

Sprint B B1(藍圖建立的 Pass 1 + Pass 2 抽取)已跑通,當前版本 **v0.7 + 13 commits 本機**(GitHub `sprint-b/day5-end` branch backup,**origin/main 未動**)。系統能對「2 頁拼接空白卷 + 1 頁答案卷」抽結構 + 抽配分 + 抽 expected。**經 3 paper(第 38 回 / s2 / s3)6 輪驗證 + 4 個版本迭代,得到一個強信號**:「ground truth 信號 > prompt 指令」(對應 v0.6 → v0.6.1 → v0.7 的曲折歷程)。

**現在卡住的單一問題(v0.7.1 主題)**:
- v0.7 Phase 7 跑 s3 重跑,**raw 結構意外對齊 round 2 人工修正真實**(Q1-5 phantom 消失,Q1-2 過拆消失,Q1=13 / Q2=17 / Q3=11)
- 但 driver `runWithRetry` 的 retry-1 機制因 **C1 self_check_inconsistent**(AI 自報 `phase_1_structure.detected` vs `structure.totals` 不一致)兩次都 fail
- driver 在 `success=false` 時跳過 `canonicalize` + `applyC1cFlags`,**好結構沒落地**

**v0.7.1 範圍**:讓 driver `runWithRetry` 不要因為 C1 self_check fail 而丟掉「結構其實對」的輸出。**不改 prompt**(嚴守 v0.6.1 教訓)、**不改 validator C1**(內部一致檢查仍有價值)。

---

## 1. Sprint B B1 全貌(Day 1-6 timeline)

| Day | 主題 | 重要產出 |
|---|---|---|
| Day 1 | KICKOFF + spec draft 5 輪迭代 | `SPRINT_B_B1_PROMPT_DRAFT.md` v0.1 → v0.5(web Claude review 過)|
| Day 2 | Code 落地(Phase 1-7) | `pass1-prompt.js` / `pass2-prompt.js` / `pass1-validate.js` / `pass2-validate.js` / `flag-store.js` / `run-logger.js` / `server/index.js` routes / driver `run_sprint_b_b1_day3.mjs` / smoke test 75/0;migration 009 由 user 在 Supabase Studio 手動套 |
| Day 3 | 第 38 回真跑 + 3 paper 擴充(s2 + s3)| 3 paper Pass 1 + Pass 2 全跑通;Day 3 Part 1 第 38 回 expected 100%(29/29);Day 3 Part 2 s2 100%(24/24) + s3 84.8%(28/33,Q1 拆題誤導);總 cost TWD 21.75 / 14+ min 人工 |
| Day 4 v0.6 | C1b + C7b validator + Pass 1 prompt「拆題保守」改動 | code 全落地(commit `6f89c60` + `fb897bb`);Phase G regression s3 Pass 1 重跑 → C1b 觸發 canonicalize 成功,但 prompt 「拆題保守」**矯枉過正**(Q1-2 從過拆 7 變過保守 1)→ 比 round 2 人工修正更差 |
| Day 4 v0.6.1 | revert Pass 1 prompt 改動 | commit `40b84de`;保留 C1b/C7b validator(audit 機制跟 prompt 無關);**新洞見**:卷面印的「每格 X 分 / 共 XX 分」是 ground truth 信號,留 v0.7 主題 |
| Day 5/6 v0.7 | C1c scoring extraction + validator | commit `51b4a27` + `0618aeb`;Phase 1-6 全 offline 落地,smoke 108/0 PASS;Phase 7 regression(3 paper Pass 1 重跑)cost TWD 13.41 |
| Day 5/6 後 | Phase 7 結果分析 + 文檔收尾 + GitHub sync | commit `1bc274b`;13 commits push 到 `sprint-b/day5-end` branch(origin/main 未動)|

**累計**:
- API cost:TWD 38.16(NT$200 gate 19%)
- 人工複核時間:Day 3 14+ min + Phase G 3 + Phase 7 (未碼錶) ≈ 18-20 min
- 樣本:3 paper(全 100 分卷)
- 本機 commits:13(全 sprint-b)
- 推到 GitHub branch:`sprint-b/day5-end`(13 commits 完整 backup)

---

## 2. 當前已落地 code 架構(v0.7)

### 2.1 檔案清單(server-side core)

```
server/
├── index.js                          # 主 server,含 2 個 sprint-b route
└── lib/
    ├── pass1-prompt.js               # PASS1_PROMPT_TEXT (v0.7 含 scoring extraction)
    ├── pass1-validate.js             # validatePass1Output (C1-C6/C5b/C5c) + validateC1b/canonicalizePass1Totals + validateC1c/applyC1cFlags
    ├── pass2-prompt.js               # PASS2_PROMPT_TEXT (v0.5,Pass 2 沒改動)
    ├── pass2-validate.js             # validatePass2Output (C1-C8) + validateC7b/canonicalizePass2Coverage
    ├── flag-store.js                 # transformPass1Flags / transformPass2Flags → §4.5 row schema
    ├── run-logger.js                 # buildRunRecord + logRunRecord (§4.4 JSONL)
    └── grading-prompt.js / grading-prompt-v2.js  # Sprint A 既有 (不動)
```

```
scripts/diagnostics/                  # gitignored (一次性,看完即丟,不進 repo)
├── check_sprint_b_b1_schema.mjs      # Day 2 Migration 009 apply 前診斷
├── smoke_sprint_b_b1.mjs             # 108 cases offline test
└── run_sprint_b_b1_day3.mjs          # Day 3+ Pass 1 / Pass 2 driver(本機真跑)
```

### 2.2 Route(POST endpoints)

- `POST /api/sprint-b/blueprints/pass1` — multipart `page1` + `page2` + body `{assessment_id, blueprint_id, expected_pages, notes?}`
- `POST /api/sprint-b/blueprints/pass2` — multipart `answer_key` + body `{blueprint_id}`

Driver 跟 route 是平行實作(driver 是 CLI tool for 本機真跑,route 是 server endpoint;邏輯一致)。Day 3 起全部用 `--no-db` flag 跑(driver 跳過 DB 寫入,只寫本機 JSON;route 也有 `--no-db` 對等支援)。

### 2.3 validator 全集(v0.7 最新)

**Pass 1 (`validatePass1Output`,return null | { kind, message })**:

| # | 名稱 | 行為 | retry? |
|---|---|---|---|
| C1 | self_check_consistent | `phase_1_structure.detected` 三 count = `structure.totals` 三 count(內部一致)| BLOCK + retry 1 |
| C2 | pos_id_regex | `^Q\d+-\d+-[a-z]$` | BLOCK + retry 1 |
| C3 | page_number_valid | `big_question.page_number ∈ {1, 2}` | BLOCK + retry 1 |
| C4 | kind_valid | `pos.kind ∈ {number, checkbox}` | BLOCK + retry 1 |
| C5 | type_valid | `sub_question.type ∈ PASS1_TYPE_SET (5 種)` | BLOCK + retry 1 |
| C5b | unknown_type_has_flag | `type=unknown` 必在 `flagged_items[]` 出現對應紀錄 | BLOCK + retry 1 |
| C5c | flagged_reason_valid | `flagged_items[].reason ∈ PASS1_FLAG_REASON_SET (9 種)` + `scope ∈ 4 種` | BLOCK + retry 1 |
| C6 | no_expected_field | `pos` 上不可有 `expected` 欄(Pass 1 不可越權)| BLOCK + retry 1 |

**Pass 1 system flag generators**(獨立於 `validatePass1Output`,在 route/driver 的 success branch 後呼叫):

| # | 名稱 | 行為 | 觸發時 |
|---|---|---|---|
| C1b | `validateC1b` / `canonicalizePass1Totals` | `totals` vs 實際 emit leaf 數對齊;不一致時 **canonicalize**(mutate `detected` + `totals` = leaf 真實數)+ push system flag `reason="totals_canonicalized"` | FLAG 不 BLOCK |
| C1c | `validateC1c` / `applyC1cFlags` | 用 `big_question.scoring` 反推 pos / sub_q 數比對 leaf;3 case + 3 防呆;觸發時 push system flags | FLAG 不 BLOCK 不 canonicalize |

**Pass 2 (`validatePass2Output(aiResult, pass1Structure)`)**:

| # | 名稱 | 行為 | retry? |
|---|---|---|---|
| C1 | pos_id_set_matches | pos_id 集合 ≡ Pass 1 集合(漏題用 expected=null 形式輸出,不省略)| BLOCK + retry 1 |
| C2 | pos_id_order_matches | pos_id 順序 ≡ Pass 1 順序 | BLOCK + retry 1 |
| C3 | expected_mode_valid | `expected.mode ∈ {exact, acceptable, checkbox}` 或 `expected === null` | BLOCK + retry 1 |
| C4 | expected_payload_consistent | mode=exact 必有 value;mode=acceptable 必有 values[]≥2;mode=checkbox 必有 expected | BLOCK + retry 1 |
| C5 | unchanged_pass1_fields | pos_id / kind / notes / type / label / page_number 跟 Pass 1 完全一致 | BLOCK + retry 1 |
| C6 | null_pos_has_flag | `expected=null` 必在 `flagged_positions[]` 出現 + reason 在 6 種集合內 | BLOCK + retry 1 |
| C7 | alignment_count_consistent | `covered + missing = pass1_totals.answer_positions` AND `pass1_totals = 實際 Pass 1 leaf 數` | BLOCK + retry 1 |
| C8 | no_hallucination_guard | 留人工複核(server 無法自動驗) | 人工 |

**Pass 2 system flag generators**:

| # | 名稱 | 行為 |
|---|---|---|
| C7b | `validateC7b` / `canonicalizePass2Coverage` | AI 自報 `covered_pos_count` vs 實際 non-null 數對齊;不一致時 canonicalize + push system flag `reason="coverage_canonicalized"` |

### 2.4 Flag reason 集合(v0.7 最新)

**`PASS1_FLAG_REASON_SET`(9 種)**:
- AI-facing(prompt 內 AI 可主動使用):`unknown_type` / `ambiguous_pos_count` / `other`
- System-generated only(validator / canonicalize / C1c 產出):
  - `totals_canonicalized`(v0.6 C1b)
  - `scoring_not_divisible`(v0.7 C1c 整除防呆)
  - `pos_count_mismatch_with_scoring`(v0.7 C1c Case 1)
  - `sub_q_count_mismatch_with_scoring`(v0.7 C1c Case 2)
  - `single_pos_expected_but_multiple`(v0.7 C1c Case 3)
  - `scoring_total_mismatch`(v0.7 C1c 防呆 2)

**`PASS2_FLAG_REASON_SET`(6 種)**:
- AI-facing:`missing_from_answer_key` / `blank` / `illegible` / `ambiguous` / `other`
- System:`coverage_canonicalized`(v0.6 C7b)

**`PASS1_FLAG_SCOPE_SET`**:`structure` / `big_question` / `sub_question` / `pos`
**`PASS1_TYPE_SET`**:`fill_with_printed_hint` / `fill_blank` / `fill_then_check` / `circle_choice` / `unknown`

### 2.5 Driver `runWithRetry` 機制(關鍵,v0.7.1 主修改對象)

```js
async function runWithRetry({ callApi, validate, passName, promptVersion, blueprintId, model }) {
  const attempts = []
  for (let attemptIdx = 1; attemptIdx <= 2; attemptIdx++) {
    // ... call API + try/catch
    if (apiError) {
      // log + return { success: false, error }  // api_error 不 retry
    }
    const validation = validate(parsed)  // 跑 validatePass1Output (C1-C6/C5b/C5c)
    if (validation === null) {
      // success → log + return { success: true, parsed, usage, attempts }
    }
    // validator fail
    const isAiError = validation.kind === 'ai_error'  // BLUR / NOT_BLANK_PAPER 等
    const finalThisAttempt = isAiError || attemptIdx === 2
    if (finalThisAttempt) {
      return { success: false, parsed, usage, validation, attempts }  // ← 重點:parsed 還在
    }
    // 否則 attempt 2
  }
}
```

**Pass 1 caller(server route + driver)在 success branch 內**(`if (result.success)`):
1. `canonicalizePass1Totals(result.parsed)` → push C1b flag
2. `applyC1cFlags(result.parsed)` → push C1c flags
3. (DB write 或 JSON write)+ flag store

**問題**:`runWithRetry` return `{ success: false, parsed, ... }` 時(validator 都 fail),`result.parsed` 還在(AI 的最後一次輸出),但 caller 跳過所有 success branch 動作。

→ s3 v0.7 Phase 7 觸發 this case:C1 self_check_inconsistent retry x2 都 fail,parsed 結構其實對齊 round 2 真實,但 canonicalize/C1c 沒跑,結構沒落地到 JSON file 的「success」表現,人工複核 + Pass 2 都無法繼續。

---

## 3. Pass 1 / Pass 2 schema 細節(給 web Claude 知道 data shape)

### 3.1 Pass 1 output schema(v0.7)

```jsonc
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_1_pos_extraction",
  "phase_1_structure": {
    "detected": { "big_questions": 3, "sub_questions": 15, "answer_positions": 62 },  // AI 自報 phase 1 數的數字
    "self_check_notes": "..."
  },
  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "...",
        "page_number": 1,
        "scoring": {                              // v0.7 新增
          "total_points": 39,
          "per_unit_points": 3,
          "per_unit_type": "格",                 // "格" | "小題" | null
          "scoring_raw_text": "(每格 3 分,共 39 分)"
        },
        "sub_questions": [
          {
            "sub_q_id": "Q1-1",
            "label": "...",
            "type": "fill_blank",                // PASS1_TYPE_SET 5 種
            "answer_positions": [
              { "pos_id": "Q1-1-a", "kind": "number", "notes": "..." }
            ]
          }
        ]
      }
    ],
    "totals": { "big_questions": 3, "sub_questions": 15, "answer_positions": 42 }  // AI 自報 totals,可能跟 detected 不一致(觸發 C1)+ 可能跟 leaf 不一致(觸發 C1b)
  },
  "extraction_notes": {
    "summary": "...",
    "flagged_items": [
      { "scope": "...", "sub_q_id": "...", "pos_id": "...", "reason": "...", "detail": "..." }
    ]
  }
}
```

### 3.2 Pass 2 output schema(v0.5,沒改)

```jsonc
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_2_expected_extraction",
  "phase_1_structure_alignment": {
    "pass1_totals": { ... },
    "covered_pos_count": 30,                     // AI 自報(C7b 比對)
    "missing_pos_count": 11,                     // AI 自報
    "matches_pass1_set": true,
    "alignment_explanation": "..."
  },
  "structure": {
    "big_questions": [
      // 同 Pass 1 結構,每個 pos 多加 expected 欄
      // { pos_id, kind, notes, expected: {mode, value} | null }
    ],
    "totals": { ... }
  },
  "extraction_notes": {
    "summary": "...",
    "flagged_positions": [
      { "pos_id": "...", "reason": "...", "detail": "..." }
    ]
  }
}
```

### 3.3 Run record JSONL(§4.4,落到 `logs/sprint-b-b1-runs.jsonl`)

```jsonc
{
  "pass_name": "pass_1_pos_extraction" | "pass_2_expected_extraction",
  "prompt_version": "pass1-v0.7" | "pass2-v0.5",
  "blueprint_id": "paper-38-blueprint",
  "attempt_idx": 1,
  "started_at": "2026-06-04T...",
  "finished_at": "2026-06-04T...",
  "duration_ms": 12345,
  "model": "claude-sonnet-4-6",
  "input_tokens": 5584,
  "output_tokens": 4562,
  "cache_read_tokens": 0,
  "cache_creation_tokens": 0,
  "cost_usd": 0.0852,
  "cost_twd": 2.68,
  "result_status": "success" | "retry_success" | "validator_fail" | "api_error",
  "validator_failure": "self_check_inconsistent" | "self_check_inconsistent" | ... | null
}
```

### 3.4 Flag row schema(§4.5,落到 `logs/sprint-b-b1-flags-<blueprint_id>.json`)

```jsonc
{
  "flag_id": "<UUID>",
  "blueprint_id": "...",
  "page_number": 1 | 2 | null,
  "pos_id": "..." | null,
  "sub_q_id": "..." | null,
  "source": "pass1" | "pass2",
  "reason": "<reason from PASS1_FLAG_REASON_SET or PASS2_FLAG_REASON_SET>",
  "detail": "...",
  "status": "pending",          // 預設;人工複核改 resolved/ignored
  "resolution": null,
  "created_at": "<ISO>"
}
```

---

## 4. 3 paper 樣本資料(累積 Day 3 + G + 7)

### 4.1 第 38 回(`paper-38-blueprint`)

- 紙本實際:4 大題 / 10 sub_q / 33 pos(含 ②(1) 月曆圈 4 個 → 排除自動批改)
- Day 3 round 2 修正後:4 / 10 / 29(扣月曆圈)
- v0.7 Phase 7 raw:4 / 14 / 30(sub_q +4,因 Q4 拆 5 sub_q vs round 2 1 sub_q)
- scoring 抽取:Q1 18/3/格、Q2 39/3/格、Q3 18/2/格、Q4 25/5/格(加總 = 100 ✓)
- C1c flag:Q1 leaf 7 vs derived 6(差 +1)、Q2 leaf 9 vs derived 13(差 -4,**暴露月曆圈漏抓**)

### 4.2 s2(`paper-s2-blueprint`)

- 紙本實際:4 / 14 / 24
- Day 3 round 2 = v0.7 leaf 對齊(structurally 4 / 15 / 24,差 1 sub_q 因 Q1-2「今天日曆」拆出 0 pos 的 sub_q)
- scoring:Q1 16/4/格、Q2 24/3/格、Q3 40/5/**小題**、Q4 20/5/格(加總 100 ✓)
- C1c flag:0 mismatch(全對齊)
- AI 自報 1 個 flag:Q3「每題 5 分」拿不準「小題 vs 格」→ AI 主動 `reason="other"`

### 4.3 s3(`paper-s3-blueprint`)

- 紙本實際:3 / 12 / 41(round 2 人工修正版,Q1 = 13 pos)
- Day 3 round 1 raw:3 / 13 / 48(Q1 過拆 + Q1-5 phantom)
- v0.6 Phase G raw:3 / 19 / 56(prompt 矯枉過正,更糟)
- **v0.7 Phase 7 raw:3 / 12 / 41(對齊 round 2 真實!Q1-5 phantom 消失)**
- scoring:Q1 39/3/格、Q2 17/1/格、Q3 44/4/格(加總 100 ✓)
- C1c **手動 run**:0 mismatch(scoring derived 全對齊 leaf)
- driver 報 fail:C1 self_check_inconsistent retry x2 都 fail(`detected.answer_positions=62` vs `totals.answer_positions=42` vs leaf 41)
- 結果:結構是史上最對的一次,但 driver fail → 跳過 canonicalize / applyC1cFlags → 沒落地

---

## 5. v0.7 Phase 7 最重要的 finding(複習版)

### Finding 1:scoring extraction 100% 抽對(12/12 big_q)

- 12 個 big_q 的 4 欄都抽對(total_points / per_unit_points / per_unit_type / scoring_raw_text)
- 措辭 normalize 成功(「每格 X 分」「每題 X 分」「(X 分)」都正確分類)
- AI 拿不準 1 個 case(s2 Q3「每題」)主動 flag(對齊 spec §3 防呆 3 預期)
- 3 paper 加總分都 = 100 ✓(對齊 Sprint A 鎖定 #3)

### Finding 2:C1c 機制工作正常

- 第 38 回 2 個 flag 都有意義(Q1 +1 真實拆題誤、Q2 -4 真實月曆圈漏抓)
- s2 完全乾淨 0 mismatch
- s3 手動 run 0 mismatch(因 raw 結構對齊 leaf)

### Finding 3:🚨 v0.7 prompt 意外副作用 — s3 raw 結構對齊 round 2 真實

**對比歷史**:

| s3 round | Q1 | Q2 | Q3 | 總 pos |
|---|---|---|---|---|
| Day 3 round 1 raw(v0.5) | 14(過拆)| 17 | 11 | 42 |
| v0.6 Phase G raw(v0.6) | 20(嚴重過拆)| 17 | 11 | 48 |
| **v0.7 raw(v0.7)** | **13** | **17** | **11** | **41** |
| round 2 真實(ground truth)| 13 | 17 | 11 | 41 |

**可能機制(假設,待後續樣本驗證)**:
- v0.7 加 Phase 2 (e) scoring extraction(extraction-only,沒碰拆題指示)
- AI 心智上「scoring derived pos 數」跟「視覺拆題 pos 數」對齊
- AI 內部 ground truth 信號(卷面印的配分)壓制過拆 / phantom 傾向
- **ground truth 信號比 v0.6 指令 prompt 更有效**(對應整個 Sprint B 最大教訓)

### Finding 4:🚨 driver C1 retry fail block 機制與 C1c 不協調

- s3 v0.7 raw 結構最對,但 self_check_inconsistent retry x2 都 fail
- driver 在 fail 時跳過 canonicalize + applyC1cFlags
- 結果:好結構沒落地,人工複核 + Pass 2 都無法繼續
- **這是 v0.7.1 主修目標**

---

## 6. v0.7.1 候選改動範圍(user 想做的下一步)

### 6.1 問題 statement

當 Pass 1 AI 輸出**結構 leaf 是對的**(且 scoring derived 跟 leaf 對齊)but **AI 自報 detected / totals 內部不一致**(C1 fail)時,driver 不該整個丟掉。

C1 self_check 抓的是「AI 心智 vs AI 自報」內部一致,跟「leaf 結構是否對」是 orthogonal 的。s3 v0.7 case:AI 心智(detected)中算的 pos 是 62、totals 寫 42、實際 emit leaf 41。三者差異:

- detected(AI 心智)= 62:可能包含 scoring derived + 月曆額外 + ... 一些 phantom
- totals(AI 自報)= 42:大概看 leaf 但 off-by-one
- leaf 實際 emit = 41:程式可確定的真實

C1b 已經能修 totals 對齊 leaf(canonicalize)。C1c 能用 scoring 驗 leaf。**問題是這兩個都要 result.success=true 才會跑**,而 C1 retry 不過 result 就 false。

### 6.2 v0.7.1 設計選項(供 web Claude 評估)

**選項 A — 把 canonicalize / C1c 移到 retry 邏輯內**:
- 在 attempt 1 validator fail 後,**先試 canonicalize**(若 C1 fail 是 detected!=totals,canonicalize 把兩者都設為 leaf 真實 → C1 通過 → 不用 retry)
- 風險:把 canonicalize 從「post-success cleanup」升級成「pre-success rescue」,等於把 self_check 變相關掉
- 影響:現有 C1 設計被弱化;某些「真的拆題很爛」的 case 可能被 canonicalize 掩蓋過去

**選項 B — fail 後 fallback「leaf 完整 + scoring 對齊 → success-with-warning」**:
- 不改 retry 邏輯;不改 validator
- 在 caller(route / driver)的 `if (!result.success)` 分支內,加 fallback:
  - 若 `result.parsed` 完整(有 structure.big_questions + extraction_notes)
  - **且** `validateC1c(result.parsed).ok === true`(scoring derived = leaf,本機算術通過)
  - **且** failure kind 是 `self_check_inconsistent`(內部一致型 fail,非結構嚴重壞)
  - → 視為「success-with-warning」:跑 canonicalize(C1b 自動修 detected/totals)+ applyC1cFlags + 寫入,但 result_status 標 `retry_success_with_warning` 或新 `fallback_success`,加 system flag 記「driver fallback triggered: C1 fail x2 但 leaf 完整 + scoring 一致」
- 優點:不弱化 C1 對「真的爛 case」的 BLOCK;只在「self_check fail + 但 scoring confirms 結構對」的特定 case 救
- 缺點:邏輯多一條 path,run record schema 多一個 result_status
- **我覺得這較合理**(對齊 C1b/C7b「FLAG 不 BLOCK」精神 + 守住「validator 保護自報誠實」原則)

**選項 C — 跳過 C1 改用 leaf 對齊 self-report**:
- 改 `validatePass1Output`:C1 不再查 `detected == totals`,改查 `totals == 實際 leaf`(等於把 C1b 的職責拉進 C1 + 移除原 C1)
- 風險:會破壞既有 retry 行為(舊 Day 3 部分 paper 靠 retry 救回 self_check fail)
- 不推

**選項 D — 加 retry round 3(self_check 專用)**:
- 對 self_check_inconsistent 額外多 1 retry(總 3 attempts)
- 對其他 kind 維持 retry 1
- 缺點:s3 v0.7 Phase 7 兩次都同樣 fail,加第 3 次大概也 fail;cost x1.5
- 不推

### 6.3 web Claude 該回答的關鍵問題

1. 選哪個選項(我傾向 B)?或新方案?
2. 觸發 fallback 的 precondition 是否要包含 scoring 對齊 leaf(C1c ok=true)?或更寬鬆「leaf 結構完整即可」?
3. system flag reason 取什麼名字?例如 `driver_fallback_self_check`?
4. result_status 用既有 `retry_success` 還是新增 `fallback_success` / `success_with_warning`?
5. 這個改動要不要也覆蓋 Pass 2 的同類 case(目前 Pass 2 沒看過 self_check_inconsistent,但 logic 對稱)?

### 6.4 spec 寫作建議(對齊先前 v0.6 / v0.7 spec draft 模式)

- 模仿 v0.7 spec draft 的章節結構(§0 背景 / §1 範圍 / §2-§4 具體設計 / §5 驗收 / §6 給實作 session 開工提醒)
- 標 §1「明確不做」(避免 scope creep,例如:不改 prompt、不改 validator C1、不碰 §11 禁區)
- 標 §5 驗收方式 — 我建議:重跑 s3 Pass 1 看是否能透過 fallback 落地;**這次 cost 該很低**(s3 v0.7 已知會 fail,新 driver 行為驗證只看 fallback 是否觸發,~NT$3)
- spec 寫作者沒看過程式碼,**所有 fn 名稱請只當 placeholder,叫實作 session 對照 code 微調**(對齊 v0.6 / v0.7 spec 開頭警語)

---

## 7. 其他 priority 待辦(PROJECT_HISTORY §10 優先 7,給 web Claude 看 backlog 全貌)

| 優先 | 待辦 | 狀態 / 備註 |
|---|---|---|
| ⭐ NEW | **v0.7.1 driver C1 fail handling** | 本報告 §6 主題 |
| 中 | **「圖上標記題」批改能力** | 第 38 回 ②(1) 月曆圈為新題型,本質要圖座標識別;留 Sprint C |
| 中 | **經驗值樣本不足** | 目前 3 paper(全 100 分卷)+ 都是「格」case;需要 `per_unit_type=null` case + 圖標記髒卷 + 不同年級 |
| 中 | **B2 掃描工作流** | Sprint B 後續(對齊 KICKOFF §1.1),B1 收尾後啟動 |
| 低 | **HTTP 5xx api_error 區分重試** | transient 應 retry;Day 3 s2 Pass 2 觸發 4× 529;改 driver runWithRetry;可跟 v0.7.1 一起做 |

---

## 8. 累積教訓(紀律,給 web Claude 寫 spec 時參考)

### 教訓 1:ground truth 信號 > prompt 指令(整個 Sprint B 最大 takeaway)

- v0.6 嘗試「教模型拆題保守」失敗(prompt 改動矯枉過正)
- v0.7 改走客觀路「讓模型抽配分,validator 算術驗證」成功(scoring 12/12 抽對 + s3 raw 結構意外改善)
- **新 prompt 改動建議走 extraction-only,不要碰 judgment**
- web Claude 寫 v0.7.1 spec 不要碰 Pass 1 prompt § 1.3 Phase 2 (a)-(e) 任何拆題段

### 教訓 2:FLAG 不 BLOCK(對 audit 機制)

- C1b / C7b / C1c 都是 FLAG 不 BLOCK
- 理由:Day 3 3/3 paper 都會觸發 C1b mismatch,若 BLOCK 會卡死所有卷
- 留 audit 軌跡讓人工複核,比直接 fail 有用
- **v0.7.1 fallback 也應該對齊這個精神**(success-with-warning 不是 hard fail)

### 教訓 3:validator 保護「AI 自報誠實」,prompt 救「AI 拆題判斷」

- validator 抓不到語意層的拆題對錯(Day 3 s3 §10.8 案例)
- 那要靠 ground truth 信號 + prompt(v0.7 走這路)
- **validator 該強化的是「self-report 跟 leaf 對齊」**(C1b 已做、C7b 已做、C1c 已做、v0.7.1 driver fallback 是延伸)

### 教訓 4:cost gate 跑前報數字等 user 採

- 每次 regression 前報 estimated cost
- user 拍才跑
- 觸發 NT$50 milestone 主動報
- v0.7.1 regression 預估 NT$3 左右(只重跑 s3 一次)

### 教訓 5:不 push origin/main(除非明確 production release 決策)

- 整個 Sprint B Day 1-6 都堅持「本機 commit 可、不 push main」
- push main = Railway 觸發 deploy
- 跨機器 sync 用非 main branch(目前推到 `sprint-b/day5-end`)
- v0.7.1 完成後也維持本機 commit + 可 push branch

### 教訓 6:scripts/diagnostics/ 不進 repo(`.gitignore` 規約)

- 一次性 diagnostic / smoke / driver,看完 output 即丟
- 跟 v0.7.1 相關的 driver 改動本身是 `server/lib/` + `server/index.js`(進 repo)
- 但若要寫 v0.7.1 專屬 driver test,放 scripts/diagnostics/ 即可

### 教訓 7:不碰禁區

PROJECT_HISTORY §11:
- TeacherPage / StudentContext.jsx / games.config.js / TTS / 點數規則
- 現役批改 prompt grading-prompt.js (v1) / Make.com 場景 2
- /api/upload / /api/students / /api/answer-keys
- baseline-ground-truth-prompt.js(@deprecated 2026-05-20)

v0.7.1 範圍應該全在 server/lib/pass1-validate.js + server/index.js sprint-b route + driver。

---

## 9. 不該做的(對齊 v0.7.1 邊界)

- ❌ 不改 Pass 1 prompt(嚴守教訓 1,extraction-only 紀律)
- ❌ 不改 validator C1(內部一致檢查仍有價值,只是不該 BLOCK)
- ❌ 不改 validator C5b/C5c/C6(無關)
- ❌ 不改 Pass 2 prompt / validate(對稱性看是否要做,但獨立評估)
- ❌ 不改 driver runWithRetry 的 retry-1 次數(教訓 2:FLAG 不 BLOCK,別加 retry)
- ❌ 不寫 DB(--no-db 全程)
- ❌ 不重跑 009 migration
- ❌ 不碰 §11 禁區
- ❌ 不 push origin/main

---

## 10. 給 web Claude 寫 v0.7.1 spec 的具體建議

1. **參照 v0.7 spec draft 的章節結構**(那份 web Claude 自己寫過,有 §0 背景 / §1 範圍 / §2-§4 具體設計 / §5 驗收 / §6 開工提醒)
2. **主軸是 driver / route fallback,不是 validator**:用 「runWithRetry fail 後的 caller-side handling」描述
3. **fallback precondition 設計**(我建議:`!result.success` + `result.parsed` 完整 + `validateC1c(parsed).ok` + `failure.kind === 'self_check_inconsistent'`)
4. **新 result_status 命名**:建議 `fallback_success`(對齊現有 `success` / `retry_success` / `validator_fail` / `api_error`)
5. **新 system flag reason**:建議加 `driver_fallback_self_check`(scope=structure)記「fallback 觸發了:原因 + retry attempts」
6. **smoke test 加 fallback case**:模擬 result.success=false + parsed 完整 + C1c ok,驗證 fallback path 跑通
7. **regression 驗收**:重跑 s3 Pass 1 看是否成功 fallback 落地;cost ~NT$3(只 1 paper 1 attempt)
8. **不做的清單**:照本報告 §9 列

---

## 11. 引用 / 進一步資料

| 檔 | 內容 |
|---|---|
| `docs/SPRINT_B_B1_PROMPT_DRAFT.md` | 完整 spec,§1-§8;v0.5(Day 1 web Claude review 後)+ v0.6 / v0.6.1 / v0.7 增量 |
| `docs/SPRINT_B_DAY3_RESULTS.md` | Day 3 + Phase G + Phase 7 結果報告,4 個第一級指標 + cost 累計 |
| `docs/PROJECT_HISTORY.md` | Sprint A + B 全紀錄;§8 鎖定決策、§10 待辦、§11 禁區、§14 歷史里程碑 |
| `docs/BLUEPRINT_PASS3_PROMPT.md` | Sprint A Day 4 草稿,Pass 3 抽配分;**未實作**;v0.7 scoring 抽取本該屬 Pass 3,目前臨時放 Pass 1,Pass 3 上線後遷移 |
| `supabase/migrations/009_sprint_a_v2_assessments_and_points.sql` | Day 2 user 在 Studio 手動套的 migration;assessments + blueprints 3 新欄 |

GitHub branch:`sprint-b/day5-end`(13 commits 完整 backup);origin/main 未動。

---

*End of SPRINT_B_DAY6_STATUS_REPORT.md*
*Generated by Claude Code 2026-06-04 — Sprint B Day 6,v0.7 Phase 7 收尾後*
*供 web Claude 寫 v0.7.1 spec draft 用*
