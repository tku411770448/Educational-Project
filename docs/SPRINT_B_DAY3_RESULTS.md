# SPRINT_B_DAY3_RESULTS — B1 第 38 回真跑紀錄

> **日期**:2026-06-02
> **量測卷**:第 38 回「九、幾月幾日星期幾」(2 頁空白卷 + 1 頁標準答案卷)
> **對齊 spec**:`docs/SPRINT_B_B1_PROMPT_DRAFT.md` v0.5 §3.5 / §4.4 / §4.5
> **執行 driver**:`scripts/diagnostics/run_sprint_b_b1_day3.mjs`(--no-db,本機 JSON only)
> **DB**:本輪不寫(對齊 Day 3 拍板選項 a)
> **prompt / spec / 009**:本輪不改、不重跑

---

## 1. 4 個第一級指標(對齊 §3.5 必並列、防只報準確度自欺)

**真實紙本 pos 總數 = 33**(分母,含 ②(1) 月曆圈 4 格)

| 指標 | 數值 | 公式 / 註 |
|---|---|---|
| 1. **涵蓋率 coverage** | **29/33 ≈ 87.88%** | `auto_processed_pos / total_pos`;Q2-1 圈選 4 格 排除自動批改不算 covered |
| 2. **needs_human 率** | **4/33 ≈ 12.12%** | Q2-1 月曆圈選 4 格(留下次新對話解決)+ 無其他排除 |
| 3-a. **結構準確度(raw,AI 原 output)** | **29/33 ≈ 87.88%** | AI 漏抓 ②(1) 4 個圈選 pos;靜默處理(notes 內提及但未開 pos / 未 flag) |
| 3-b. **結構準確度(修正後,coverage 內)** | **29/29 = 100%** | 修正後 4 圈轉 needs_human;coverage 範圍內結構全對 |
| 4. **expected 準確度** | **29/29 = 100%** | Pass 2 抽 29 個 expected 全對紙本標準答案;分母 = auto_processed |

**`coverage(87.88%) + needs_human(12.12%) = 100%`**(對齊 §3.5 公式約束)

---

## 2. Cost(對齊 §4.4 JSONL + computeCost 公式)

| Pass | Attempt | Status | input | output | cache_r/c | cost USD | TWD |
|---|---|---|---|---|---|---|---|
| 1 | 1 | validator_fail(`self_check_inconsistent`)| 4531 | 3905 | 0/0 | $0.0722 | 2.27 |
| 1 | 2 | `retry_success` | 4531 | 3441 | 0/0 | $0.0652 | 2.05 |
| 2 | 1 | `success` | 8073 | 3939 | 0/0 | $0.0833 | 2.62 |
| **合計** | 3 attempts | | | | | **$0.2207** | **TWD 6.95** |

- **Gate**:NT$200 → 用了 NT$6.95(3.5%);**沒觸發任何 NT$50 milestone**
- **computeCost vs Anthropic 實際 usage**:全部對得上($0.0722 = (4531×3+3905×15)/1M、$0.0652 = (4531×3+3441×15)/1M、$0.0833 = (8073×3+3939×15)/1M;Sonnet 4.6 公開單價 $3 input / $15 output / 0 cache)
- **JSONL**:3 筆 record 寫進 `logs/sprint-b-b1-runs.jsonl`(每筆含 `prompt_version` + `blueprint_id` + 15 欄)

---

## 3. 人工複核時間(碼錶,對齊 v0.4 §4.4 防呆 — 非時間戳)

| Pass | 分鐘 | 註 |
|---|---|---|
| `pass1_human_minutes` | **2** | 對紙本逐 sub_q 比對結構;標出 ②(1) 漏抓 + Q4-1 過度保守 flag |
| `pass2_human_minutes` | **2** | 對紙本逐 pos 核對 expected 值 |
| **合計** | **4 mins** | 使用者碼錶記;**不從 DB 時間戳推**(對齊防呆) |

**單份藍圖人工成本基準**:**~4 mins / 33 pos = 0.12 min/pos**(供 Sprint C 規模化估算)

---

## 4. AI raw 結構 vs 人工複核後結構(誠實對照)

| 維度 | AI raw 自報 | AI 實際 emit leaf | 人工修正後 |
|---|---|---|---|
| big_questions | 4 | 4 | 4 |
| sub_questions | 11 | 10 | 10 |
| answer_positions(totals) | **40** | **29** | **29** |
| ②(1) 月曆圈 pos | 0(漏抓,靜默)| 0 | **0(排除自動批改;留人工)** |
| Q4-1 type | `unknown` + flag | `unknown` + flag | **`fill_blank`(取消過度保守 flag)** |
| flagged_items | 1(Q4-1 unknown_type)| 1 | **1(Q2-1 other reason — 月曆圈排除註)** |

→ 修正動作只發生在本機 JSON(`logs/sprint-b-b1-day3-pass1-output.json`),**不改 prompt、不改 spec、不重跑 API、不寫 DB**。

---

## 5. 5 個 Findings(經驗值,留 Sprint B v0.6 / 後續對話)

### Finding 1:**C1 validator 缺口**(高優先)

- C1 `self_check_consistent` 只檢「`phase_1.detected === structure.totals`」,**不查 totals 是否 = structure 樹真實 leaf 數**
- 本次 AI 自報 `totals = detected = 40`(內部一致),但實際 emit leaf 只有 29;**C1 過,validator 漏抓**
- **建議 v0.6 補 C1b**:`totals.answer_positions === sum(big_q[].sub_q[].answer_positions[].length)`(類似 sub_questions 也加一條)
- 本輪不改 spec / code(對齊使用者指令),記入待辦

### Finding 2:**AI totals 誤報(從 40 修成 29)**

- 經人工複核確認真實 leaf = 29;原 40 是 AI 自報 phantom(可能把「圈選提示」或「未 emit 的 sub_q」算進去)
- self_check_notes 也跟 emit 不符(自報 Page 1 = 5 sub_q,實際 emit 6)
- 暫未更新 `summary` / `self_check_notes` 字串欄(validator 不查;Pass 2 不依賴);若要乾淨可下輪人工修

### Finding 3:**Q4-1 原 AI 過度保守 flag(unknown)**

- AI 對「排序填 1-5」題型主動標 `unknown` + flag,理由「不在現有4種type集合內」
- 人工判定:排序題本質就是 fill_blank(填數字),**不需擴 type 集合**;Q4-1 修正為 fill_blank,移除 flag
- 經驗值:AI 對沒見過的題型「過度保守 flag」優於「硬塞」(對齊 v0.3 拍板「失敗要大聲」精神),但實際題型只是換包裝時人工會微調

### Finding 4:**②(1) 月曆圈 4 格 — 留下次新對話解決**

- 題目要求學生在月曆上**圈出 4 個星期四**(解答 = 3/10/17/24)
- AI 主動在 Q2-1 notes 寫「圈選動作視為月曆操作,不另開 pos」→ **靜默漏抓(無 flag 通知)**
- 人工拍板:Q2-1 維持 1 個填空 pos(「( )天」自動批),4 個圈選**排除自動批改、老師人工批**;Q2-1 加 1 筆 `reason="other"` flag 記錄理由
- **留新對話解決**:圈選題型(圖上標記)的 prompt + UI 設計 → Sprint C 候選能力(對齊 v0.5 §8.4 out-of-scope)

### Finding 5:✅ Q3「校外教學」印刷字 — AI 正確處理

- 月曆中 5/9 格內印有「校外教學」字樣(題目提示)
- AI 在 Q3-3-a notes 明寫「屬印刷提示不另開 pos」→ **沒誤開 pos**
- 對齊 v0.4 §1.3 Phase 2 (c) 拍板「印刷文字不算 pos」+ §3.5 特例 2(印刷字「校外教學」不算 pos)

---

## 6. 收尾條件對齊(§7 step 4)

| 條件 | 目標 ≥ 95% | 本輪結果 | 對齊? |
|---|---|---|---|
| **結構準確度(raw)** | 95% | 29/33 ≈ 87.88% | ❌ **未達**(因 ②(1) 4 圈漏抓) |
| **結構準確度(修正後)** | 95% | 29/29 = 100% | ✅ |
| **expected 準確度** | 95% | 29/29 = 100% | ✅ |

→ 嚴格按 raw 算結構準確度 < 95%,**未達收尾條件 #1**;但漏抓的 4 個是「全新題型(圖上標記)」,本質要 Sprint C 圖標記能力解決,非 prompt 微調可救。

**使用者拍板**:
- 接受修正後 100% 作為 coverage 範圍內的有效收尾
- 4 圈轉 needs_human(非「準確度失敗」,而是「能力範圍外」)
- 4 圈問題留新對話 + Sprint C 設計

⇒ **對齊 §3.5 「不可只報剔除 unknown 後的準確度」**:本報告同時並列 raw / 修正後 / coverage / needs_human 四欄誠實報。

---

## 7. 下一步建議(留新對話 / 後續 Sprint)

| 優先 | 項目 | 留到 |
|---|---|---|
| 高 | 補 C1b validator(`totals === sum(leaf)`)防 AI 自報內部一致但跟 leaf 不符 | v0.6 spec + code(下輪) |
| 高 | 月曆圈選(圖上標記)題型 prompt + UI 設計 | **新對話**(本輪 finding 4) |
| 中 | Q4 排序題型是否擴 type 集合(`fill_then_order`?)還是維持 fill_blank | 累計同類題頻率再評估(Sprint C) |
| 中 | Pass 2 嚴禁幻覺真實命中率(本輪答案卷單頁全覆蓋,沒打到漏題場景)| 下次跑「部分覆蓋」答案卷時驗 |
| 低 | 修 self_check_notes / summary 字串欄(本輪 stale 但不影響 validator)| Day 4 落地 backfill 流程時順手 |
| 低 | Sprint C 收件匣 UI(跨單元 flag dashboard) | Sprint C |
| 低 | DB schema 上線(本輪 --no-db,只 JSON)| 通過 Sprint B 整體收尾後 |

---

## 8. 落地產出(本輪生成的檔)

| 路徑 | 內容 | 是否進 git |
|---|---|---|
| `logs/sprint-b-b1-day3-pass1-output.json` | Pass 1 完整輸出(已人工修正:totals/Q4-1 type/flagged_items)| ❌(gitignore `logs/`)|
| `logs/sprint-b-b1-day3-pass2-output.json` | Pass 2 完整輸出(29 expected 全對)| ❌ |
| `logs/sprint-b-b1-runs.jsonl` | 3 筆 run records(§4.4 15 欄)| ❌ |
| `logs/sprint-b-b1-flags-paper-38-blueprint.json` | 1 筆 flag row(§4.5 11 欄;Q2-1 other reason)| ❌ |
| `docs/SPRINT_B_DAY3_RESULTS.md` | 本檔 | ✅(待 user `/commit`)|

---

## 9. 不做的(對齊 Day 3 拍板 + 各禁區)

- ❌ 不發更多 Anthropic API(本輪結束,3 個 attempt 已花)
- ❌ 不 push origin(沿用 Day 2 規約;3 個 sprint-b commits 仍只在本機)
- ❌ 不重跑 009 migration
- ❌ 不改 prompt / spec / validator code(`pass1-prompt.js` / `pass2-prompt.js` / `pass*-validate.js` 全未動)
- ❌ 不碰 `/api/upload` / `grading-prompt.js (v1)` / `homework_status`
- ❌ 不寫 DB(對齊選項 a;`assessments` / `blueprints` 表都沒新增 row)

---

---

## 10. Day 3 Part 2(partial — 多卷樣本擴充,2026-06-02 下午起跑)

**目的**:跟使用者拍板增跑 2 份(同第 38 回 2 頁 + 1 頁結構),擴大經驗值樣本(從 1 份 → 3 份),驗 C1 缺口頻率 + 找圖標記題型出現率。

**狀態 = partial 中斷**:s2 Pass 1 完成 + 修正後過,但 s2 Pass 2 被 **Anthropic API 529 Overloaded** 連續 4 次擋下(每次 cost $0,5xx 不收費);s3(第三套)尚未啟動;暫停等下次 session 從 s2 Pass 2 接續。

### 10.1 Driver 小調整(commit 在本批)

`scripts/diagnostics/run_sprint_b_b1_day3.mjs`(gitignored,不 commit code):
- Pass 1 輸出檔名加 `<blueprint_id>` 後綴:`logs/sprint-b-b1-day3-pass1-output-<blueprint_id>.json`
- Pass 2 同上
- Pass 2 `--pass1-json` 預設指向 `paper-s2-blueprint` 後綴版本(若沒顯式傳)
- 第 38 回原檔名(無後綴)不動,向後相容

### 10.2 第二套(`paper-s2-blueprint`)— **完整**(Pass 1 + Pass 2 都通過)

| 項目 | 數值 / 狀態 |
|---|---|
| Pass 1 attempts | 1(無 retry,一次過)|
| Pass 1 cost | USD $0.0640 = **TWD 2.02** |
| AI raw totals | 4 / 15 / **30** |
| 實際 emit leaf | 4 / 14 / **24**(差 1 sub_q / 6 pos)|
| **修正後 totals** | 4 / 14 / **24** |
| Pass 1 flagged_items | 0 |
| 圖標記題 | 無(Q3「對的畫○錯的打×」用 `circle_choice` 處理,屬 4 種 type 內)|
| 印刷字識別 | ✅ Q1「今天日曆示範」 |
| **Pass 1 結構準確度** | **24/24 = 100%** |
| Pass 1 人工分鐘 | 2 min |
| Pass 2 attempts | 1 success(扣前 4 次 HTTP 529 transient overload,等 ~30 分緩解後 1 次過)|
| Pass 2 cost | USD $0.0809 = **TWD 2.55**(前 4 次 529 都 $0 不收費)|
| Pass 2 alignment | covered=24 / missing=0 / matches=true |
| Pass 2 flagged_positions | 0 |
| **expected 準確度** | **24/24 = 100%** |
| Pass 2 人工分鐘 | 1 min |
| 備註 | Pass 1 notes 推測 Q1-1-a 月份=5,Pass 2 抽到 6;Pass 2 對 ✅(notes 描述瑕疵不影響 expected)|

### 10.3 第三套(`paper-s3-blueprint`)— **完整(2 round Pass 1 拆題迭代 + 2 round Pass 2)**

| 項目 | 數值 / 狀態 |
|---|---|
| Pass 1 attempts | 1(無 retry)|
| Pass 1 cost | USD $0.0889 = **TWD 2.80** |
| AI raw totals | 3 / 18 / **56** |
| 實際 emit leaf | 3 / 13 / **48** |
| Pass 1 round 1 修正 | 3 / 13 / 42(Q1-2 從 7→1)|
| **Pass 1 round 2 修正(final)** | **3 / 12 / 41**(Q1-2 1→2、Q1-3 2→3、Q1-4 3→1、Q1-5 整段移除)|
| Pass 1 flagged_items(raw)| 1(Q1-1 `ambiguous_pos_count`,AI 自報拆題不確定)|
| 圖標記題 | 無 |
| 印刷字識別 | ✅ Q2 月曆內活動文字 |
| **Pass 1 結構準確度(round 2 後)** | 框架 41/41,**但 Q1 拆題語意誤導 Pass 2**(見 §10.8)|
| Pass 1 人工分鐘 | 2 min(round 1 + round 2 隱含時間,使用者只報 1 次)|
| Pass 2 round 1 | success / cost TWD 3.60 / 因基於 Pass 1 round 1 結構**判 invalid** → 重命名 `*-round1-invalid.json` 保留歷史 |
| Pass 2 round 2 | success / cost TWD 3.84 / alignment covered=30 missing=11(AI 自報;實際 non-null=33,AI 自報 covered 又有 -3 缺口)|
| Pass 2 flagged_positions(round 2)| 8(7× Q1-1 missing_from_answer_key + 1× Q1-3-c blank)|
| **expected 準確度(round 2)** | **28/33 ≈ 84.8%**(Q2 17 + Q3 11 全對;Q1 5 個 non-null 全錯因拆題誤導)|
| Pass 2 cost 累計(含 round 1 invalid)| USD $0.2361 = **TWD 7.44** |
| Pass 2 人工分鐘 | 5 min(round 2 重核對)|

### 10.4 3 份對照彙整(第 38 回 vs s2 vs s3)

| 項目 | 第 38 回 | s2 | s3 |
|---|---|---|---|
| big_q | 4 | 4 | 3 |
| sub_q(修正後)| 10 | 14 | 12 |
| pos(修正後)| 29 | 24 | 41 |
| Pass 1 attempts | 2(1× retry)| 1 | 1 |
| Pass 1 cost | TWD 4.33 | TWD 2.02 | TWD 2.80 |
| Pass 2 attempts | 1 | 1 + 4× 529 timeout | 2(round 1 invalid + round 2)|
| Pass 2 cost | TWD 2.62 | TWD 2.55 | TWD 7.44(含 invalid)|
| 人工分鐘(Pass 1+2)| 4 | 3 | 7+(s3 拆題迭代)|
| **結構準確度(修正後)** | 100%(29/29)| 100%(24/24)| 框架 41/41,Q1 拆題誤 |
| **expected 準確度** | **100%(29/29)** | **100%(24/24)** | **84.8%(28/33)** |
| coverage | 29/33 ≈ 87.88%(②(1) 4 圈排除)| 24/24 = 100% | 33/41 ≈ 80.5%(non-null/total)|
| needs_human | 4/33 ≈ 12.12%(月曆圈)| 0 | 8/41 ≈ 19.5%(Q1-1 7 missing + Q1-3-c blank)|
| Pass 1 flagged_items raw | 1(unknown_type Q4)| 0 | 1(ambiguous_pos_count Q1)|
| 圖標記題 | 1(②(1) 月曆圈)| 0 | 0 |
| **AI 拆題嚴重失誤** | 0 | 0 | **1**(Q1-2 over-split 7→2;Q1-4 over-split 3→1;Q1-5 phantom)|
| **C1 缺口(AI totals vs leaf)** | -1 sub_q / -11 pos | -1 sub_q / -6 pos | -5 sub_q / -8 pos |
| Q4 排序題 type | unknown(過度保守)| `fill_blank`(直接)| `fill_blank`(直接;round 2 後)|

### 10.5 3 份初步 signal(待後續更多樣本驗證)

**強信號(3/3 都中)**:
- **C1 缺口 100% 出現**(第 38 回 -11 / s2 -6 / s3 -8 pos):AI 自報 totals vs 實際 leaf 有系統性差距 → §10 優先 7 第 1 條(v0.6 C1b validator)**信度極高,急**
- **印刷字識別 3/3 正確**:第 38 回 Q3「校外教學」/ s2 Q1「今天日曆示範」/ s3 Q2 月曆活動文字 → v0.4 §1.3 拍板提醒落地有效

**中信號**(部分樣本中):
- **AI 自報 `covered_pos_count` 也有缺口**(s3 self-report 30 vs 實際 non-null 33,差 3)→ 待補 **C7b validator**(對齊 covered vs 非 null 數)
- **Q4 排序題 type 不一致**(第 38 回 標 unknown / s2 直接 fill_blank / s3 round 2 後 fill_blank)→ 1/3 過度保守,2/3 直接;AI 行為不穩需更多樣本
- **AI 拆題嚴重失誤**(1/3 樣本):s3 Q1 連環錯 — over-split、phantom、把題目印刷括號當答題位置 → **需要在 prompt §1.3 強化「括號 ≠ 必為 pos」識別**(見 §10.8)

**弱信號**(數據點不足):
- 圖標記題 1/3 出現(第 38 回 ②(1) 月曆圈)→ 留 Sprint C 圖標記能力
- 人工分鐘:第 38 回 4 / s2 3 / s3 7+ → 平均 ~4.6 min/份,**s3 因拆題複雜翻倍**
- HTTP 529 transient overload 1/12 出現(s2 Pass 2,~30 min 緩解)→ retry 策略可改進(api_error 應區分 HTTP 5xx 重試)

### 10.6 Day 3 全部累計(Part 1 + Part 2)

| 項目 | 值 |
|---|---|
| API 呼叫(含 invalid + 529)| **12 次**(第 38 回 3 + s2 6 含 4× 529 + s3 3 含 1 invalid)|
| 累計 cost | USD $0.6906 = **TWD 21.75**(NT$200 gate 用 **10.9%**)|
| 累計人工分鐘 | 第 38 回 4 + s2 3 + s3 7+ = **14+ min** |
| run records JSONL | 12 筆 |
| flag JSON 檔 | 第 38 回 1 / s2 0 / s3 8 |
| 完成卷數 | **3/3**(全部 Pass 1+2 通過)|

### 10.7 後續待辦更新(對齊 PROJECT_HISTORY §10 優先 7 + 3 份樣本 signal)

| # | 待辦 | 3 份樣本 signal | 緊迫度 |
|---|---|---|---|
| 1 | **C1b validator**(`totals == sum(leaf)`)| 3/3 都中,信度極高 | **高** |
| 1b | **C7b validator**(AI 自報 covered_pos_count vs 實際 non-null)| s3 -3 差距 | 中(可跟 C1b 一起)|
| 2 | **圖上標記題能力** | 1/3 樣本含 | **高**(Sprint C)|
| 3 | **經驗值樣本仍不足** | 3 份(其中 1 個複雜拆題案例)| 持續累積 |
| 4 | **B2 掃描工作流** | Sprint B 後續 | 中 |
| 5(新)| **HTTP 5xx api_error 區分重試**(transient 應 retry,非 BLUR/NOT_*)| 1/12 觸發 | 低(改 driver 即可)|
| 6(新)| **Prompt 加強「題目文字內括號 ≠ 必為 pos」識別** | s3 Q1 連環拆題誤 | **中**(對應 §10.8)|

### 10.8 s3 Q1 拆題誤導案例(供 v0.6 prompt 改進參考)

s3 Q1 拆題出現 4 種模式錯誤,連鎖反應到 Pass 2 expected 全錯:

1. **AI 過拆**:Q1-2 題目「(1) 按照日曆的先後順序,在___裡寫出1、2、3……7」紙本是**單一填空線(實際 2 個 pos)**;AI 拆成 7 個 pos(每張卡片一個)→ 答案卷 (1) 給 7 個排序值,Pass 2 硬塞前 2 個 (`Q1-2-a=4, Q1-2-b=1`)其他丟棄;**答案全錯**
2. **AI 過拆**:Q1-4 題目「(3) 今天是7月6日,昨天是(　)月(　)日星期(　)」紙本是**單一答題框(整段日期一起填)**;AI 拆 3 個 pos(月/日/星期)→ Pass 2 只把答案卷的「日」當 Q1-4-a;月/日/星期分拆答案全錯
3. **AI 幻覺**:AI 自報 Q1-5「(4) 芳婷的生日...」sub_q,**紙本不存在此題**;round 2 移除
4. **Pass 2 mapping 誤**:Pass 2 看 answer key 編號 (1)(2)(3)(4) 跟修正後 Q1-2/Q1-3/Q1-4(無 Q1-5)對不上,把 (4) 答案「日」塞給 Q1-4;5 個 non-null 全錯

**啟示**:
- v0.5 §1.3 Phase 2 (c) 已有「印刷文字不算 pos」提醒,但**括號識別不夠細**
- v0.6 prompt 可加:「題目文字內的括號若是描述答題格式(如『( )月( )日( )星期』),需判斷紙本實際是分格還是合併單一答題線;**有疑慮優先少拆 + 加 flag**」
- 對齊 §10.7 第 6 條(新)
- 此誤導**沒被任何 validator 抓到**(C1 內部一致過、C5 type 都合法、C6 無 expected 越權),屬語意層錯,需 prompt 強化而非 validator

### 10.9 Day 3 不做的(對齊 Day 3 全部拍板 + 各禁區)

- ❌ 不發更多 Anthropic API(本輪 3 份完成,12 次 API 呼叫)
- ❌ 不 push origin(本機 commit 累積)
- ❌ 不改 prompt / spec / validator code(`pass1-prompt.js` / `pass2-prompt.js` / `pass*-validate.js` 全未動)
- ❌ 不改 driver runWithRetry 邏輯(僅檔名加 blueprint_id 後綴 + parseArgs 支援 bare flag,純 IO/CLI 改;api_error no-retry 維持)
- ❌ 不寫 DB(--no-db 全程)
- ❌ 不重跑 009

---

## 11. Day 4 Phase G — v0.6 落地 + 部分 revert(2026-06-03)

依 web Claude 寫的 v0.6 spec draft,落地 3 件 + Phase F smoke 全過 96/0 + Phase G regression。

### 11.1 v0.6 落地 3 件

| # | 改動 | 後續 |
|---|---|---|
| 1 | **C1b validator + canonicalize** (`pass1-validate.js`) | ✅ Phase G s3 Pass 1 觸發成功(AI 自報 sub_q 15/pos 38;leaf 19/42;canonicalize 修正 + system flag);**保留** |
| 2 | **C7b validator + canonicalize** (`pass2-validate.js`) | ✅ smoke test 覆蓋(Phase G 沒跑 Pass 2 所以實戰未驗,但機制跟 C1b 對稱);**保留** |
| 3 | **Pass 1 prompt §1.3 強化「括號識別 + 拆題保守」** | ❌ Phase G s3 Pass 1 重跑顯示矯枉過正 → **revert** |

### 11.2 Phase G regression(s3 Pass 1 v0.6 重跑)

- cost USD $0.0951 = **TWD 3.00**(1 attempt success)
- AI 自報 totals: 3 / 15 / 38 → canonicalize 修正為 leaf 真實 3 / 19 / 42
- flagged_items: 5 (4 AI-generated `ambiguous_pos_count` + 1 system `totals_canonicalized`)
- **AI 主動 flag +4 次**(Q1-2 / Q2-2 / Q2-3 / Q2-5)— prompt 強化方向對

**v0.6 prompt vs round 2 人工修正版對照(s3 Q1):**

| sub_q | Day 3 round 1 raw | Day 3 round 2 修正(對) | v0.6 重跑 raw |
|---|---|---|---|
| Q1-1 | 7 | 7 | 7 |
| Q1-2 (排序題) | 7(過拆) | **2** | **1(過保守)** |
| Q1-3 | 2 | 3 | 2(差 1) |
| Q1-4 | 3 | 1 | 3(差 2) |
| Q1-5 (應移除) | 1 | **移除** | **1(phantom 仍在)** |

→ v0.6 prompt 改動沒救到 Q1,反而讓 Q1-2 從過拆變過保守。**Q2 從 1 sub_q 拆 7 sub_q**(按週次)也跟 round 2 不一致。

### 11.3 v0.6.1 拍板(2026-06-03 Phase G 後)

- **revert Pass 1 prompt 改動**(`pass1-prompt.js`):§1.3 Phase 2 (c) 末段 2 bullets + 嚴格規則 1 條全移除;`PASS1_PROMPT_VERSION` 回 `pass1-v0.5`
- **保留 C1b/C7b validator + canonicalize**(audit 機制,跟 prompt 拆題判斷無關;4/4 觸發救軌跡有用)
- 不跑 s2 / s3 Pass 2 重跑(prompt revert 後行為跟 Day 3 一樣,無新資訊)
- smoke test 維持 96/0 PASS(validator 部分沒動)

### 11.4 🔑 新洞見:「每格 X 分 / 共 XX 分」推算 pos 數(v0.7 / Pass 3 整合候選)

試卷上每大題後印的 `每格 X 分,共 XX 分`(老師寫的標準格式)是 **ground truth 級信號**:
- 簡單除法 `XX / X = pos 數`,**優於主觀拆題判斷**
- **跟 Sprint A Day 4 `docs/BLUEPRINT_PASS3_PROMPT.md`(Pass 3 抽配分)直接連動** — Pass 3 本來就要從空白卷抽配分,順便算 pos 數 = **一石二鳥**
- 風險:卷面沒印「每格 X 分」時 fallback 回現有拆題

留 v0.7 / Day 5+ 主題;已記入 PROJECT_HISTORY §10 優先 7 ⭐ NEW + `SPRINT_B_B1_PROMPT_DRAFT.md` §8.15。

### 11.5 Phase G 結算

| 項目 | 值 |
|---|---|
| API 呼叫 | 1 次(s3 Pass 1 v0.6)|
| Phase G cost | USD $0.0951 = **TWD 3.00** |
| **Day 3 + Phase G 全部累計** | **TWD 24.75**(NT$200 gate 12.4%) |
| 人工分鐘 | s3_pass1_v06=3 min(只此一次)|
| 結論 | C1b/C7b 機制成功(保留);Pass 1 prompt 強化失敗(revert);新方向已記下 |

---

## 12. Day 5/6 Phase 7 — v0.7 C1c 落地 + 3 paper Pass 1 重跑(2026-06-04)

依 web Claude 寫的 v0.7 spec draft 落地 + Phase 7 regression。

### 12.1 v0.7 落地 3 件

| # | 改動 | 後續 |
|---|---|---|
| 1 | **Pass 1 prompt §1.3 加 scoring extraction**(extraction-only,4 欄)| ✅ commit `51b4a27`;PASS1_PROMPT_VERSION → `pass1-v0.7`;Phase 2 (a)-(d) 拆題行為**完全維持 v0.5**(嚴守 v0.6.1 教訓)|
| 2 | **`validateC1c` + `applyC1cFlags`** (`pass1-validate.js`)| ✅ commit `0618aeb`;3 case + 3 防呆;FLAG 不 BLOCK 不 canonicalize |
| 3 | `PASS1_FLAG_REASON_SET` 擴 9 種 + smoke test +12 cases | ✅ 全 108/0 PASS(原 96 + 新 12 完全沒退步)|

### 12.2 Phase 7 regression(3 paper Pass 1 重跑)

| 卷 | attempts | cost | scoring 抽取 | C1c flag | 結果 |
|---|---|---|---|---|---|
| 第 38 回 | 2(C1 retry success) | TWD 5.15 | 4/4 抽對 | 2 flag(Q1 +1, Q2 -4)| ✅ success + C1b |
| s2 | 1(一次過) | TWD 2.35 | 4/4 抽對(含 1 個「小題」case) | **0 mismatch flag** | ✅ success + C1b + AI 自報 1 個 Q3「每題」flag |
| s3 | 2(C1 retry 都 fail) | TWD 5.91 | 3/3 抽對 | (driver fail 沒跑;手動 validateC1c 也 ok=true) | ❌ **driver fail** 但 raw 結構對齊 round 2 真實 |
| **合計** | | **TWD 13.41** | **12/12 全抽對** | 2 mismatch / 1 AI flag | C1c 機制驗證成功 |

**Phase 7 cost**:TWD 13.41(NT$200 gate 6.7%);**Day 3 + G + 7 全部累計**:**TWD 38.16**(gate 19%)

### 12.3 12 個 big_q scoring vs leaf 對照(C1c 核心驗證)

| 卷 | big_q | leaf pos | scoring derived | match? | 備註 |
|---|---|---|---|---|---|
| 第 38 回 | Q1 | 7 | 18÷3=6 | ❌ +1 | C1c flag;Q1-2 拆 4 pos vs round 2 是 3 |
| | Q2 | 9 | 39÷3=**13** | ❌ -4 | **C1c flag 暴露月曆圈漏抓**(對應 v0.4 §3.5 特例 1)|
| | Q3 | 9 | 18÷2=9 | ✅ | — |
| | Q4 | 5 | 25÷5=5 | ✅ | v0.7 拆 5 sub_q 各 1 vs round 2 1 sub_q 5 pos |
| s2 | Q1 | 4 | 16÷4=4 | ✅ | — |
| | Q2 | 8 | 24÷3=8 | ✅ | — |
| | Q3 | 8 sub_q | 40÷5=8 sub_q(**小題** case) | ✅ | AI 自報「每題」拿不準 flag |
| | Q4 | 4 | 20÷5=4 | ✅ | — |
| s3 | Q1 | **13** | 39÷3=**13** | ✅ | **對齊 round 2 真實(Q1-5 phantom 消失)**|
| | Q2 | **17** | 17÷1=**17** | ✅ | 對齊 round 2 真實 |
| | Q3 | **11** | 44÷4=**11** | ✅ | 對齊 round 2 真實 |

10/12 derived = leaf;2 個 mismatch 都是真實 audit(非誤報)。

### 12.4 🚨 重大意外副作用 — s3 v0.7 raw 結構 = round 2 真實

| s3 round | Q1 | Q2 | Q3 | 總 pos | 評 |
|---|---|---|---|---|---|
| Day 3 round 1 raw(v0.5 prompt)| 14(過拆)| 17 | 11 | 42 | Q1-2 過拆,Q1-5 phantom |
| v0.6 Phase G raw(v0.6 prompt)| 20(嚴重過拆)| 17 | 11 | 48 | 矯枉過正 |
| **v0.7 raw(v0.7 prompt)** | **13** | **17** | **11** | **41** | **= round 2 真實!Q1-5 phantom 消失** |
| Day 3 round 2 修正 ground truth | 13 | 17 | 11 | 41 | — |

**可能機制**(假設待後續樣本驗證):
- 加 scoring extraction 後 AI 心智上「scoring derived pos 數」跟「視覺拆題 pos 數」對齊
- AI 內部 ground truth 信號(卷面印的配分)壓制過拆 / phantom 傾向
- **ground truth 信號比 v0.6 指令 prompt 更有效**(對齊 v0.6.1 教訓:不能靠 prompt 教模型拆題)

但 **driver C1 self_check_inconsistent retry x2 都 fail**(AI 自報 detected=62 vs leaf=41,內部不一致),`result.success=false` → 跳過 canonicalize/applyC1cFlags → 沒落地。**v0.7 拆題對是對,但機制 block**。

### 12.5 v0.7 spec §5.2 驗收

| # | 期望 | 實際 | 通過? |
|---|---|---|---|
| #1 s3 必須被 C1c flag | C1c 觸發 s3 | driver C1 fail 提早 BLOCK → C1c 沒跑;**手動 validateC1c 也 ok=true**(s3 raw 結構意外對齊 round 2 真實,不該 flag)| ❌ **沒達**(理由是 v0.7 prompt 副作用讓拆題變對了)|
| #2 s2 / 第 38 回 不該誤報 | 乾淨卷不亂 flag | s2 ✅ 0 mismatch;第 38 回 ⚠️ 2 flag(Q1 +1 真實拆題誤、**Q2 -4 真實月曆圈漏抓 audit**)| 部分達(flag 都有意義)|
| #3 3 case types 都觀察到 | 格/小題/null 都 | 「格」11/12 ✓;「小題」s2 Q3 ✓;**「null」本批 3 paper 全無**(都有 per_unit_points) | 部分達(null 留下次)|

### 12.6 結論 + v0.7.1 候選(留下次)

**Phase 7 收穫**:
1. ✅ C1c 機制本身正確運作
2. ✅ scoring extraction 12/12 抽對(同義詞 normalize OK)
3. ✅ bonus:第 38 回 Q2 月曆圈漏抓被自動 surface
4. ⚠️ s3 v0.7 raw 結構意外變對(prompt 副作用,好的方向)
5. 🚨 driver C1 fail block 機制 = s3 結構最好卻 driver 報 fail

**v0.7.1 候選**(對齊 PROJECT_HISTORY §10 優先 7 ⭐ NEW):
- Driver `runWithRetry` fail 後仍 run canonicalize/applyC1cFlags(leaf 結構不受 self_check fail 影響)
- 或加 fallback「leaf 完整 + scoring 對齊 → success-with-warning」
- 不改 prompt(嚴守 v0.6.1 教訓)
- 不改 validator C1(內部一致檢查仍有價值)

**樣本擴充建議**:
- 需要 `per_unit_type=null` case 卷子(只給總分,不分小題)驗證 C1c Case 3
- 需要更多複雜卷(含圖標記、跨頁)驗證 v0.7 prompt 副作用是否 generalizable

---

## 13. Day 6 Phase G — v0.7.1 driver/route caller fallback 落地(2026-06-04)

對應 §12.5 driver C1 fail block 不協調 finding,落地 web Claude v0.7.1 spec(對齊 SPRINT_B_B1_PROMPT_DRAFT.md §8.18)。

### 13.1 落地內容

| 動作 | 段落 |
|---|---|
| `pass1-validate.js` 加 `hasFullC1cEndorsement(aiResult): boolean` helper(嚴於 `validateC1c().ok` — 要求每個 big_q 都被 scoring 主動覆蓋驗證 + 加總 = 100)| code |
| `PASS1_FLAG_REASON_SET` 加 `driver_fallback_self_check`(9 → 10 種)| code |
| `server/index.js` Pass 1 route `if (!result.success)` 內加 fallback path | line 1537-1597 |
| `scripts/diagnostics/run_sprint_b_b1_day3.mjs` driver `runPass1` 對稱 fallback | code |
| `run-logger.js` JSDoc enum 加 `fallback_success`(4 → 5 種)| code |
| smoke test 加 18 case(8 `hasFullC1cEndorsement` 直接測 + 7 fallback precondition 模擬)— **全過 126/126** | code |

### 13.2 Phase G 驗收

**dry simulation(0 cost)** — 用既有 §12 s3 v0.7 Phase 7 raw(success=false, endorsement=true)餵 driver fallback path:

```
Step 1: precondition 全中 (!success / self_check / parsed_ready / endorsement) ✅
Step 2: push driver_fallback_self_check flag → extraction_notes ✅
Step 3: canonicalize totals {3,15,42} / detected {3,15,62} → leaf {3,12,41} ✅
Step 4: applyC1cFlags 0 mismatch (endorsement 已驗) ✅
Step 5: 再呼叫 validatePass1Output → PASS ✅
Step 6: transformPass1Flags 認新 reason,row schema 11 keys 完整 ✅
```

**API regression(USD $0.20 / TWD 6.32;累計 ~TWD 44.5 / NT$200 gate 22.2%)** — s3 Pass 1 v0.7.1 重跑:

```
success: true
  attempt 1: validator_fail kind=self_check_inconsistent
  attempt 2: retry_success
結構: big_q=3  sub_q=18  pos=43
C1b canonicalize triggered: AI 自報 {3,17,58} → leaf {3,18,43}
C1c triggered 2 flag: Q1 derived 13 vs actual 14 / Q2 derived 17 vs actual 18
flag store: 7 row(含 4 ambiguous + 1 totals_canonicalized + 2 pos_count_mismatch_with_scoring)
```

**意外**:這次 attempt 2 retry success → **走 success path,fallback path 沒被觸發**。
- 結構 sq=18/pos=43 跟 §12 s3 v0.7 Phase 7 raw 的 sq=12/pos=41 **完全不同**(API 非決定性)
- 對齊 §12.5 「v0.7 prompt 副作用是隨機浮動」認識
- 這次驗到 success path + C1b canonicalize + C1c 真實 2 mismatch flag + JSONL retry_success

### 13.3 Accept 拍板(2026-06-04 user)

- fallback path 邏輯被 dry sim 6/6 + smoke 8 unit test 充分覆蓋
- 真跑 API 驗 success path 仍正常
- API 賭 fallback case 不可靠(每次 raw 結構不同),fallback path end-to-end 真跑驗證**留下次自然 fail case**
- 下一份卷實路由一起跑,可能有 self_check fail x2 case 順便驗

### 13.4 backup

- `logs/sprint-b-b1-day3-pass1-output-paper-s3-blueprint.v0.7-phase7.json` — §12 v0.7 Phase 7 原始 raw(succes=false, endorsement=true)
- `logs/sprint-b-b1-day3-pass1-output-paper-s3-blueprint.json` — 本次 v0.7.1 Phase G regression(success=true, retry_success)

---

*End of SPRINT_B_DAY3_RESULTS.md*
*Generated 2026-06-02 Sprint B Day 3 — 第 38 回真跑 + 人工複核完成*
*Updated 2026-06-02 Sprint B Day 3 Part 2 — s2 Pass 1 完成 / s2 Pass 2 blocked by Anthropic 529 / s3 pending(partial batch 中斷)*
*Updated 2026-06-03 Sprint B Day 3 Part 2 完整 — 529 緩解後 s2 Pass 2 過 + s3 完整(Pass 1 round 2 拆題迭代 + Pass 2 round 1 invalid + round 2 success);3 份對照彙整 + 強/中/弱 signals + s3 拆題誤導案例(§10.8)*
*Updated 2026-06-03 Day 4 Phase G — v0.6 C1b/C7b validator 保留 + Pass 1 prompt 強化 revert(矯枉過正);新洞見「每格 X 分 / 共 XX 分」推算 pos 數記入(§11.4,留 v0.7 / Pass 3 整合)*
*Updated 2026-06-04 Day 5/6 Phase 7 — v0.7 C1c 落地 + 3 paper Pass 1 重跑;C1c 機制驗證成功(scoring 12/12 抽對 + 第 38 回 Q2 月曆圈漏抓被自動 surface);**s3 v0.7 raw 結構意外對齊 round 2 真實**(scoring extraction 副作用);driver C1 fail block 機制與 C1c 不協調 → v0.7.1 候選(§12)*
*Updated 2026-06-04 Day 6 Phase G — v0.7.1 driver/route caller fallback 落地;`hasFullC1cEndorsement` helper + `driver_fallback_self_check` flag + `fallback_success` result_status enum;smoke 126/126 + dry sim 6/6;API regression(TWD 6.32,累計 ~TWD 44.5 / 22.2% gate)attempt 2 retry_success 走 success path 沒觸發 fallback;user 拍 Accept(fallback path 邏輯已被 dry sim + smoke 覆蓋)(§13)*
