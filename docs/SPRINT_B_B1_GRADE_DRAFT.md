# B1-Grade:消費 blueprint + 學生卷批改(v0.4 / Draft — matching pipeline §10 第 5 步)

> **建立日期**:2026-06-04(v0.1 / v0.2);**2026-06-05 v0.3 由 Phase J n=3 ground truth review 抽 6 finding + web Claude review 拍 7 forks + 1 lock-point 修**
> **狀態**:🟢 v0.3 拍板進可實作(Phase J n=3 跑完 + transcription/verdict ground truth review 已落地 GRADE_RESULTS.md §8;v0.3 主修 false positive 防護 + ○/× normalize + G8/G9 validator + Pass 2 remap helper);Phase A-J(v0.2)已完;v0.3 進 Phase B (code 改) 等 user 拍
> **位置**:Sprint B 主線 B1(blueprint)的下游消費者;**不**是 B1 spec 的 v0.x bump,而是新 sub-sprint **B1-Grade**(對齊 user 拍板 2026-06-04)
> **不混淆**:跟 §11 禁區既有 `grading-prompt.js`(v1)/ Make.com 場景 2 並存的**平行新批改路徑**;不動既有 v1 grading
> **Pass 編號**:**Pass 4**(Pass 1 = pos 結構 / Pass 2 = expected / Pass 3 = 配分抽取 BLUEPRINT_PASS3 留位;Pass 4 = grading transcription)
> **核心設計鎖點**(整個 Sprint B 最大教訓在 grading 的應用):**感知 / 判斷分離** — AI 只做感知(轉錄學生原始作答),code 做判斷(對齊 expected + 給分);AI 拿到 blueprint 結構但**拿不到 expected**(防 confirmation bias 灌水)

---

## 0. 設計脈絡:感知 vs 判斷分離

### 0.1 缺口認識(對齊 web Claude spec §0.1)

B1 到 v0.7.1 為止建好了 blueprint:
- Pass 1(`pass1-prompt.js`,version `pass1-v0.7`)= pos 結構 + scoring 抽取(extraction-only)
- Pass 2(`pass2-prompt.js`,version `pass2-v0.5`)= expected 標準答案
- Pass 3(`docs/BLUEPRINT_PASS3_PROMPT.md`,**未實作** spec 草稿)= 配分抽取(v0.7 已臨時搬到 Pass 1)

**但沒有任何元件消費 blueprint 來批改學生卷**。現役 Make.com 批改是「直接看學生照片打分」(`server/lib/grading-prompt.js` v1),**沒用到結構化 blueprint**,而且在 §11 禁區(`docs/PROJECT_HISTORY.md` §11)。

→ **B1-Grade(Pass 4)** 是平行的、結構化的新批改路徑,完全不碰 v1 / Make.com 場景 2。

### 0.2 核心設計哲學:AI 只做感知,code 做判斷

**理由 3 條**:

1. **可稽核**:學生原始作答 vs 對錯判定分開存,人工複核時能各自驗(讀錯了 vs 比錯了,一眼分得出)。對齊 B1 既有「兩層分開報」紀律(`docs/SPRINT_B_B1_PROMPT_DRAFT.md` §3.5 涵蓋率 refinement)。

2. **客觀一致**:exact / acceptable / checkbox 的比對是 deterministic,不該交給 AI 主觀判「這樣算不算對」。對齊 Sprint A 教訓「不能讓 AI 自由判分」(SPRINT_A_CLOSURE)。

3. **防偏誤(最關鍵)**:轉錄時 **AI 不可看到 expected**,否則會把潦草字「讀成」剛好等於答案(confirmation bias),灌水正確率。所以 AI 拿到 blueprint 的**結構**(pos 在哪、kind、type、page_number、label 位置線索)但**拿不到 expected**。

→ Grading Pass = **AI 轉錄階段(感知,1 次 API call)** + **code 比對給分階段(判斷,無 AI)**。

### 0.3 非對稱保守(對齊 web Claude §2.3;**v0.3 加深層精神**)

讀不清或比對模糊時 → `verdict='needs_human'`,**絕不要猜成 `incorrect`**。對安親班 / 學生 / 家長來說:
- 「把對的打成錯」最傷信任、最容易引發家長申訴
- 「漏判交人工」次要;人工有複核成本但結果可信
- 兩種代價不對稱 → comparator 應**單向偏向 needs_human**

**v0.3 深層精神(Phase J Finding E surface)**:除「把對的打成錯」(false negative)外,還有更危險的**「把錯的判對」(false positive)**:
- **False negative**:學生 / 家長會抱怨 → 自動暴露 → 老師 fix
- **False positive**:**沒人會發現** → 系統灌水永遠不被 audit → 違背安親班「家長要相信」的根本紀律

Phase J 實證:stu-3 Q4 sorting 連填 AI 把 `3` `2` 對調讀成 `2` `3`,**剛好** match expected `2` `3`,code 算 correct(+10 pts),但學生實際寫錯。若沒 user ground truth review,**這 10 pts 永遠不被 audit**。

→ **v0.3 加紀律**:
1. AI 對 ambiguous 字形(數字 2/3、5/3、6/9 等;中文 二/三、五/六、八/六 等)**優先 `student_raw=null` + flag `illegible`**,**不用 context(月曆、邏輯推理、連填規律)disambiguate**(對齊 §2.2 「要 AI」紀律)
2. **Sorting 題型**(`per_unit_type='小題'` + `type='fill_blank'` + ≥3 pos + 每 pos 單一數字)是 false positive 高風險區 — 整 sub_q 任一 pos 模糊 → 整 sub_q `needs_human`(對齊 §2.3 Step 1.6 新加)
3. **G9 validator**(grader 端,§4.1 新加):若 AI `transcription_notes` 含 hedge keyword(`字跡` / `像` / `看起來` / `接近` / `unclear`)→ 該 pos `verdict='needs_human'`,**不直接 transcribe 進 grading**

---

## 1. 範圍

### 1.1 做

1. 一個批改 pass = **AI 轉錄階段** + **code 比對給分階段**
2. 消費**人工核可過的 blueprint**(`structure` from Pass 1 + `expected` from Pass 2)+ 學生卷照片
3. 輸出 per-pos:`student_raw` + `verdict` + `points_awarded` + 必要 flag;加上 aggregate 分數
4. validator set(沿用 Pass 2 的 pos 對齊 pattern;G1-G6 AI 端 + G7 留人工)
5. driver-first 測 **s2**(對齊 user 拍板)

### 1.2 明確不做

- ❌ 不碰 §11 禁區:`grading-prompt.js` v1 / Make.com 場景 2 / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`
- ❌ 不改 blueprint 的 Pass 1 / Pass 2(新 consumer,不動 producer)
- ❌ 不建 UI、不建 B2 掃描工作流;測試手動拍 3 張學生卷(對齊 user 拍板),driver-first
- ❌ 不寫 DB(`--no-db` 全程,沿用 v0.7 / v0.7.1 慣例)
- ❌ 不批改「圖標記題」pos(blueprint 對應 sub_q 的 `type='unknown'`,如第 38 回 Q2 月曆圈)→ 自動標 `verdict='needs_human'` + `reason='image_marking_out_of_scope'`,留 Sprint C
- ❌ 第一輪**只用 s2**(乾淨、人工核可過);s3 v0.7 raw 結構仍飄(對齊 `SPRINT_B_B1_PROMPT_DRAFT.md` §8.17 finding)、第 38 回有月曆圈,暫不測
- ❌ 不做 pos 內 partial credit(baseline 每 pos 二元對/錯;partial 留後)
- ❌ 不 push origin/main(對齊 user 紀律;commit on `sprint-b/day5-end` backup branch)

### 1.3 依賴的既有元件(對齊 code 路徑)

| 依賴 | 來源 | 用途 |
|---|---|---|
| `runWithRetry` retry-1 框架 | `server/index.js:1442-1496` | Grading transcription 沿用 |
| `parseArgs` driver 慣例 | `scripts/diagnostics/run_sprint_b_b1_day3.mjs:49-58` | grade cmd 加進 dispatch |
| `buildRunRecord` / `logRunRecord` | `server/lib/run-logger.js` | JSONL 共用 `logs/sprint-b-b1-runs.jsonl`,passName 加新 enum |
| `transformPass*Flags` row schema(11 keys) | `server/lib/flag-store.js:65-141` | Grading flag 沿用同 schema 但**加 student_id 欄**(per-student) |
| `compressImage` / `stitchTwoPagesVertically` sharp helpers | driver 內 line 64-110 | 學生卷同 blueprint 兩頁拼接 |
| `PASS2_EXPECTED_MODE_SET` 3 值 | `server/lib/pass2-validate.js:18` | comparator 入口 |
| `hasFullC1cEndorsement` 100 sum check | `server/lib/pass1-validate.js`(v0.7.1) | G5 checksum max=100 |

---

## 2. 流程設計

### 2.1 輸入

| 欄位 | 來源 | 備註 |
|---|---|---|
| 學生卷照片 page1 + page2 | multer multipart | 對齊 blueprint pass1 兩頁慣例 |
| `blueprint_id` | body | 找已 Pass 2 過的 blueprint |
| `student_id` | body | per-student 識別 |
| Pass 1 結構(`structure.big_questions[]`)| 從 `logs/sprint-b-b1-day3-pass1-output-{blueprint_id}.json` 讀 | `--pass1-json=<path>` 覆寫;非 `--no-db` 模式從 DB 讀 |
| Pass 2 expected(`pos_expected_map`)| 從 `logs/sprint-b-b1-day3-pass2-output-{blueprint_id}.json` 讀 | `--pass2-json=<path>` 覆寫 |

**重要**:AI 轉錄階段**只餵「結構」**(pos_id / kind / type / page_number / label 位置線索),**不餵 expected**(對齊 §0.2 防偏誤)。

### 2.2 AI 轉錄階段(感知)

#### 給 AI
- 學生卷 stitched image(同 Pass 1 sharp 拼接後 base64)
- blueprint 結構摘要(JSON):
  ```jsonc
  {
    "pos_list": [
      {
        "pos_id": "Q1-1-a",
        "sub_q_id": "Q1-1",
        "big_q_id": "Q1",
        "page_number": 1,
        "kind": "number",        // 來自 Pass 1 pos.kind ('number' | 'checkbox' | 'match_from')
        "type": "fill_blank",    // 來自 sub_q.type ('fill_blank' | 'matching' | ...)
        "label": "..."           // 來自 sub_q.label,做位置線索
        // v0.4 matching pipeline §10 第 5 步:matching pos 才附帶下列兩欄(其他 type 不附):
        // "left_item": "<左欄項目簡描>",                    // 僅 kind="match_from"
        // "right_options": [{ "label": "A", "desc": "..." }] // 僅 kind="match_from",右欄項目枚舉
      }
      // ...
    ]
  }
  ```
- ⚠️ **不含 expected**;AI 不知道正確答案是什麼
- ⚠️ **matching 例外**:`right_options` 是「藍圖結構」(Pass 1 對右欄項目的內部識別),不是「Pass 2 標準答案配對」(label A/B/C/D 跟學生連到哪沒關係);AI 看到 `right_options` 才能輸出 `student_raw=<label>`。傳 `right_options` 不違反防偏誤原則(對齊 SPEC §5 (B))。

#### 要 AI
對**每個** `pos_id`,輸出學生在那一格寫的內容,**原樣轉錄,不判對錯**。

對齊規則(沿用 Pass 2 `validatePass2Output` C1 / C2 pos 對齊):
- **每個 blueprint pos 都要有一筆**(G1/G2 BLOCK + retry 1)
- 找不到 / 讀不清 → `student_raw=null` + flag(`reason='blank'` / `'illegible'`),**不靜默跳過、不亂加 pos**
- `type='unknown'`(對應 sub_q.type 為 unknown,如第 38 回 Q2 月曆圈)→ 不轉錄、直接 `student_raw=null` + `flag reason='image_marking_out_of_scope'`(留 Sprint C)
- **`kind='match_from'`(v0.4 matching pipeline §10 第 5 步;對應 sub_q.type='matching')**:學生作答 = 畫線(SPEC §0.1 暫緩寫代號路徑);AI 追學生線從 left_item 連到右欄項目 → 用 right_options[].desc 比對 → `student_raw = "<label>"`(必須是 right_options.label 之一);線追不清 / 交叉看不出 → `student_raw=null` + `flag reason='illegible'`(code 端 grader 會升級成 `matching_line_ambiguous`);沒線、左項旁空白 → `student_raw=null` + `flag reason='blank'`(對齊 SPEC §5 (D) 未作答);**絕不從 right_options 隨便挑一個 label 充數**(對齊 §0.3 false positive 防護)

**v0.3 保守度紀律(F4 = 4a,從 Phase J Finding 保守度 + Finding E 抽出)**:
- 對 **ambiguous 字形**(視覺相近 — 數字 2/3、5/3、6/9、0/6、1/7、4/9 等;中文 二/三、五/六、八/六、四/五、二/六 等)**優先 `student_raw=null` + flag `illegible`**,**不**用 context 推理 disambiguate
- 反例(Phase J stu-1 Q2-3-c 觀察):AI 寫 `transcription_notes`「字跡看起來像 70 但結合月曆判讀為 20」— 這是用「月曆 context + 連填規律」推理 disambiguate,**v0.3 紀律下應直接 `student_raw=null` + `flag='illegible'`,不寫 transcription_notes 的「結合 ... 判讀為」推理**
- Sorting 題型(`per_unit_type='小題'` + `type='fill_blank'` + ≥3 pos + 每 pos 單一數字 1-9)**特別 high-risk-of-swap** — 不確定即 null + illegible,**不靠「上下文 1/2/3/4 連填」推理對調的可能值**
- 若 AI 仍寫 `transcription_notes` 含 hedge keyword(`字跡` / `像` / `看起來` / `接近` / `unclear`)— grader 端 G9 validator 會強制 `verdict=needs_human`(§4.1)

#### 模型 / temperature
- model: `claude-sonnet-4-6`(對齊 Pass 1/2)
- max_tokens: `8192`
- temperature: `0`
- prompt cache:**第一輪不用**(只測 3 張學生卷;若日後 scale 到多份學生卷對同份 blueprint 跑,再評 cache blueprint 結構部分)

### 2.3 Code 比對 + 給分階段(判斷,無 AI)

依 blueprint `expected.mode` 對每個 pos 比對。**這階段完全 deterministic,無 AI 介入**。

#### 入口邏輯(v0.2 雙層:per-pos 比對 → per-sub_q aggregate)

**Step 1:per-pos verdict**(對齊感知/判斷分離)

```
for each pos in blueprint:
  expected = pass2_expected_map[pos_id]
  student_raw = transcription[pos_id].student_raw

  if pos.sub_q.type == 'unknown':           # 月曆圈那類
    pos.verdict = 'needs_human'
    pos.flag = image_marking_out_of_scope
  elif expected === null:                    # Pass 2 已 flag 為 missing / open / blank / illegible / ambiguous
    pos.verdict = 'needs_human'
    pos.flag = expected_missing
    # v0.2 改:detail 帶 Pass 2 原 reason
    pos.flag.detail = `Pass 2 reason: <missing_from_answer_key|blank|illegible|ambiguous|coverage_canonicalized|other>`
  elif student_raw === null:                 # AI 轉錄為 null
    if AI flag = 'blank':
      pos.verdict = 'blank'
    else:                                    # illegible / unknown_type / other
      pos.verdict = 'needs_human'
      # v0.4 matching pipeline §10 第 5 步:若 pos.kind='match_from' 且 AI flag != 'image_marking_out_of_scope'
      # → 升級 reason 成 'matching_line_ambiguous'(SPEC §5 (B):畫線追蹤不明;比泛用 illegible 更具體)
  else:
    pos.verdict, pos.match = compareByMode(expected.mode, expected, student_raw)
    # match ∈ {correct, incorrect, ambiguous}
    # ambiguous → pos.verdict='needs_human' + flag='ambiguous_match'
    # v0.4: compareByMode 加 'matching' 分支(對齊 §2.3 表「4 種 mode 比對函式」)
```

**Step 1.5(NEW v0.3,F2 輔助 = 3c G9):每 pos hedge keyword 偵測**

對每個 `transcription[pos_id]`(`pos.verdict` 已在 Step 1 算出):
```
HEDGE_KEYWORDS = ['字跡', '像', '看起來', '接近', 'unclear', '不確定', '推測']
if pos.verdict in {correct, incorrect, blank}:  # 已判定狀態
  if transcription.transcription_notes contains any HEDGE_KEYWORDS:
    pos.verdict = 'needs_human'
    pos.flag = transcription_uncertain
    pos.flag.detail = `AI transcription_notes 含 hedge keyword (\`${matched_kw}\`); 對齊 §0.3 v0.3 紀律 + §2.2 v0.3 保守度紀律, 不直接 transcribe 進 grading`
```

**Step 1.6(NEW v0.3,F2 主修):per-sub_q sorting 偵測 + ambiguous cascade**

對每個 sub_q,偵測是否為 sorting 題型(**v0.3 純結構偵測,不綁 `per_unit_type`**):
```
isSorting(sub_q) =
  sub_q.type == 'fill_blank'
  AND sub_q.answer_positions.length >= 3
  AND every pos in sub_q.answer_positions: pos.kind == 'number'
  AND every expected in sub_q: expected.mode == 'exact' AND expected.value 是單一數字 (1-9)
  AND { expected.value for pos in sub_q.answer_positions } == {1, 2, ..., N} where N = pos count
  (sorting 連填特性 — 排序填 1..N 連續整數)
```

**🚨 為何不綁 `per_unit_type=='小題'`**(user 拍板 2026-06-05 — Phase J Finding E 抽出的 case 本身就違反此假設):
- s2 Q4-1 sub_q **是 `per_unit_type='格'` 不是 '小題'**(4 pos × 5 分 = 20,每格各算)— 但實際題型是 sorting 連填排序(雙魚 1 / 巨蟹 2 / 獅子 3 / 天蠍 4)
- Finding E 主要威脅(stu-3 Q4-1-c/d AI 把 `3` `2` 對調讀成 `2` `3` 剛好 match expected → code 灌水 +10 pts)就是發生在 `per_unit_type='格'` 的 sub_q
- 若 isSorting 綁 `per_unit_type='小題'` → **s2 Q4 不會觸發 cascade,整個 Finding E 防護就漏空,Phase I 也驗不到**
- 改純結構偵測(type + pos.kind + expected.mode/value + {1..N} 集合)讓 cascade **必觸發 s2 Q4**,這是 Finding E 防護的核心測試 case

若 sub_q 是 sorting 且**任一**內部 pos 在 Step 1 / Step 1.5 後 `verdict='needs_human'`(reason ∈ {`illegible`, `ambiguous_match`, `transcription_uncertain`})**或** Step 1 旁路觸發 student_raw=null reason='illegible':
```
sub_q 內所有 pos.verdict = 'needs_human'
sub_q 內所有 pos.flag = sorting_high_risk_swap
sub_q 內所有 pos.flag.detail = `sorting sub_q (≥3 pos, 連填數字 1-9) 內有任一 pos ambiguous → 整 sub_q cascade needs_human (對齊 §0.3 v0.3 false positive 防護 + Finding E 從 Phase J stu-3 Q4-1-c/d AI 對調抽)`
```

**理由**(對齊 spec §0.3 v0.3 深層精神):sorting 連填數字 1-9 的 false positive 風險特高 — 即使某 pos 看似清楚,旁邊 pos ambiguous 也可能整組對調(stu-3 Q4-1-c/d AI 把 `3` `2` 對調讀成 `2` `3` 剛好 match expected → code 灌水)。**整 sub_q 一起 needs_human 比個別判錯安全**。

**⚠️ Caveat(2026-06-05 user 拍板紀錄,設計取捨)**:本 Step 1.6 採**條件式 cascade**(該 sub_q 內任一 pos 已 needs_human 才觸發),**不採無條件 cascade**(任何 sorting sub_q 一律 needs_human)。
- **理由**:保留自動化 — 全乾淨無 hedge 的 sorting 題仍可自動判。
- **殘縫**:對「**AI 自信誤讀且 transcription_notes 完全沒標不確定**」的 case **無效** — 這正是 Phase J Finding E 的原始情境(stu-3 Q4-1-c/d AI 信心十足把 `3` 讀 `2`、`2` 讀 `3`,沒寫任何 hedge)。
- **目前如何緩解**:靠 §2.2 Phase B prompt 紀律誘發 AI 對相近字形主動 null + illegible(觸發 Step 1.5 G9 / Step 1.6 cascade);但 **prompt 對「自信的錯」有天花板** — 若 AI 認為自己讀對了,根本不會寫 hedge keyword。
- **結論**:Finding E 是「**緩解**」(prompt + 條件式 cascade)**而非「關閉」**;confident-misread-無-flag 殘縫為已知,fallback 退路(條件式改無條件)記在 §10 backlog 待資料證實再部署。

**Step 2:per-sub_q aggregate**(v0.2 改 — 對齊 user 拍板 D「混合才 needs_human」,revert 均分)

對 blueprint 的每個 sub_q,依 `per_unit_type` 分流:

| `per_unit_type` | 計分粒度 | sub_q-level verdict 邏輯 |
|---|---|---|
| `'格'` | per-pos(每 pos = `per_unit_points` 分)| `sub_q.verdict = null`(不 aggregate;每 pos 獨立)|
| `'小題'` | per-sub_q(整 sub_q = `per_unit_points` 分)| 對該 sub_q 內所有 pos 看 verdict 集合:<br>• 全 `correct` → `sub_q.verdict='correct'`, `points=per_unit_points`<br>• 全 `incorrect` / `blank` / 兩者混 → `sub_q.verdict='incorrect'`, `points=0`<br>• 任一 `needs_human` OR (correct + incorrect/blank 混合) → `sub_q.verdict='needs_human'`, `points=null`(對齊非對稱保守)|
| `null`(只給總分)| per-big_q(大題 = `total_points` 分)| 該大題只 1 sub_q 只 1 pos(C1c 已驗 single_pos_expected_but_multiple);直接 `pos.verdict` 即 `sub_q.verdict`,points=total_points |

**v0.1 → v0.2 revert**:取消 baseline 均分(`per_unit_points / pos_count_in_sub_q`)。理由:per_unit_type='小題' 表示「老師把整 sub_q 當一題給分」,均分到 pos 是 v0.1 自己加的設計,實際上**老師判分時沒這個概念**;v0.2 改成 sub_q 級 binary,混合 → needs_human(非對稱保守)。

#### Per-pos 比對 3 函式

#### 4 種 mode 比對函式(v0.4 加 matching)

| Mode | 比對方式 | normalize 規則(從最小開始)|
|---|---|---|
| `exact` | `normalize(student_raw) === normalize(expected.value)` | 1) trim;2) 全形 → 半形(數字 / 標點);3) 整數尾零去除(如 "05" → "5",但「金額」型不去 — 第一輪保守只去 leading);4) 若 normalize 後仍模糊(如多個合理 normalize 結果不同)→ `needs_human` + `flag reason='ambiguous_match'`,**不判 incorrect** |
| `acceptable` | `normalize(student_raw) ∈ expected.values.map(normalize)` | 同 exact normalize;成員檢查;**Pass 2 的 acceptable 在此發揮**(吸收「星期四 / 週四 / 四」「下雨 / 雨」變體) |
| `checkbox` | 勾選狀態比對(Pass 2 schema 預留)| 第一輪 baseline:若 expected.value 是「checkbox 標籤陣列」,student_raw 為「實際勾的標籤陣列字串」,trim + 集合等價 |
| **`matching`** (v0.4 新增,對齊 SPEC §5 + §10 第 5 步)| 一對一:`String(student_raw).trim() === expected.target` → correct / 不等 → incorrect;多對 edge case (`expected.targets`):本期不展開保證 → `needs_human` + `flag reason='ambiguous_match'`(對齊 SPEC §3「本期只 flag」)| **不過 normalize**(label 是 ABCD 大寫英文已穩定,過 normalize 反而可能動到 label;只做 String/trim);**matching ↔ match_from 強對應** sanity:若 `expected.mode='matching'` 但 `pos.kind!='match_from'` → 保守 `needs_human` + `expected_missing`(Pass 2 validate.js C4 已驗,此處 sanity) |

**per-pos `verdict`** ∈ `{correct, incorrect, blank, needs_human}`(partial 留後;`match` 內部值 `correct/incorrect/ambiguous` 對應到 verdict)

**per-pos `points_awarded` 設定規則**(對齊 v0.2 sub_q-level aggregate 表):

- `per_unit_type='格'`:per-pos 計分 → `correct → per_unit_points`;`incorrect/blank → 0`;`needs_human → null`
- `per_unit_type='小題'`:**per-pos points 全為 null**(計分在 sub_q 級別,見 §2.3 Step 2 aggregate);per-pos verdict 仍照 Step 1 算,作為 sub_q aggregate 的 input
- `per_unit_type=null`:大題只 1 pos(C1c single_pos_expected 已驗)→ `correct → total_points`;`incorrect/blank → 0`;`needs_human → null`

**precondition**(對齊 lock-point #3 v0.1 caveat):
- 進場前必呼叫 `hasFullC1cEndorsement(blueprint Pass 1)`(v0.7.1 helper);**false → 拒絕進入 Grading**(blueprint 不可靠,別 cascade)
- **v0.1 caveat**:`hasFullC1cEndorsement=true` 只是「程式化必要條件」,不是「充分條件」— **v0.1 樣本嚴格限定 s2(已人工核可的 blueprint + endorsement=true 雙閘門)**;其他卷子需先過 Pass 1/2 人工核可流程 + endorsement 後才接 Grading(本 spec v0.1 範圍只覆蓋 s2,Sprint C 樣本擴充時 v0.2 再評放寬)

### 2.4 Aggregate + 自我檢查

- `total_points_awarded = Σ points_awarded`(排除 needs_human)
- `max_possible_points = Σ 所有 pos 的 per_unit_points = blueprint 大題 total_points 加總 = 100`(對齊 Sprint A 鎖定 #3 + `hasFullC1cEndorsement` 不變量)
- **checksum (G5)**:`total_points_awarded ≤ max_possible_points`(嚴格 `<=`,排除 needs_human 後若 < max 是正常)
- 報:per 大題 + 總分 + needs_human 數

---

## 3. Schema

### 3.1 AI Transcription 輸出 JSON

```jsonc
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_4_grading_transcription",

  "phase_1_alignment": {
    // 對齊 Pass 1 phase_1_structure / Pass 2 phase_1_structure_alignment pattern
    "blueprint_pos_count": <int, blueprint leaf pos 總數>,
    "transcribed_pos_count": <int, 此次轉錄條目數,應 == blueprint_pos_count>,
    "self_check_notes": "<string, AI 對齊驗證描述>"
  },

  "transcription": [
    {
      "pos_id": "<string, must match blueprint>",
      "sub_q_id": "<string>",
      "big_q_id": "<string>",
      "page_number": <int>,
      "student_raw": "<string|null>",       // null = 找不到/看不清/unknown_type
      "transcription_notes": "<string|null>" // optional, AI 自報觀察(如「字跡潦草」)
    }
    // ... 每個 blueprint pos 1 條,對齊 Pass 2 C1/C2
  ],

  "extraction_notes": {
    "summary": "<string, AI 自報整體狀況>",
    "flagged_items": [
      {
        "scope": "<pos|sub_question|big_question|structure>",
        "pos_id": "<string|null>",
        "sub_q_id": "<string|null>",
        "reason": "<illegible|blank|image_marking_out_of_scope|unknown_type|other>",
        "detail": "<string>"
      }
    ]
  }
}
```

### 3.2 Code Grading 結果 JSON

(不寫 DB,落地 `logs/sprint-b-b1-grade-output-{blueprint_id}-{student_id}.json`)

```jsonc
{
  "schema_version": "sprint-b-v1",
  "result_type": "pass_4_grading_result",
  "blueprint_id": "<string>",
  "student_id": "<string>",
  "grader_version": "grader-v0.1",  // code-side version, 跟 prompt_version 區分
  "graded_at": "<ISO 8601>",

  "input_refs": {
    "pass1_source": "<path | db>",
    "pass2_source": "<path | db>",
    "transcription_source": "<path>"
  },

  "grading_pos": [
    // per-pos 結果(感知 + 比對層;不論 per_unit_type 都有)
    {
      "pos_id": "<string>",
      "sub_q_id": "<string>",
      "big_q_id": "<string>",
      "page_number": <int>,
      "expected_mode": "exact|acceptable|checkbox|null",  // null = Pass 2 expected 缺
      "expected_repr": "<string, audit 用; 例 acceptable: '[星期四|週四|四]'>",
      "student_raw": "<string|null>",
      "student_raw_normalized": "<string|null, normalize 後>",
      "verdict": "correct|incorrect|blank|needs_human",
      "points_awarded": <number|null>,
      // v0.3 NOTE (Finding B 重新評估為非 bug): pts 由 per_unit_type 決定, 跟 mode 無關 —
      //   '格' incorrect → 0; '小題' incorrect → null (Step 2 sub_q 級計分); null type → 0
      //   Q3 checkbox 是 '小題' 所以 incorrect → null 正確; 非 checkbox 特性
      //   (Phase J Finding B 觀察 "checkbox null vs exact 0" 是 per_unit_type 差異, 非 mode 差異)
      "comparator_path": "<exact|acceptable|checkbox|needs_human|expected_missing|image_marking|unknown_type|sorting_high_risk_swap|transcription_uncertain>",
      "comparator_notes": "<string|null, normalize 過程 / 判定理由>"
    }
  ],

  "grading_sub_q": [
    // per-sub_q aggregate(per_unit_type='小題' 真正計分粒度;'格' / null 也照記給 audit 一致)
    {
      "sub_q_id": "<string>",
      "big_q_id": "<string>",
      "per_unit_type": "格|小題|null",
      "per_unit_points": <number|null>,
      "pos_count": <int>,
      "pos_verdicts_summary": {
        "correct": <int>, "incorrect": <int>, "blank": <int>, "needs_human": <int>
      },
      // sub_q-level verdict 僅 per_unit_type='小題' 時有意義;'格' / null 為 null(計分在 pos 級)
      "verdict": "correct|incorrect|needs_human|null",
      "points_awarded": <number|null>,   // '小題': aggregate; '格': null (見 grading_pos 加總); null type: 等同唯一 pos
      "aggregation_path": "<sub_q_binary|per_pos_格|single_pos_null|null>",
      "aggregation_notes": "<string|null, 混合 → needs_human 等理由>"
    }
  ],

  "aggregate": {
    "per_big_q": [
      {
        "big_q_id": "Q1",
        "max_possible": <number>,         // Σ 該大題 per_unit_points
        "points_awarded": <number>,        // Σ correct → per_unit_points
        "needs_human_count": <int>,
        "incorrect_count": <int>,
        "blank_count": <int>,
        "correct_count": <int>
      }
    ],
    "total_points_awarded": <number>,    // 排除 needs_human
    "total_needs_human_count": <int>,
    "max_possible_points": 100           // checksum, 對齊 Sprint A 鎖定 #3
  },

  "grading_notes": {
    "summary": "<string>",
    "flagged_items": [
      {
        "scope": "<pos|sub_question|big_question|structure>",
        "pos_id": "<string|null>",
        "sub_q_id": "<string|null>",
        "reason": "<ambiguous_match|expected_missing|image_marking_out_of_scope|illegible|blank|sub_q_mixed_verdict|sorting_high_risk_swap|transcription_uncertain|student_paper_mismatch_suspected|other>",
        "detail": "<string>"
      }
    ]
  }
}
```

### 3.3 Grading Flag store schema(**獨立 schema,不擴既有 11 keys**)

對齊 lock-point #4 v0.2 改:**不**擴 `flag-store.js` 既有 11 keys schema;**新建獨立檔** `server/lib/grading-flag-store.js`,獨立 schema(跟 Pass 1/2 完全 separate;sharing the audit-row 概念但 schema 自有特定欄)。

**新檔位置**:`logs/sprint-b-b1-grading-flags-{blueprint_id}-{student_id}.json`(namespace by blueprint + student)

**獨立 row schema**(13 keys,跟 PASS1/2 11 keys 不混):
```jsonc
{
  "grading_flag_id": "<uuid>",     // 跟 Pass 1/2 flag_id 命名分,避免混
  "blueprint_id": "<string>",
  "student_id": "<string>",
  "scope": "structure | big_question | sub_question | pos",
  "big_q_id": "<string|null>",     // 直接帶上(grading 常需大題層 audit)
  "sub_q_id": "<string|null>",
  "pos_id": "<string|null>",
  "page_number": <int|null>,
  "source": "pass4_grading_transcription | pass4_grading_comparator",
  "reason": "<from PASS4_TRANSCRIPTION_FLAG_REASON_SET | PASS4_COMPARATOR_FLAG_REASON_SET>",
  "detail": "<string>",
  "upstream_pass2_reason": "<string|null>",  // v0.2 #5: expected_missing 等情況帶 Pass 2 原 reason
  "status": "pending",
  "resolution": null,
  "created_at": "<ISO 8601>"
}
```

**新檔 API**(對齊既有 flag-store.js helper pattern 但不混):
- `transformGradingFlags(grading_result, blueprint_id, student_id): Array<GradingFlagRow>` — 不沾 transformPass*Flags
- `gradingFlagFilePath(blueprint_id, student_id): string` — 不沾 flagFilePath
- `appendGradingFlagsToFile(path, rows)` — 對齊既有 appendFlagsToFile pattern 但獨立

**理由**(對齊 user 拍板 E):
- 不破壞既有「11 keys 鎖定」(Pass 1/2 audit schema 已被 Day 3/Phase 7 等彙整跑過驗證,加 key 風險高)
- Grading 是新元件,獨立 schema 更乾淨;未來想擴 key 不影響 Pass 1/2 audit
- 兩 schema 共享「audit row」概念但實作分離;若日後要 unify,留 v0.3+ migration

### 3.4 Run record JSONL(共用 `logs/sprint-b-b1-runs.jsonl`)

對齊既有 `buildRunRecord` 15 欄 schema,新值:
- `pass_name`: `'pass_4_grading_transcription'`(加進 `run-logger.js:64` JSDoc enum)
- `prompt_version`: `'pass4-v0.1'`(或迭代後 `pass4-v0.x`)
- `blueprint_id` 沿用,**student_id 不入 JSONL**(對齊既有 schema,student 是 grader 級別不是 prompt 級別)

---

## 4. Validators

### 4.1 G1-G9 列表(v0.3 加 G8 / G9)

| # | 名稱 | 行為 | 類型 |
|---|---|---|---|
| **AI 端**(對 transcription output 驗,觸發 retry 1 或 exit 1)||||
| G1 | pos_id_set_matches | transcription 條目的 `pos_id` 集合 ≡ blueprint pos 集合 | BLOCK + retry 1 |
| G2 | pos_id_order_matches | 順序 ≡ blueprint 順序 | BLOCK + retry 1 |
| G3 | entry_shape_valid | 每筆 `student_raw`(string\|null)+ `transcription_notes`(string\|null)+ 必填欄齊 | BLOCK + retry 1 |
| G6a | needs_human_has_flag (AI 端) | AI 自報 `student_raw=null` 的 pos 必在 `extraction_notes.flagged_items[]` 出現 + reason 在 AI-side set 內(`illegible / blank / image_marking_out_of_scope / unknown_type`)| BLOCK + retry 1 |
| **G8** (NEW v0.3, F3) | student_paper_mismatch_suspected | `phase_1_alignment.self_check_notes` 含 tight keyword 集 `MISMATCH_KEYWORDS = {'不符', '不一致', 'mismatch', '與 pos_list 描述', '不同版本', '不同回次'}`(對齊 F3 拍板原則「不要收『不是 / 版本』這種泛詞」— `不是` 太常見會誤觸 / `版本` 收緊成 `不同版本`)→ 偵測 paper ≠ blueprint | **BLOCK + exit 1(不 retry)**;對齊 §0.3 + §7.4 v0.3 加 mismatch case |
| **Code 端**(對 grading result 驗,sanity check 不 retry — 錯=bug)||||
| G4 | points_consistent | verdict↔points 對應:correct → `per_unit_points`;incorrect/blank → 0;needs_human → null | BLOCK(throw,錯=bug) |
| G5 | total_checksum | `Σ points_awarded == aggregate.total_points_awarded` AND `total_points_awarded ≤ max_possible_points=100` AND `aggregate.per_big_q` 加總對齊 | BLOCK(throw,錯=bug) |
| G6b | needs_human_has_flag (code 端) | grading.verdict=needs_human 的 pos 必在 `grading_notes.flagged_items[]` 出現 + reason 在 code-side set 內(`ambiguous_match / expected_missing / image_marking_out_of_scope / sorting_high_risk_swap / transcription_uncertain / matching_line_ambiguous`(v0.4 加))| BLOCK(throw,錯=bug) |
| **G9** (NEW v0.3, F2 輔助 = 3c) | transcription_notes_hedge_keyword | `transcription_notes` 含 `HEDGE_KEYWORDS = {'字跡', '像', '看起來', '接近', 'unclear', '不確定', '推測'}` 之一,且 pos.verdict 不是 needs_human → 強制改 `verdict='needs_human' + flag.reason='transcription_uncertain'` | grader 端轉換(§2.3 Step 1.5),**不 retry**;對齊 §0.3 v0.3 false positive 防護 |
| **人工端** ||||
| G7 | no_fabricated_correct | server 無法自動驗對錯真偽(這正是 needs human 複核 sample 的核心;Phase J Finding E surface 了 false positive 風險,人工核 sample 是必要不是 nice-to-have)| 人工複核 |

### 4.2 GRADING_FLAG_REASON_SET 設計

分**兩個 set**(對齊 Pass 1 PASS1_FLAG_REASON_SET 跟 Pass 2 PASS2_FLAG_REASON_SET 慣例,**Pass 4 也分 2 set 但都掛同檔**):

```js
// server/lib/pass4-grading-validate.js
export const PASS4_TRANSCRIPTION_FLAG_REASON_SET = new Set([
  'illegible',                       // AI 看不清(自報)
  'blank',                           // 學生空白(AI 自報)
  'image_marking_out_of_scope',      // type=unknown / 月曆圈那類(AI 自報)
  'unknown_type',                    // sub_q.type='unknown' 的 alias(AI 自報)
  'student_paper_mismatch_suspected',// v0.3 G8: phase_1_alignment.self_check_notes 含 MISMATCH_KEYWORDS(scope=structure;對齊 §4.1 G8 + §7.4 mismatch case)
  'other',                           // AI 自報無法歸類
]); // 6 種

export const PASS4_COMPARATOR_FLAG_REASON_SET = new Set([
  'ambiguous_match',                 // normalize 後仍模糊(code 自報);v0.4 也用於 matching 多對 edge case
  'expected_missing',                // Pass 2 expected=null(code 自報);v0.2 #5: detail 必帶 upstream Pass 2 reason
  'image_marking_out_of_scope',      // type=unknown(code 旁路,跟 AI 端 alias)
  'illegible',                       // alias: AI 標 illegible,code 端 verdict=needs_human(audit 軌跡)
  'blank',                           // alias: AI 標 blank,code 端 verdict=blank/points=0
  'sub_q_mixed_verdict',             // v0.2 lock-point #6: per_unit_type='小題' 混合 correct+incorrect/blank → sub_q needs_human
  'sorting_high_risk_swap',          // v0.3 F2 主修: sorting sub_q (≥3 pos 連填數字) 內任一 ambiguous → 整 sub_q cascade needs_human(對齊 §2.3 Step 1.6 + §0.3 v0.3 false positive 防護)
  'transcription_uncertain',         // v0.3 F2 輔助 = G9: transcription_notes 含 HEDGE_KEYWORDS → 強制 needs_human(§2.3 Step 1.5)
  'matching_line_ambiguous',         // v0.4 matching pipeline §10 第 5 步: match_from pos 學生畫線追蹤不明 → needs_human(對齊 SPEC §5 (B);比泛用 illegible 更具體;AI 標 illegible/other 時 gradePos 旁路 3 升級此 reason)
  'other',                           // code 落空(理論不該發生,落地 audit)
]); // 10 種

// v0.3 NEW: G8 / G9 keyword sets
// G8 對齊 F3 拍板原則「不要收泛詞」: 拿掉 '不是' (正常 paper AI 筆記也常出現「學生不是全部寫完」等)
// '版本' 收緊成 '不同版本' (同理防誤觸)
// 留下的 6 個都是 AI 講「對齊不對」的具體用詞, 誤觸機率低
export const PASS4_MISMATCH_KEYWORDS = new Set([
  '不符', '不一致', 'mismatch', '與 pos_list 描述', '不同版本', '不同回次',
]);
export const PASS4_HEDGE_KEYWORDS = new Set([
  '字跡', '像', '看起來', '接近', 'unclear', '不確定', '推測',
]);

export const PASS4_FLAG_SCOPE_SET = new Set(['structure', 'big_question', 'sub_question', 'pos']);
// 同 PASS1_FLAG_SCOPE_SET
```

### 4.3 validatePass4Transcription(aiResult): null | {kind, message}

對齊 `validatePass1Output` / `validatePass2Output` 簽名:
- return `null` = 全 PASS
- return `{ kind, message }` = 觸發 retry

kind 集合:
- `'pos_id_set_mismatch'`(G1)
- `'pos_id_order_mismatch'`(G2)
- `'entry_shape_error'`(G3)
- `'needs_human_missing_flag'`(G6a)
- `'flagged_reason_invalid'`(G6a 子)
- `'ai_error'`(AI 自報 BLUR / NOT_* — 沿用 Pass 1/2 慣例,不 retry)
- `'student_paper_mismatch_suspected'`(G8, NEW v0.3 = F3)— **driver 收到此 kind → exit 1 不 retry**(對齊 §0.3 v0.3 非對稱保守 + §7.4 mismatch case);message 必帶 self_check_notes 摘錄 + 觸發的 keyword 給 user 看(對齊 F3「exit + 解釋」)

### 4.4 不 v0.7.1-style fallback(暫時)

第一輪 Pass 4 **不做 caller-side fallback**(對齊 web Claude spec §3「Pass 2 不對稱實作 YAGNI」精神,Grading 也先 baseline)。若日後遇 G1/G2 retry x2 都 fail 但 transcription 結構部分完整(類似 §8.18 動機),再評估加 fallback。**但 baseline 不加**。

---

## 5. Normalize 規則(從最小開始)

**設計鎖點**(對齊 web Claude spec §2.3「從最小開始」):normalize 不該過度,**寧可 flag ambiguous_match 也不要過度 normalize 變成意外 correct**(對齊 §0.3 非對稱保守)。

### 5.1 Baseline 3 條 + checkbox + 1 例外(v0.3 加 #4 + ambiguous fallthrough)

| # | 規則 | 範例 | 例外 |
|---|---|---|---|
| 1 | trim leading + trailing whitespace | `" 7 "` → `"7"` | 無 |
| 2 | 全形 → 半形(數字 + 標點)| `"７"` → `"7"`;`"，"` → `","` | 中文 / 注音不轉(本來就半形不適用) |
| 3 | 整數型 leading zero 去除 | `"05"` → `"5"`;`"007"` → `"7"` | **金額型不去**(第一輪保守:若 expected 不含 leading zero 才去 student;若 expected 有則保留)|
| **4 (NEW v0.3, F1 = 1c)** | **checkbox 學生標記 → 標準 state** | `"○"` / `"〇"`(U+3007)→ `'checked'`;全形 `"×"` / `"╳"` → `'unchecked'`(對齊台灣國小 ○=對 / ×=錯 慣例) | mapping 表外的 raw → **ambiguous fallthrough 改 `verdict='needs_human'`,**不**判 incorrect**(對齊 §0.3 v0.3 false negative 防護 — Phase J 跨 3 stu 11/24 = 45.8% Q3 false negative 從這個 fallthrough 漏出來) |
| (不做) | 加更多 alias(`對/錯`、`正/反`)| Phase J Finding A 拍板只加 ○/× 最小集 | F1 否決 1b 大涵蓋擴張(surface area 太大) |
| (不做) | 大小寫統一 | 第一輪不做(英文題暫不在 s2 樣本) | — |
| (不做) | 標點符號去除 | 第一輪不做(可能改變語意) | — |
| (不做) | 同義詞展開 | 第一輪不做(交給 Pass 2 `acceptable` 處理) | — |

**v0.3 修法**(對齊 Phase J Finding A + F1=1c):`server/lib/pass4-grader.js:82-99` 的 `compareCheckbox`:
```js
// v0.3 ALIAS 集
const CHECKED_ALIASES = ['checked', '✓', 'v', 'yes', 'y', '已勾', '○', '〇'];
const UNCHECKED_ALIASES = ['unchecked', '✗', 'x', 'no', 'n', '未勾', '×', '╳'];

function compareCheckbox(expected, studentRaw) {
  const normStu = String(studentRaw || '').trim().toLowerCase();
  let studentState;
  if (CHECKED_ALIASES.map(a => a.toLowerCase()).includes(normStu)) studentState = 'checked';
  else if (UNCHECKED_ALIASES.map(a => a.toLowerCase()).includes(normStu)) studentState = 'unchecked';
  else {
    // v0.3 F1=1c: ambiguous fallthrough 改 needs_human, 不 incorrect
    return { matched: 'needs_human', notes: `checkbox: ambiguous state from raw='${studentRaw}' (not in alias set)`, reason: 'ambiguous_match' };
  }
  if (studentState === expected.expected) return { matched: 'correct', notes: `checkbox: ${studentState} == expected ${expected.expected}` };
  return { matched: 'incorrect', notes: `checkbox: ${studentState} != expected ${expected.expected}` };
}
```

### 5.2 normalize 不確定 → ambiguous_match

若同一個 student_raw 經不同 normalize 順序得不同結果(理論不該發生,但實作上若加更多規則可能),或 normalize 後仍跟 expected 「字面不等但意義可能等」(如 student_raw="星期四" 但 expected.value="週四" 而 acceptable.values 沒列):
- `verdict = 'needs_human'`
- `flag reason = 'ambiguous_match'`
- `detail` 寫 normalize 過程

### 5.3 需要加 normalize 規則 → 改 Pass 2 acceptable 優先

對齊 web Claude spec §4.3「重點是看 normalize 規則缺哪條、Pass 2 的 acceptable 是否該補變體」:

- 若發現「星期四 / 週四 / 四」這類同義變體 → **加進 Pass 2 acceptable.values**(改 Pass 2 prompt 範例 + 重跑 Pass 2),**不**改 normalize
- 若發現「全形數字」「尾零」這類純格式變體 → 改 normalize
- **分界線**:語意層 → Pass 2;格式層 → normalize

---

## 6. Driver + Route 介面

### 6.1 Driver cmd

新加進 `scripts/diagnostics/run_sprint_b_b1_day3.mjs` main dispatch(對齊 line 556-566):

```bash
node scripts/diagnostics/run_sprint_b_b1_day3.mjs grade \
  --student-page1=<path> \
  --student-page2=<path> \
  --blueprint-id=<id> \
  --student-id=<id> \
  [--pass1-json=<path>] \
  [--pass2-json=<path>] \
  [--no-db]
```

實作:加 `async function runGrade(args)` 內含(**所有 step 3+ 邏輯呼叫 §6.3 共用 module,driver 是 thin wrapper**):
1. read pass1-json + pass2-json(若 `--no-db`),或從 DB 讀
2. **precondition**:呼叫 `hasFullC1cEndorsement(pass1Structure)`(v0.7.1 helper)— 若 false → exit 2(blueprint 不可靠,別 cascade;對齊 v0.2 lock-point #3 caveat:v0.1 只覆蓋 s2 已人工核可)
3. stitch + compress student page1 + page2(沿用 `compressImage` + `stitchTwoPagesVertically`)
4. 組 `pos_list` JSON(剝掉 expected;對齊 §0.2 防偏誤)
5. `runWithRetry({ callApi: callPass4API, validate: validatePass4Transcription, passName: 'pass_4_grading_transcription', promptVersion: PASS4_PROMPT_VERSION, blueprintId, model: PASS4_MODEL_CONFIG.model })`
6. 若 transcription success → 呼 **`gradeWithBlueprint(transcription, pass1, pass2)`(共用 module)** → grading_result
7. 對 grading_result 跑 **G4/G5/G6b code-side sanity**(throw on fail,錯=bug;對齊 user 拍板 A)
8. write `logs/sprint-b-b1-grade-output-{blueprint_id}-{student_id}.json`
9. flag store: **`transformGradingFlags(grading_result, blueprint_id, student_id)` + `appendGradingFlagsToFile(gradingFlagFilePath(...))`(共用 module,獨立 schema,不沾 flag-store.js)**
10. 摘要報(per 大題 + 總分 + needs_human 數 + cost)

### 6.2 Route(**v0.2 lock-point #C 改 — 不做 route,driver-only baseline**)

對齊 user 拍板 C「driver-only + 核心抽共用 module」:**v0.1 規劃的 `POST /api/sprint-b/grade` route 不實作**,留 v0.2+ / UI 階段。

理由(對齊 web Claude spec §1「不建 UI、不建 B2 掃描工作流」+ YAGNI):
- 第一輪 driver-first 測 s2 3 張學生卷,**沒有 client 需要 route**
- v0.7.1 經驗:route + driver 對稱是因為**兩者都會被跑**;Grading v0.1 只跑 driver,route 加了沒人用
- UI / B2 接駁時再加 route(到時 schema 可能要調,先加會白做)

### 6.3 共用 module 設計(**v0.2 lock-point #C 改 — 核心抽 module**)

為了**讓未來加 route 時不重寫**,把 driver 內 grading 核心邏輯抽進共用 module:

```
server/lib/
├── pass4-grading-prompt.js     # PASS4_PROMPT_VERSION + PASS4_MODEL_CONFIG + callPass4API()
├── pass4-grading-validate.js   # validatePass4Transcription() + PASS4_*_FLAG_REASON_SET + PASS4_MISMATCH_KEYWORDS + PASS4_HEDGE_KEYWORDS
├── pass4-grader.js              # gradeWithBlueprint(transcription, pass1, pass2) → grading_result
│                                # (Step 1 per-pos compare + Step 1.5 G9 hedge + Step 1.6 sorting cascade + Step 2 per-sub_q aggregate + normalize)
├── grading-flag-store.js       # transformGradingFlags + gradingFlagFilePath + appendGradingFlagsToFile
└── pass2-remap-helper.js       # v0.3 NEW (F5=5b semi-auto + 2 guards): buildHybridPass2Candidate(pass1V07, pass2V05Old) → { remaps[], blockers[] } + interactive CLI confirm
```

**v0.3 新加 `pass2-remap-helper.js`**(對齊 F5 = 5b semi-auto + 兩 guard,Phase J A2 hybrid 經驗的 spec 化):

```js
// server/lib/pass2-remap-helper.js
// F5 機制 (5b semi-auto): code 用相似度找候選 → user 逐筆 CLI yes/no 確認

/**
 * Guard 1: 語意 1:1 配對檢查(結構分歧 → 拒絕 remap)
 * 試把 v0.7 vs v0.5 每個 sub_q + 每個 pos 按語意 / 內容配對:
 *   - 全部 1:1 對上 (僅 id / 順序換, 如 v0.5 'Q1-2 明天' = v0.7 'Q1-3 明天') → 出候選給 user 確認
 *   - 任一不行 → 拒絕報錯(任一情況皆 Guard 1 fail):
 *     a. 某版多一個 sub_q / pos 對方沒有
 *     b. 配對到的 sub_q 內 pos 數不同
 *     c. 只能跨 big_q 才配得上(跨 big_q = 結構分歧)
 *
 * Guard 2: hybrid 縫好後仍需過「人工核可 expected」(任何 blueprint 上場前都該過的)
 *   - per-remap CLI 確認(5b 機制)= 確認「結構對齊」(Q1-2-a 該對到 Q1-3-a)
 *   - Guard 2 = 確認「縫好的 hybrid 每個 expected 都對」(人工核 expected 值)
 *   - 兩件不同的核可, helper 不能繞過 Guard 2
 */
export function buildHybridPass2Candidate(pass1V07, pass2V05Old) {
  // 1. Pair-up v0.7 sub_q / pos 跟 v0.5 sub_q / pos by label similarity + content
  //    (similarity 只用來「找候選」, 絕不 auto apply)
  // 2. Guard 1 check: any unpaired / size-mismatch / cross-big_q → return { error: 'structure_divergence', blockers: [...] }
  // 3. Return { proposed_remaps: [{ from: 'Q1-2-a', to: 'Q1-3-a', sub_q_label: '明天', confidence: 0.95 }, ...], blockers: [] }
  // 4. caller (driver / 一次性 script) 對每個 proposed remap → CLI prompt user yes/no
  // 5. 全 yes → 產 hybrid Pass 2 JSON, 寫 audit note (記 remap list + Guard 2 reminder)
  // 6. 任一 no → 拒絕產 hybrid + 列出 blockers
}

// 明確不做(對齊 F5 原本否決的 5a):
// - label 相似度只當「幫 code 找候選給 user 看」, 絕不能用相似度自動套用 + audit
// - 相似度當建議可以, 當權威不行 — auto remap 錯了 = blueprint 靜默 misalign, 全盤錯分
```

**搭配 helper 的人工流程**(Sprint C 樣本擴充必走;對齊 F7):
1. 跑 `node scripts/diagnostics/build_hybrid_pass2.mjs --pass1-json=... --pass2-old=...`
2. helper 印「Guard 1 OK」+ 候選 remap list
3. user 逐筆 CLI yes/no
4. helper 寫 `logs/sprint-b-b1-day3-pass2-output-{blueprint_id}.vNN-hybrid.json` + audit summary
5. **Guard 2**:user 對 hybrid Pass 2 expected 每個 pos 人工核可(類似 Pass 2 v05-final round 1 finalized 流程)— **不能跳**
6. 雙閘門(`hasFullC1cEndorsement=true` AND Guard 2 完成)→ 進 Phase J 跑 grade

`gradeWithBlueprint(transcription, pass1, pass2): GradingResult` 為純函式 — 同樣 input 必同樣 output(對齊 deterministic 設計)。未來 route handler 就是:
```js
// (留 v0.2+ / UI 階段;v0.1 不實作)
app.post('/api/sprint-b/grade', upload.fields(...), async (req, res) => {
  // 1) 同 driver: stitch + compress + read pass1/pass2 + hasFullC1cEndorsement precondition
  // 2) runWithRetry → transcription
  // 3) gradeWithBlueprint(transcription, pass1, pass2)  ← 共用 module
  // 4) transformGradingFlags → appendGradingFlagsToFile  ← 共用 module
  // 5) return JSON
})
```

→ driver 跟 route 共用 step 3-4,差別只在 step 1 input 來源(driver=檔案路徑,route=multer)。**v0.1 只做 driver,但邏輯架構讓 route 是 30 行 wrapper 即可**。

---

## 7. 樣本範圍 + 驗收門檻

### 7.1 樣本(對齊 user 拍板 + v0.2 lock-point #3 caveat)

- **第一輪**:**s2 only**(對齊 web Claude spec §1「乾淨穩」+ §6「批改品質被 blueprint 品質鎖死」)
- **學生卷**:3 張(對齊 user 拍板「3 張 minimal」)
- **cost 預估**:3 張 × ~NT$3-6 = NT$9-18;累計 ~TWD 54-63 / NT$200 gate (~27-32%)
- **手動拍**:user 拿 s2 卷給 3 個學生(或 user 自己模擬填 3 份)拍照

#### v0.3 caveat 改 — 雙閘門「同一份 blueprint 文件」(對齊 lock-point 修)

**v0.1 caveat 缺口**(Phase J pre-flight 發現):v0.1 caveat 寫「`hasFullC1cEndorsement=true` AND blueprint 已人工核可」,但**沒明文要求兩閘門必須鎖在同一份 blueprint 文件上**。實際 s2 是 Pass 1 v0.7 過 C1c + Pass 1 v0.5 過人工核可 — 兩條不同 Pass 1 結構各自過一閘,**配對後 pos_id 對不上**(Q1 拆 3 vs 2 sub_q,user A2 hybrid remap 解決)。

**v0.3 改寫雙閘門定義**:**「同一份 blueprint 文件」過下列兩閘**:
1. **程式化閘門**:`hasFullC1cEndorsement(pass1Structure) === true`
2. **人工閘門**:該 Pass 1 結構配對的 Pass 2 expected map 已**人工核可**(對齊 SPRINT_B_DAY3_RESULTS.md round 1 finalized 流程;不接受跨版本 Pass 1 / Pass 2 配對)

**承認 s2 是 hybrid**(對齊 lock-point 修紀錄):
- s2 v0.3 用的 Pass 2 是 `logs/sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v07-hybrid.json` — **由 v05-final(人工核可)的 `Q1-2-a/b` 兩個 pos_id remap 到 v0.7 結構的 `Q1-3-a/b`(對齊 明天 panel 語意)**
- hybrid 跑過 Phase J n=3 全綠(轉錄準確度 94.44% / 批改準確度 baseline 81.94% / post-fix 97.22%)
- ✅ **2026-06-05 Phase H Guard 2 補完**:user 對 s2 v07-hybrid 24/24 expected 做 round 2 finalized 人工核可(evidence:`logs/sprint-b-b1-grade-s2-guard2-expected-review.filled.md` + hybrid JSON `extraction_notes.guard2_*` audit fields + `double_gated_at: '2026-06-05'`);24/24 全 `o` approve, 0 reject, 0 unsure;**s2 v07-hybrid 雙閘門正式完成**(Gate 1 程式化 `hasFullC1cEndorsement=true` ✅ + Gate 2 人工核可 ✅);詳 PROJECT_HISTORY §14 2026-06-05 Phase H 條目
- **任何 hybrid blueprint 進 Grading 前必須走 Guard 2 流程**(此處 s2 為先例,Sprint C 擴 sample 沿用相同 SOP)

**其他樣本**:
- 第 38 回:有月曆圈(`type='unknown'`)+ Pass 2 v0.7-aligned 沒跑;**Sprint C 樣本擴充先過 §6.3 helper 流程 + 人工核可 Pass 2 expected 才接 Grading**(F7)
- s3:Pass 1 v0.7 raw 結構仍飄(對齊 `SPRINT_B_B1_PROMPT_DRAFT.md` §8.17),v0.7.1 沒救回(`60e6cc3` 後 Phase G 沒觸發 fallback);**s3 暫不接 Grading,等 blueprint 穩**(F7)
- **Sprint C 樣本擴充順序(F7)**:先 v0.3 code 落地 → 再擴 sample(s3 等 blueprint 穩 / paper-38 過 §6.3 流程)

### 7.2 驗收指標(對齊 web Claude §4.2 兩層分開;**v0.3 改 formula = set-builder unambiguous,F6**)

**4 個第一級指標必並列**(對齊 B1 §3.5 v0.5 「防自欺」紀律)。

**v0.3 修法**(從 Phase J 教訓 4 抽):v0.2 公式 `correct_verdict / total_pos` 字面歧義 — Code Claude 第一次寫 GRADE_RESULTS.md §1 算成 「code 判 correct 比率」 27/72=37.5%,實際 spec 意思應該是「code verdict 跟 ground truth verdict 一致率」 81.94%。**v0.3 用 set-builder formula 消歧義**:

| 指標 | 定義 | Formula (set-builder, unambiguous) |
|---|---|---|
| **1. 轉錄準確度** | AI 讀的 student_raw 跟學生實際寫的字相等 / 總 pos | `|{ pos ∈ Pos : AI.student_raw(pos) == GT.real_raw(pos) }| / |Pos|` |
| **2. 批改準確度** | code 算出的 verdict 跟 ground truth verdict 一致 / 總 pos(**不是「code 判 correct 比率」**) | `|{ pos ∈ Pos : code.verdict(pos) == GT.verdict(pos) }| / |Pos|` |
| **3. needs_human 率** | code 算 verdict=needs_human / 總 pos | `|{ pos ∈ Pos : code.verdict(pos) == 'needs_human' }| / |Pos|` |
| **4. cost + 人工分鐘** | API + 人工複核分鐘 | `cost = Σ cost_TWD(paper) / |Papers|`;`human_minutes = Σ minutes(paper) / |Papers|` |

**附 spec 註**:
- 「批改準確度」分母 = 「總 pos(72 in Phase J)」**不**扣 needs_human,**也不**扣 transcription 錯。意思是 code 的 final verdict(含旁路 / G9 cascade / sorting cascade 後)跟 ground truth(真實 raw + endorsed expected + post-Finding-A-fix comparator)一致率。
- ground truth verdict 怎麼算?用 user 人工核 transcription raw + Pass 2 endorsed expected + **spec §5.1 + §2.3 描述的 comparator(含 post-Finding-A-fix ○/× normalize)** 自動 derive。流程:`real_verdict = compareBy(expected.mode, GT.real_raw, expected)`(對齊 GRADE_RESULTS.md §8 中 user 已確認的 13 mismatch derivation)。
- false positive(code 判 correct + GT 判 incorrect)跟 false negative(code 判 incorrect + GT 判 correct)都算 mismatch,公式都算 numerator 1 個。但**分開報** false positive / false negative 數量,**對齊 §0.3 v0.3 深層精神**(false positive 更危險,單獨報數)。

**為何兩層分開**(對齊 web Claude §4.2):
- 錯在「AI 讀錯」(轉錄不準)→ 改 prompt / 加更多 sample
- 錯在「code 比錯」(normalize 規則 / Pass 2 acceptable 缺變體)→ 改 normalize 規則 / 補 Pass 2 acceptable
- 兩層**分開報才知道改哪邊**

### 7.3 門檻原則(對齊 web Claude §4.3)

- 第一輪**先看 baseline,不預設一定要 X%**
- 重點是看「哪些 pos 錯、錯在轉錄還是比對、normalize 規則缺哪條、Pass 2 的 acceptable 是否該補變體」
- 跑前報 cost 等 user 採;不寫 DB;不 push origin/main

### 7.4 失敗 case 處理(對齊 v0.7.1 學到 API 非決定性;**v0.3 加 G8 mismatch case = F3**)

- **G1/G2 transcription pos 對齊 fail x2**:exit 2 + 報 attempts;**不**做 v0.7.1-style caller fallback(對齊 §4.4)
- **AI 圖讀不清整張 (ai_error 'BLUR')**:exit 2,不 retry
- **comparator throw**(G4/G5/G6b):exit 1 + dump grading result + stack trace(這是 bug,該修)
- **v0.3 NEW: G8 student_paper_mismatch_suspected**(F3 = tight keyword + exit-not-retry + exit 帶解釋):driver 收到 validator return `{ kind: 'student_paper_mismatch_suspected', message: ... }` → **exit 1 不 retry**(對齊 §0.3 v0.3 非對稱保守;偵測到語意層 mismatch retry 也沒用 — AI 仍會 fit pos_id 到實際圖片);exit message 必含:
  - 偵測到的 self_check_notes 摘錄(前 200 chars)
  - 觸發的 keyword 集(讓 user 知道哪個字觸發)
  - 提示 user「請確認 student paper 確實對應 blueprint_id `{blueprint_id}`,若是請手動 review 或重新提供照片」
  - 從 Phase J pre-flight mismatch story 抽:user 上傳 paper-38 student 卷給 s2 blueprint,AI self_check_notes 寫「圖片內容為第 38 回 ... 與 pos_list 不符」,但 G1-G6a 全過 → user 失 TWD 3.06;G8 應該攔下這種 case

---

## 8. 拍板紀錄

### 8.1 2026-06-04 web Claude → Code Claude handoff

web Claude 寫 Grading Pass spec draft(高層意圖 spec)。Code Claude:
- 對照既有 code(`pass1-*.js` / `pass2-*.js` / `flag-store.js` / `run-logger.js` / driver)填 placeholder
- 識別 4 個 fork 點,問 user 拍板
- 寫本 v0.1 spec doc(把 placeholder 全填上,進可實作)

### 8.2 2026-06-04 user 拍板(對齊本檔 §1 + §6 + §7 鎖點)

| # | 拍板內容 | 落地段落 |
|---|---|---|
| 1 | **Sub-sprint 名稱:B1-Grade**(B1 主線下游消費者,不擠 Sprint C / 不動 KICKOFF B2/B3 編號)| 本檔 header + 命名 |
| 2 | **學生卷 input:同 blueprint 兩頁**(page1 + page2,對齊 Pass 1 multer fields 慣例,prefix `student_`)| §6.2 route + §6.1 driver |
| 3 | **先寫 spec doc,再進 implementation**(對齊 v0.5 / v0.7 spec review iteration pattern;**不**直接 jump phase plan)| 本檔本身 |
| 4 | **第一輪 regression 3 張學生卷**(~NT$9-18 cost;累計 ~30% gate)| §7.1 |

### 8.3 留 Phase B+ 設計(本 v0.1 暫不鎖)

- **per_unit_type='小題'** 多 pos 的 partial credit:第一輪均分 baseline,觀察人工複核怎麼判再 v0.2
- **checkbox mode** 細節:Pass 2 schema 預留但目前樣本沒 checkbox,等真實樣本出來再 v0.2
- **prompt cache**:第一輪不用;若 scale 到多份學生卷 vs 同份 blueprint,v0.2 評估
- **DB schema**(`gradings` table):第一輪 `--no-db`;若 UI 接 route 要持久化,v0.3 設計
- **fallback path**(v0.7.1-style caller fallback):baseline 不加,觀察 G1/G2 fail rate 再 v0.2 評估
- **partial credit**:baseline 二元 correct/incorrect;v0.2+

### 8.5 v0.1 → v0.2 web Claude review 拍板(2026-06-04)

對應 v0.1 ship 給 web Claude 的 5 個拍板 + 4 個 lock-point 修改。

| # | 拍板內容 | v0.2 落地 |
|---|---|---|
| A | **G4/G5/G6b code 端 throw 不 retry**(code self-validate retry 無意義)| §4.1 維持 v0.1 設計(throw) |
| B | **GRADING_FLAG_REASON_SET 分 2 set**(transcription 5 / comparator 7)| §4.2;comparator set 加 `sub_q_mixed_verdict`(對應 lock-point #6) |
| C | **driver-only baseline + 核心抽共用 module**(route 留 UI 階段)| §6.2 刪 route 實作 + §6.3 新加共用 module 架構(`pass4-grader.js` / `grading-flag-store.js`)|
| D | **`per_unit_type='小題'` 混合才 needs_human**(revert 均分)| §2.3 Step 2 改 sub_q-level binary aggregate;混合 (correct + incorrect/blank) → needs_human(對齊非對稱保守)|
| E | **flag store 獨立 schema**(不擴 11 keys)| §3.3 完全重寫:新檔 `grading-flag-store.js` + 獨立 13 keys schema(含 `grading_flag_id` / `student_id` / `upstream_pass2_reason`)|

**Lock-point 同期修**:
- **#3 加 v0.1 caveat**:`hasFullC1cEndorsement` 是程式化必要不充分;v0.1 雙閘門限定 s2 only(§7.1 caveat 段)
- **#4 改獨立 schema**:對齊 E,新建 `grading-flag-store.js` 不擴 `flag-store.js`(§3.3)
- **#5 帶原 reason**:`expected_missing` 時 grading flag 的 `upstream_pass2_reason` 欄帶 Pass 2 原 flag reason(§3.3 schema + §2.3 入口邏輯)
- **#6 revert 均分**:刪 v0.1 「baseline 均分到每 pos」,改 D 規則(§2.3 Step 2 表 + §3.2 schema 加 `grading_sub_q[]`)

**其餘 v0.1 鎖點(#1 / #2 / #7 / #8 / #9 / #10)照收不動**。

### 8.6 v0.2 → v0.3 web Claude review 拍板(2026-06-05;Phase J n=3 跑完後)

對應 Phase J n=3 regression + ground truth review surface 的 6 個 finding,Code Claude 寫 handoff(`docs/SPRINT_B_B1_GRADE_V0_3_HANDOFF.md` 488 行),web Claude review 拍 **7 forks + 1 lock-point 修**。

| # | Fork | 拍板 | v0.3 落地 |
|---|---|---|---|
| F1 | Finding A normalize ○/× 修法 | **1c**:加最小 ○/× alias + ambiguous fallthrough 改 `needs_human`(不判 incorrect)| §5.1 #4 + compareCheckbox 改寫 |
| F2 | Finding E false positive 修法 | **主修 = 排序題結構性 needs_human(3b)+ 3a + 3c 輔助**:Step 1.6 sorting sub_q 偵測 + 整 sub_q cascade + Pass 4 prompt 紀律(3a) + G9 hedge keyword validator(3c)| §0.3 v0.3 深層精神 + §2.2 v0.3 保守度紀律 + §2.3 Step 1.5 G9 + Step 1.6 sorting cascade + §4.1 G9 + §4.2 `sorting_high_risk_swap` + `transcription_uncertain` |
| F3 | Finding G8 偵測 | **tight keyword 集 + exit-not-retry + exit 帶解釋**(不重試,因 retry 沒用 — AI 仍 fit pos_id 到實際圖片)| §4.1 G8 + §4.3 G8 kind + §4.2 `student_paper_mismatch_suspected` + §7.4 v0.3 mismatch case |
| F4 | AI 保守度 | **只做 4a(prompt 紀律)**,不引 confidence score(可靠度未驗,慎重)| §2.2 v0.3 保守度紀律段 |
| F5 | Pass 2 v0.5 → v0.7 remap helper | **5b semi-auto + 兩 guard**:(code 用相似度找候選 → user 逐筆 CLI yes/no 確認 = 5b 機制) + Guard 1 語意 1:1 配對失敗 → 拒絕 remap(任一 sub_q/pos 對不上、配對 sub_q 內 pos 數不同、跨 big_q → fail)+ Guard 2 hybrid 縫好仍要過人工核可 expected;明確不做:用相似度自動套用(相似度只當「找候選」幫手不當權威)| §6.3 NEW `pass2-remap-helper.js` + Guard 1 + Guard 2 設計 + §7.1 v0.3 caveat 「同一份 blueprint 文件」 |
| F6 | metric formula wording 修不歧義 | **set-builder formula 重定義四指標**(對齊 Phase J 教訓 4:`correct_verdict / total_pos` 字面歧義,Code Claude 第一次寫 GRADE_RESULTS.md 算錯成 37.5%)| §7.2 set-builder formula 四條 + 註 |
| F7 | Sprint C 樣本擴充順序 | **先 v0.3 code 落地 → 再擴 sample**;s3 等 blueprint 穩(Pass 1 v0.7 raw 結構好但 driver 沒落地 v0.7.1 fallback;Pass 2 v0.7-aligned 沒跑)| §7.1 v0.3 caveat 「其他樣本」段 + §9 Phase plan v0.3 順序 |

**Lock-point 修(2026-06-05 web Claude review 抓 + user 拍)**:
- **§7.1 caveat 改「同一份 blueprint 文件過雙閘 + 承認 s2 是 hybrid」** — v0.1 caveat 缺口(Phase J pre-flight surface):v0.1 沒明文要求兩閘門必須鎖在同一份 blueprint。實際 s2 是兩條不同 Pass 1 結構各自過一閘(Pass 1 v0.7 過 C1c / Pass 1 v0.5 過人工核),pos_id 對不上 → user A2 hybrid 解決。v0.3 明文「同一份 blueprint 過兩閘」+ 承認 s2 v07-hybrid 還沒過 Guard 2(v07-hybrid expected 人工核 round 2 finalized 沒跑;v0.3 Phase B+ 補上)。

**v0.3 spec edit 路徑**:`SPRINT_B_B1_GRADE_DRAFT.md` v0.2 → v0.3(不開新檔)。改 §0.3 / §2.2 / §2.3 / §3.2 / §4.1 / §4.2 / §4.3 / §5.1 / §6.3 / §7.1 / §7.2 / §7.4 / §8.6(本段)/ §9 Phase plan / header / footer。

### 8.4 嚴守邊界(對齊 web Claude §1 + Sprint B 既有禁區)

- ❌ 不碰 §11 禁區(grading-prompt.js v1 / Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`)
- ❌ 不改 Pass 1 / Pass 2 prompt 或 validate
- ❌ 不建 UI(driver / route 介面足夠;UI 留 sprint B1-Grade 後續或新 sprint)
- ❌ 不建 B2 掃描工作流(對齊 KICKOFF B2 為獨立 sub-sprint)
- ❌ 不批改圖標記題 pos(留 Sprint C)
- ❌ 不擴 baseline_tests / 不動 Sprint A v2 schema
- ❌ 不 push origin/main(commit on `sprint-b/day5-end` backup branch)

### 8.9 2026-06-27 matching pipeline §10 第 8 步 — code-only Layer 1 regression(零 API)

對應 `docs/SPEC_matching_pipeline.md` §10 第 8 步 + §6 Layer 1 「硬性通過條件:所有非 matching pos 內容零變動」。

**範圍說明**:SPEC §10 第 8 步 full version 是 R01-R28 自動 diff 舊 vs 新 R*.json,**需要 API 重跑** Pass 1/2 才能產生「新 R*.json」。本 commit 只做**code-only 子集** — 證明 matching pipeline 的 code-side 改動(validator additive Set extends + Pass 2 C4 新 matching 分支 + Pass 4 grader 新分支)對既有 R01-R28 非 matching 樣本零影響;**真實的 prompt 端 Layer 1 dry-run 留 §10 第 7 步等 cost gate 後一起跑**。

#### 為什麼 code-only Layer 1 足夠證明 additive 性質

matching pipeline 改動的本質是 **additive**:
- Set extends 只接受更多值,**不可能讓 previously-valid 變成 invalid**
- Pass 2 C4 新 matching 分支只在 `expected.mode='matching'` 時觸發,既有 mode='exact/acceptable/checkbox' 不會走進去
- Pass 4 grader 新 compareMatching + gradePos 旁路 3 升級只在 `kind='match_from'` 時觸發

R01-R42 全是 v0.8 前 sample,**zero matching content**(無 type='matching' / kind='match_from' / mode='matching' / reason='matching_ambiguous'),所以新 code 對它們的行為跟舊 code 完全相同 — 這是 by construction 的零回歸保證,不需要 API 重跑驗證。

#### 結果(2026-06-27)

**`scripts/diagnostics/regress_v04_validators.mjs`(gitignored)** 跑 42 個 R*.json:

```
Seen Pass 1 types:    circle_choice, fill_blank, fill_then_check, fill_with_printed_hint, unknown
Seen Pass 1 kinds:    checkbox, number
Seen Pass 2 modes:    acceptable, checkbox, exact
Seen Pass 2 reasons:  ambiguous, blank, illegible, missing_from_answer_key, other

✓ R01-R42 全是非 matching 樣本(no matching/match_from/matching_ambiguous)

Pass 1 validate: 27/42 PASS
Pass 2 validate: 9/42 PASS

Failure 分組 by kind:
  alignment_count_inconsistent: 33 (既有 baseline,跟 matching 無關)
  self_check_inconsistent:      15 (既有 baseline,跟 matching 無關)

✅ ZERO REGRESSION on matching-affectable kinds:
   0 個 fail 屬 type_invalid / kind_invalid / expected_mode_invalid /
   expected_payload_inconsistent / flagged_reason_invalid
```

**解讀**:
- **0 個 matching-affectable failures** — 證明 Set extends 沒讓任何 previously-valid 樣本變成 invalid
- 48 個 baseline failures(self_check_inconsistent + alignment_count_inconsistent)屬 C1/C7 既有範疇 — v0.8 起就這樣,原 runtime 走 canonicalize/retry 處理(不在這個 raw validate 路徑)
- R01-R42 collected types/kinds/modes/reasons 全在 v0.8 既有集合內,**確認 sample 是 pre-matching baseline**

#### 動了什麼

- **`scripts/diagnostics/regress_v04_validators.mjs`(gitignored)**:新 ~120 行 regression script,讀 `output/KH_G1S2_MA_PL/R*.json` 跑新 validator + 按 kind 分組分析
- **本 doc §8.9**(本段)

#### 不涵蓋(留後續步驟)

- **Pass 4 grader code-only regression**:嘗試過 `regress_v04_pass4_grader.mjs` 重跑現有 s2/paper-38 grading 樣本,但卡 `hasFullC1cEndorsement` precondition(v0.3 後加,既有 s2/paper-38 blueprint 不過此閘 — 原 v0.3 grading 走特殊路徑);腳本已刪。grader 端零回歸由「matching 新分支只在 mode/kind 是 matching 時觸發」by construction 保證
- **prompt-side Layer 1**:R01-R28 真實重跑 + diff 留 §10 第 7 步 R13 dry-run 完後一併跑(cost gate)
- **R06/R14 硬性失敗條件**(SPEC §6:「任何一般題被改判成 matching = 回歸」):需要 API 重跑才能驗,留下一步

#### 範圍邊界

- ❌ 不動 Pass 1/2/3/4 code 或 validator(零 code 改動;只動 1 個 gitignored script + 本 doc)
- ❌ 不動 §10 第 3-6 步 commits(140f903 / cd02e77 / 5e2f491 / 4a35699 / 3c88efe)
- ❌ 零 API
- ❌ 不 push origin/main
- script 是 gitignored → 本 commit 唯一 deliverable = SPRINT_B_B1_GRADE_DRAFT.md §8.9 + footer

---

### 8.8 2026-06-27 matching pipeline §10 第 6 步 — 合成 fixture 完成(零 API)

對應 `docs/SPEC_matching_pipeline.md` §10 第 6 步「合成 fixture:比對邏輯回歸 / 單元測試(零 API 成本)」。

**位置**:fixture 加在既有 `scripts/diagnostics/smoke_sprint_b_b1.mjs` 內 `testV04Matching()` 函式(同 v0.3 Phase G 模式 — smoke 是 gitignored,本 commit 只更新本 doc 紀錄通過摘要)。

**通過摘要(2026-06-27)**:
- **PASS 277 / FAIL 0**(完整 smoke 套件;v0.4 新增 ~37 個 test cases)
- 同時修正既有 stale test:`testPass1` C5 case 原用 `type='matching'` 觸發 type_invalid,v0.9 起 matching 已為合法 type,改用 `'this_type_does_not_exist'`
- 同時更新既有 stale constants 期望值:
  * `PASS1_TYPE_SET`:5 → 6(加 matching)
  * 加 `PASS1_KIND_SET` 含 3 種(含 match_from)
  * `PASS2_EXPECTED_MODE_SET`:3 → 4(加 matching)
  * `PASS2_FLAG_REASON_SET`:6 → 7(加 matching_ambiguous)
  * `PASS4_COMPARATOR_FLAG_REASON_SET`:9 → 10(加 matching_line_ambiguous)

#### `testV04Matching()` 涵蓋的 6 個區段

| 區段 | 涵蓋 | 測案數 |
|---|---|---|
| **A. Pass 2 validate matching mode** | A1 happy 一對一 / A2 多對 targets edge / A3 缺 target+targets / A4 同時填 target+targets / A5 matching↔match_from 強對應(mode=matching + kind=number → reject)/ A6 matching_ambiguous reason 合法 | 6 |
| **B. Pass 4 grader compareMatching** | B1 全 correct + total 100 + comparator_path / B2 全 incorrect / B3 trim 前後空白 → correct / B4 多對 targets → needs_human + ambiguous_match | 8 |
| **C. Pass 4 gradePos match_from null upgrade** | C1 illegible → 升級成 matching_line_ambiguous + needs_human / C2 blank → 維持 blank(對齊 (D) 未作答)/ C3 other → 升級成 matching_line_ambiguous / C4 對比:非 match_from kind=number + illegible → 維持 illegible 不升級 | 6 |
| **D. buildPosListFromPass1 matching 附 right_options + left_item** | D1 matching pos kind=match_from + left_item + right_options 存在 + 第 1 個 label='A' / D2 非 matching pos 不附 left_item / right_options | 7 |
| **E. 混合 matching + non-matching 整合 end-to-end** | E0 混合 Pass 2 validate 過 / E1 matching correct / E2 matching incorrect / E3 matching null+illegible → matching_line_ambiguous / E4 exact correct / E5 total=60 + needs_human_count=1 | 8 |
| **F. gradePos mode=matching ↔ kind sanity** | F1 mode=matching 但 kind=number → needs_human + expected_missing(Pass 2 validate 已擋,此處 gradePos 兜底)| 2 |
| **總計** | | **~37 新 case** |

#### 為什麼這個 fixture 足夠(對齊 SPEC §6 + §10)

- **Comparator 邏輯**:compareMatching 兩條路徑(一對一 target equality / 多對 targets needs_human)+ trim normalize + matching↔match_from 強對應 sanity 全覆蓋
- **gradePos 旁路 3 升級邏輯**:illegible/other → matching_line_ambiguous;blank → 維持 blank;非 match_from → 不升級;四種主要分支全覆蓋
- **Pass 2 validator C4 matching 分支**:六種 matching mode 變體(happy / 多對 / 缺/兩者皆有 / 強對應 / null+reason)全覆蓋
- **buildPosListFromPass1 forwarding**:matching 附 / 非 matching 不附,兩個對比都驗
- **Integration**:E 段驗整管線 — Pass 2 validate → gradeWithBlueprint → grading_pos verdict + reason + aggregate points + needs_human_count
- **零 API 成本**(對齊 SPEC §10 第 6 步要求 + SPEC §7 成本閘:本步驟 0 元)
- **不涵蓋**:VLM 真實感知行為(留 §10 第 7 步 R13 dry-run);Pass 1 真實 matching 辨識(留 §10 第 7-9 步)

#### 動了什麼

- **`scripts/diagnostics/smoke_sprint_b_b1.mjs`(gitignored)**:
  - 加 `mkMatchingBlueprint()` helper + `testV04Matching()` 函式(~330 行)
  - 更新 imports:加 `PASS1_KIND_SET` + `buildPosListFromPass1`
  - 更新 `testConstants()`:Pass 1 TYPE_SET 期望 6 + 加 KIND_SET 檢查;Pass 2 EXPECTED_MODE_SET 期望 4 + FLAG_REASON_SET 期望 7
  - 更新 `testV4Constants()`:COMPARATOR_FLAG_REASON_SET 期望 10
  - 修 `testPass1` 既有 C5 case(把硬塞題型從 'matching' 換成 'this_type_does_not_exist')
  - 加 `testV04Matching` 進 main()
- **本 doc §8.8**(本段)

#### 範圍邊界

- ❌ 不動 Pass 1/2/3/4 prompt 或 validator(零 code 改動)
- ❌ 不動 §10 第 3-5 步 commits(140f903 / cd02e77 / 5e2f491 / 4a35699)
- ❌ 零 API(smoke 全離線)
- ❌ 不 push origin/main
- ❌ smoke 是 gitignored(沿用 v0.3 Phase G 模式)→ 本 commit 唯一 deliverable = 本 doc §8.8 + footer

---

### 8.7 2026-06-27 v0.3 → v0.4 拍板(matching pipeline §10 第 5 步 — Pass 4 加 matching 比對分支)

對應 `docs/SPEC_matching_pipeline.md` §5(user 2026-06-27 拍板 §10 第 5 步,單獨 commit 後停下等 Jason 看完再進第 6 步)。

**直接動機**:§10 第 3-4 步已讓 Pass 1 認得 matching + Pass 2 抽 expected.target;但 Pass 4 還沒有 matching 比對能力 — match_from pos 走到 gradePos 會掉進 `expected.mode` unknown 分支 → 一律 needs_human。本步把 Pass 4 補上 matching 比對 + 走 SPEC §5 (B) 讀線主路徑(寫代號路徑 (A)(C) 依 SPEC §0.1 deferred 不實作),讓「matching 從 Pass 1 → 2 → 4 全管線通」。

#### 動了什麼(§10 第 5 步,單獨 commit)

| # | 動作 | 範圍 |
|---|---|---|
| 1 | **`pass4-grading-validate.js`** `PASS4_COMPARATOR_FLAG_REASON_SET` 加 `matching_line_ambiguous`(additive,10 種);AI 端 `PASS4_TRANSCRIPTION_FLAG_REASON_SET` **不動**(AI 仍用既有 illegible / blank,code 端 grader 升級 reason) | 對齊 SPEC §5 line 116「verdict-reason 嚴格 Set」要 additive 擴 |
| 2 | **`pass4-grading-prompt.js`** `buildPosListFromPass1()` 對 matching pos(`kind="match_from"`)附帶 `left_item` + 該 sub_q.`right_options`;其他 type 不附(維持精簡) | 對齊 SPEC §5 (B):AI 需要 label 才能輸出 student_raw |
| 3 | **`pass4-grading-prompt.js`** PROMPT_TEXT Phase 2 新加 (i) match_from 轉錄規則(主路徑 (B) 畫線 / (D) 未作答 / 線追不清 + 嚴禁從 right_options 隨便挑充數);bump `PASS4_PROMPT_VERSION` 'pass4-v0.2' → 'pass4-v0.3' + top comment 補 v0.3 entry | 對齊 SPEC §5 (B) 主路徑;(A)(C) deferred 不寫進 prompt |
| 4 | **`pass4-grader.js`** 新 `compareMatching(expected, studentRaw)`:一對一 target → String/trim equality;多對 targets → needs_human + ambiguous_match(本期不展開保證,對齊 SPEC §3「本期只 flag」)| matching ↔ match_from 強對應 sanity:expected.mode='matching' 但 pos.kind!='match_from' → 保守 needs_human |
| 5 | **`pass4-grader.js`** `gradePos()` 旁路 3(student_raw=null)對 `kind="match_from"` + AI flag 非 image_marking → 升級 reason 成 `matching_line_ambiguous`;AI flag 為 blank → 維持 verdict='blank'(對齊 SPEC §5 (D) 未作答) | 對齊 SPEC §5 (B):畫線追蹤不明 → reason 'matching_line_ambiguous' 比泛用 illegible 更具體 |
| 6 | **`pass4-grader.js`** `gradePos()` compare 階段加 `mode='matching'` 分支(呼叫 compareMatching);unknown mode 錯誤訊息更新成 4 種集合 | 對齊 §2.3 表「4 種 mode 比對函式」 |
| 7 | **`pass4-grader.js`** `exprRepr()` 加 matching mode 顯示(target / targets);bump `grader_version` 'grader-v0.2' → 'grader-v0.3' + top comment 補 v0.4 entry | 量測 JSONL 紀錄要看到版本變動才能切割 v0.3 vs v0.4 sample 統計 |
| 8 | **`SPRINT_B_B1_GRADE_DRAFT.md`** §2.2 pos_list jsonc 加 matching 欄位註記 + matching 例外說明(防偏誤);§2.2 #要 AI 加 `kind='match_from'` 規則行;§2.3 mode 表擴 4 種 + matching 行;§2.3 Step 1 偽程式加 matching 升級註記;§4.1 G6b 列加 matching_line_ambiguous;§4.2 reason set 表加 `matching_line_ambiguous`;§8.7 本段;header v0.3 → v0.4;footer v0.4 行 | doc 同步 |

#### 嚴守「感知/判斷分離」(對齊 §0.2 + v0.3 紀律)

- **AI(轉錄階段)**:仍只看結構不看 expected;但 `right_options` 屬「藍圖結構」(Pass 1 內部 label A/B/C/D 對右欄項目的識別,跟學生連到哪沒關係),AI 必須看到才能輸出 `student_raw=<label>`;**傳 right_options 不違反防偏誤**(類似 AI 看 pos_list label / type 不算違反)。
- **Code(判斷階段)**:matching 比對是 deterministic string equality;label 是 ABCD 大寫英文已穩定,**不過 normalizeRaw**(避免動到 label)。
- **非對稱保守**:多對 edge case → needs_human;line ambiguous → needs_human;mode-kind mismatch → needs_human;**絕不猜**(對齊 §0.3 + SPEC §5「絕不猜」)。

#### 嚴守 Finding E 教訓(對齊 §0.3 v0.3 深層精神)

- v0.3 Finding E:sorting 連填 1-9 的 false positive(AI 把 3/2 對調讀成 2/3 剛好 match expected → code 灌水)
- **matching 的 Finding E 類比**:AI 從 right_options A/B/C/D 隨便挑一個 label 充數,剛好 match expected.target → code 灌水
- **本期防護**:
  1. Pass 4 prompt §2.2 (i) 明寫「絕不從 right_options 隨便挑一個 label 充數」+「不確定 → null + illegible,絕不猜」+「絕不靠排除法推理」
  2. AI 標 illegible → gradePos 升級成 matching_line_ambiguous → needs_human(grader 端強制 surface)
  3. 多對 edge case → ambiguous_match → needs_human(本期不展開保證)
- **殘縫**:對「AI 自信誤判 label 且不寫 hedge keyword」的 case **無效**(同 Finding E confident-misread-無-flag 殘縫);本期不對 matching 加無條件 cascade,等 dry-run 資料量出來再評(對齊 §2.3 Step 1.6 Caveat 同款紀律)

#### 驗證計畫(留 §10 第 6-9 步,本 commit 不含)

- **§10 第 6 步**(下個 commit):合成 fixture(無 API)做 Pass 4 比對邏輯 round-trip(一對一 correct / 一對一 incorrect / 多對 targets needs_human / line ambiguous → matching_line_ambiguous / blank → verdict='blank')
- **§10 第 7 步**:R13 dry-run(單卷 ≤ NT$0.05)看 Pass 4 是否正確處理 matching pos(對照人工複核)
- **§10 第 8 步**:Layer 1 regression(對 R06/R14 等非 matching 卷確認 grader 行為不變)
- **硬性失敗條件**:R06/R14 非 matching pos 的 verdict / points 跟舊版有任何差異 → revert v0.4

#### 範圍邊界(對齊 SPEC §8 + CLAUDE.md §11 禁區)

- ❌ 不動 §11 禁區(同 §8.4)
- ❌ 不動 Pass 1 / Pass 2 prompt + validator(Pass 1 v0.9 + Pass 2 v0.6 已 done)
- ❌ 不動 §10 第 3-4 步 commits(140f903 / 5e2f491)
- ❌ 不動 `runWithRetry` / driver(留 §10 第 6 步合成 fixture 再決定要不要動 driver)
- ❌ 不動 G1-G9 既有 validator(只 additive 擴 PASS4_COMPARATOR_FLAG_REASON_SET 一個成員)
- ❌ 不重跑(本 PR 0 API cost;dry-run 留 §10 第 7 步)
- ❌ 不直推 origin/main(對齊 SPEC §8 + multi-machine 紀律 + CLAUDE.md §3)
- ❌ DB 不動 migration / schema(blueprints.structure / gradings 都不動)
- ❌ 不 merge PR #8(獨立軌道,等 R29-R42 audit)

---

## 9. Phase plan(spec 拍板後落地路徑)

### 9.1 v0.2 phase A-L(已完)

| Phase | 動作 | 狀態 / cost |
|---|---|---|
| A-I | spec + 5 server/lib + driver + smoke 183/183 | ✅ commit `e27d64c` |
| J | regression s2 3 張(含 1 次 pre-flight mismatch)| ✅ TWD 9.03 / 累計 26.77% gate |
| K-L | GRADE_RESULTS.md + PROJECT_HISTORY §10 §14 + ground truth § 8 | ✅ commit `5c549a6` + `0c7dd85` |

### 9.2 v0.3 phase 路徑(NEW;對齊 F7 先 v0.3 code → 擴 sample)

| Phase | 動作 | 估時 / cost |
|---|---|---|
| A (v0.3) | **本 spec doc v0.2 → v0.3**(✅ web Claude review 拍 7 forks + 1 lock-point 修;本檔)| offline |
| B (v0.3) | `pass4-grading-prompt.js`:加 F4 = 4a 保守度紀律段(對 ambiguous 字形 → null + illegible 不 context disambiguate)+ sorting 題型特別提示;bump `PASS4_PROMPT_VERSION='pass4-v0.2'` | offline |
| C (v0.3) | `pass4-grading-validate.js`:加 G8 student_paper_mismatch_suspected(F3 = tight keyword + exit kind)+ `PASS4_MISMATCH_KEYWORDS` + `PASS4_HEDGE_KEYWORDS` 集;`PASS4_TRANSCRIPTION_FLAG_REASON_SET` 擴 `student_paper_mismatch_suspected`(6 種);`PASS4_COMPARATOR_FLAG_REASON_SET` 擴 `sorting_high_risk_swap` + `transcription_uncertain`(9 種)| offline |
| D (v0.3) | `pass4-grader.js`:加 Step 1.5 G9 hedge keyword detection(F2 輔助)+ Step 1.6 sorting sub_q 偵測 + cascade(F2 主修);`compareCheckbox` 加 ○/× alias + ambiguous fallthrough 改 `needs_human`(F1 = 1c);修 Finding B(checkbox incorrect pts=0 不 null);bump `grader_version='grader-v0.2'` | offline |
| E (v0.3) | NEW `pass2-remap-helper.js`(F5 = 5b semi-auto + 兩 guard):`buildHybridPass2Candidate()` + Guard 1 語意 1:1 配對 + interactive CLI 確認流程 + Guard 2 reminder | offline |
| F (v0.3) | driver `run_sprint_b_b1_day3.mjs`:`runGrade()` 收 G8 kind → exit 1 帶解釋(F3);新加 `scripts/diagnostics/build_hybrid_pass2.mjs` 用 E 的 helper | offline (gitignored) |
| G (v0.3) | smoke `smoke_sprint_b_b1.mjs` 加 v0.3 cases:G8 keyword detect(positive + negative)/ G9 hedge keyword(positive + negative)/ sorting sub_q detect(positive + negative)/ sorting cascade(任一 ambiguous → 整 sub_q needs_human)/ checkbox ○/× alias + ambiguous fallthrough / Guard 1 拒絕 case / metric set-builder formula validate | offline (gitignored);目標 smoke ≥ 215+ |
| H (v0.3) | s2 v07-hybrid Guard 2 補完(對齊 §7.1 v0.3 caveat):user 對 24/24 expected 人工核可 round 2 finalized | offline |
| I (v0.3) | re-regression s2 3 stu w/ v0.3 code(預期:轉錄準確度 ~95%+ /批改準確度 baseline ~95%+ / needs_human 率上升至 ~15-20%(從 Q3 ambiguous + Q1-3-a 不確定 + Q4 sorting cascade);**Phase I 觀察項**(非「驗證關閉」,對齊 §2.3 Step 1.6 caveat):**(1)** `isSorting(s2 Q4-1)===true`(純結構偵測能力本身,offline 已驗 2026-06-05);**(2)** 觀察 stu-3 Q4-1 行為 — 若這次 API 跑出對 AI 寫 hedge 觸發 cascade,記錄 needs_human=4;若 AI 又信心十足讀對(這次剛好讀對 vs Phase J 是對調),也記錄;**(3)** **不宣稱 Finding E 關閉** — 條件式 cascade 需先有 flag 才觸發,加上 API 非決定性,**單次讀對不證明殘縫關閉**(對齊 §2.3 Step 1.6 caveat:confident-misread-無-flag 殘縫仍在);只記錄觀察到的行為,殘縫待 Sprint C 擴 sample 評估 → 退路見 §10 backlog)| ~NT$6-9 |
| J (v0.3) | 寫 `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`(對齊 GRADE_RESULTS.md pattern;加 v0.3 vs v0.2 對比)| offline |
| K (v0.3) | 更新 `PROJECT_HISTORY.md` §10 + §14 加 v0.3 done 條目 | offline |

**v0.3 累計 cost 預估**:Phase A-H offline 0 cost;Phase I ~NT$6-9(累計 ~TWD 60-63 / NT$200 gate 30-32%,仍在 spec §7.1 預估 27-32% 內)

### 9.3 Sprint C 樣本擴充(v0.3 後續,對齊 F7)

v0.3 落地穩定後啟動:
- paper-38:跑 §6.3 helper 建 hybrid Pass 2(Pass 1 v0.7 + Pass 2 v0.5 / v0.7-aligned)→ user Guard 2 核可 → 雙閘門完成 → Phase J(3 學生)
- s3:**等 Pass 1 v0.7.1 fallback 真實觸發 + Pass 2 v0.7-aligned 跑出來 + 人工核可** 後接 Grading;在那之前 s3 不接 Grading
- 樣本擴至 n ≥ 5 paper × 3 stu = 60 grade decisions/paper × 5 = 300+ pos;estimate cost ~TWD 30-50;累計可能達 35-40% gate

---

*End of SPRINT_B_B1_GRADE_DRAFT.md*
*v0.1 Generated 2026-06-04 Sprint B1-Grade Day 0(對齊 web Claude 寫的 Grading Pass spec draft + Code Claude 對照既有 code 把 placeholder 填實 + user 拍板 4 條 B1-Grade / 同 blueprint 兩頁 / 先 spec 後實作 / 3 張學生卷)*
*v0.2 Revised 2026-06-04 Sprint B1-Grade Day 0 — web Claude review 拍板 5 條 (A throw / B 2 set / C driver-only+共用 module / D 混合才 needs_human / E 獨立 grading-flags schema) + 4 lock-point 修 (#3 加 v0.1 caveat / #4 改獨立 schema / #5 帶原 reason / #6 revert 均分);新加共用 module `pass4-grader.js` + `grading-flag-store.js`;Phase G route 暫不實作;進可實作,Phase B 開始落地 code*
*v0.3 Revised 2026-06-05 Sprint B1-Grade Day 0 晚(Phase J n=3 跑完 + ground truth review 落地後)— web Claude review Phase J finding 拍板 7 forks (F1 1c ○/× + ambiguous fallthrough / F2 主修排序題結構 needs_human + 3a + 3c 輔助 / F3 G8 tight keyword + exit 不 retry / F4 只 4a 不 confidence / F5 5b + 兩 guard / F6 set-builder formula / F7 先 v0.3 後擴 sample) + 1 lock-point 修 (§7.1 caveat 改「同一份 blueprint 過雙閘 + 承認 s2 hybrid」);新加共用 module `pass2-remap-helper.js`;新加 validator G8 / G9;normalize 加 ○/× alias + ambiguous fallthrough → needs_human;進可實作,v0.3 Phase B (`pass4-grading-prompt.js` v0.1 → v0.2) 開始落地 code*
*v0.4 Revised 2026-06-27 matching pipeline §10 第 5 步(對齊 `docs/SPEC_matching_pipeline.md` §5,user 2026-06-27 拍板):Pass 4 加 matching 比對分支 + 走 SPEC §5 (B) 讀線主路徑(寫代號路徑 (A)(C) 依 §0.1 deferred 不實作);`pass4-grading-validate.js` `PASS4_COMPARATOR_FLAG_REASON_SET` additive 加 `matching_line_ambiguous`(10 種);`pass4-grading-prompt.js` `buildPosListFromPass1()` 對 matching pos 附 left_item + right_options + PROMPT Phase 2 加 (i) match_from 轉錄規則 + bump `PASS4_PROMPT_VERSION` `pass4-v0.3`;`pass4-grader.js` 新 `compareMatching()`(一對一 target equality / 多對 targets → ambiguous_match needs_human)+ gradePos 旁路 3 對 match_from null 升級 reason 成 matching_line_ambiguous + compare 階段加 mode='matching' 分支 + `exprRepr()` matching 顯示 + bump `grader_version` `grader-v0.3`;**不動 Pass 1/2/3**(Pass 1 v0.9 / Pass 2 v0.6 已 done);**不重跑**(留 §10 第 6 步合成 fixture / 第 7 步 R13 dry-run);嚴守 Finding E 教訓(prompt 紀律 + AI null 升級 + 多對 needs_human + 殘縫已知)。詳 §8.7*
*v0.4 Step 6 完成 2026-06-27 matching pipeline §10 第 6 步(對齊 `docs/SPEC_matching_pipeline.md` §10):合成 fixture 加進 `scripts/diagnostics/smoke_sprint_b_b1.mjs`(gitignored,沿用 v0.3 Phase G 模式)— `testV04Matching()` 函式 ~37 cases 6 區段(A Pass 2 validate / B compareMatching / C gradePos null upgrade / D buildPosListFromPass1 / E 混合整合 / F mode-kind sanity);順手修既有 stale tests(C5 matching → this_type_does_not_exist;5 個 set 計數期望);smoke 全套 PASS 277 / FAIL 0;**零 API**。詳 §8.8*
*v0.4 Step 8 (code-only) 完成 2026-06-27 matching pipeline §10 第 8 步(對齊 `docs/SPEC_matching_pipeline.md` §10 + §6 Layer 1):`scripts/diagnostics/regress_v04_validators.mjs`(gitignored)讀 42 個 R*.json 跑新 Pass 1 + Pass 2 validator + 按 kind 分組分析;結果 **0 個 matching-affectable failures**(type_invalid / kind_invalid / expected_mode_invalid / expected_payload_inconsistent / flagged_reason_invalid)— 證明 additive Set extends + Pass 2 C4 新 matching 分支對非 matching 樣本零回歸;48 個 baseline failures 屬 C1/C7 既有範疇(self_check_inconsistent / alignment_count_inconsistent,原 runtime 走 canonicalize/retry)跟 matching 無關。Pass 4 grader 端零回歸 by construction 保證(matching 新分支只在 mode/kind 是 matching 時觸發)。**prompt-side Layer 1 重跑留 §10 第 7 步 cost gate 後一起**。**零 API**。詳 §8.9*
