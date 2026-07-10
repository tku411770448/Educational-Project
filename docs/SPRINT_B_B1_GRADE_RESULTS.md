# SPRINT_B_B1_GRADE_RESULTS — Pass 4 Grading Phase J n=3 (s2)

> **日期**:2026-06-04
> **量測卷**:s2 paper(「九、幾月幾日星期幾」單元 / `paper-s2-blueprint`)+ 3 份學生卷(`s2-stu-1` / `s2-stu-2` / `s2-stu-3`)
> **對齊 spec**:`docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 §7.2 4 個第一級指標 + §7.4 失敗 case 處理
> **執行 driver**:`scripts/diagnostics/run_sprint_b_b1_day3.mjs grade`(gitignored;`--no-db`,本機 JSON only)
> **prompt / spec / code**:本輪不改 `grader.js` / Pass 4 prompt(對齊 spec §7.3「第一輪先看 baseline,不預設要 X%」)
> **DB**:本輪不寫(對齊 spec §1.2 全程 `--no-db`)
> **狀態**:🟢 Phase J 跑通 n=3;Phase K(本檔)+ Phase L(`PROJECT_HISTORY.md` 更新)落地

---

## 1. 4 個第一級指標(對齊 spec §7.2 必並列 + §0.2 兩層分開報;**2026-06-04 post-ground-truth update**)

**真實紙本 pos 總數 = 24**(blueprint `paper-s2-blueprint` 全 pos)× 3 student = **72 grade decisions**;ground truth 由 user 對 6 張原圖人工核,落地 `logs/sprint-b-b1-grade-ground-truth-review.filled.md`(gitignored)。

| 指標 | 數值 | 公式 / 註 |
|---|---|---|
| 1. **轉錄準確度** | **68/72 = 94.44%** | AI `student_raw` === 學生實寫 / 總;4 個 AI 讀錯(stu-2 Q1-3-a `15` vs `13`、stu-3 Q1-1-b `二` vs `三`、stu-3 Q4-1-c/d `2`/`3` 對調)|
| 2-a. **批改準確度 baseline** | **59/72 = 81.94%** | code `verdict` 跟 ground truth verdict 一致 / 總;13 mismatch = 11 Finding A false negative + 2 Finding E false positive |
| 2-b. **批改準確度 post-Finding-A-fix** | **70/72 = 97.22%** | 修 `compareCheckbox` ○/× normalize 後;剩 2 個 stu-3 Q4-1-c/d false positive 排不掉(transcription 對調漏進 grading)→ 進 Finding E |
| 3. **needs_human 率** | **0/72 = 0%** | spec §0.3 預期偏高(非對稱保守);實際 0% → AI 不夠保守(見 §4 / §8)|
| 4. **Cost** | **TWD 5.97 / 3 張 = NT$1.99/張** | vs spec §7.1 預估 NT$3-6/張,實際在底(output 短;checkbox `○/×` 字數少)|

> **修正紀錄**(2026-06-04 post-ground-truth):本檔初版 §1 寫的「批改準確度 baseline 27/72 = 37.5%」算錯 metric — 那是「code 判 correct 比率」(% pos that code marked as correct),非 spec §7.2「code 跟 ground truth 一致率」(correct_verdict / total_pos)。本次 user 提供 ground truth 後修正為正確 **81.94%**(baseline)/ **97.22%**(post-fix)。詳 §8。

**Gate**:Phase J 跑 4 次 API(1 pre-flight mismatch + 3 s2 sequential)= **TWD 9.03**;累計 **TWD 53.53 / NT$200 = 26.77% gate**(vs spec §7.1 預估 27-32%,在底)

---

## 2. Pre-flight Mismatch(TWD 3.06 burned,user 上傳 paper-38 學生卷)

User 第 1 次上傳 6 張(`20260601_*`)經 AI 轉錄發現是 **`paper-38` 學生卷**(內容對照 logs/`paper-38-blueprint` Pass 1:Q1 筱荷生日 / Q2 4 月月曆君君 / Q3 5 月月曆治平 / Q4 5 人生日含「宇泰 1/30」),不是 s2。AI 主動在 `phase_1_alignment.self_check_notes` surface mismatch:

> 注意:圖片內容為第 38 回(九、幾月幾日星期幾),與 pos_list 描述的題目(Q1 日曆卡、Q2 7月月曆、Q3 11月月曆、Q4 生日排序)不符。圖片實際內容為:Q1(日曆卡片 2025/3/13 星期四)、Q2(4 月月曆)、Q3(5 月月曆)、Q4(筱珊等五人生日排序)。以下轉錄依圖片實際學生填寫內容為準。

但 G1/G2/G3/G6a validator **全過**(AI 強行 fit 24 pos 到實際圖片 → pos_id 對齊條件滿足,但語意全錯,Q2 student_raw 對著 s2 blueprint 7 月月曆 expected 比對 → 全 incorrect)。Code Claude 立即停 stu-2/3,user 重拍 s2 paper(`20260604_1332*` 6 張),stu-1 page1 視覺 confirm 為 s2(昨天/今天/明天日曆 + 7 月月曆 + 7/5 星期幾子題),Phase J 接續成功。

→ **抽出 Finding G8 候選**(§4)。stu-1 paper-38 mismatch 輸出 3 個 logs 文件保留為 v0.2 G8 spec evidence。

---

## 3. Hybrid Pass 2 `v07-hybrid` 建立(v0.2 lock-point #3 caveat 細節)

Phase J 跑前發現「s2 雙閘門已過」事實上是兩條不同 Pass 1 結構各自過一閘:

| 組合 | `hasFullC1cEndorsement` | 人工核可 expected | 問題 |
|---|---|---|---|
| Pass1 v0.7 + Pass2 v05-final | ✅ pass | ⚠ pos_id 對不上 | Q1-3-a/b 找不到 expected → 2 pos `expected_missing` needs_human;Q1-2-a/b expected 沒用 |
| Pass1 v05-final + Pass2 v05-final | ❌ no scoring → fail | ✅ aligned | precondition 卡住不讓進 |

差別:Pass 1 v0.7 把 Q1 拆 **3 sub_q**(Q1-1 昨天 / Q1-2 今天 0 pos / Q1-3 明天 2 pos),Pass 1 v0.5 拆 **2 sub_q**(Q1-1 昨天 / Q1-2 明天 2 pos)。明天 panel 在 v0.7 是 `Q1-3-a/b` / v0.5 是 `Q1-2-a/b` — 同 semantic 不同 ID。

**A2 hybrid 解決**(user 拍板):code-only remap,Node script 把 v05-final Pass 2 的 `Q1-2-a/b` 兩個 pos_id 改名為 `Q1-3-a/b`,其餘 22 pos 原封不動,加 audit summary。產出 `logs/sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v07-hybrid.json`(gitignored,one-off audit file)。0 API cost。

**驗收**:`hasFullC1cEndorsement(Pass1 v0.7) = true` + Pass1/Pass2 hybrid pos_id 交集 24/24 + 24/24 有非 null expected。

→ **抽出 Finding 5**(§6 backlog v0.2 自動 remap helper,避免下次手動)

---

## 4. Findings(4 主 + 1 取消 + 1 G8 候選 + 1 AI 保守度)

### Finding A:**`compareCheckbox` 沒處理 ○/× 中文標記**(HIGH / 11 個 false negative)

`server/lib/pass4-grader.js:82-99` 的 `compareCheckbox` 映射只認 `checked / ✓ / v / yes / y / 已勾` 跟 `unchecked / ✗ / x / no / n / 未勾`,**`○` 和全形 `×` 都不在 mapping**;台灣國小答題慣例 ○ = 對 / × = 錯,3 個學生 24 個 Q3 pos 全用 ○/× 填,全部 fallthrough `verdict=incorrect` + `comparator_notes='ambiguous state from raw'`。

跨 3 學生 11/24 (45.8%) Q3 pos 被誤殺(該 correct 判 incorrect):

| Student | 學生 ○/× 跟 expected.checked/unchecked 真實一致 | code 判 correct | False negative |
|---|---|---|---|
| stu-1 | 4 (Q3-3/4/5/6) | 0 | **4** |
| stu-2 | 4 (Q3-2/3/4/6) | 0 | **4** |
| stu-3 | 3 (Q3-1/6/8) | 0 | **3** |
| **合計** | **11** | **0** | **11** |

**Impact**:總分跨 stu 跌 55 pts(每 pos 5 分 × 11),拉低批改準確度 baseline 從 52.8% → 37.5%。

**修法**(對齊 spec §5.3 格式層 → normalize):`compareCheckbox` 加 mapping:
- `○` / `〇`(U+3007) → `'checked'`
- 全形 `×` / `╳` → `'unchecked'`(半形 `x` / `✗` 已涵蓋)

不改 Pass 2 acceptable(那是語意層;○/× 是純格式變體 = 表「對 / 錯」)。

### Finding B:**`compareCheckbox` incorrect 時 `points_awarded=null` 而非 0**(LOW / G4 不一致)

per-pos trace 顯示 Q3 全 8 pos `verdict=incorrect pts=null path=checkbox`;對照 Q1/Q2/Q4 exact incorrect 都 `pts=0`。違反 spec §4.1 G4「incorrect → 0(`per_unit_type='格'` 時)」。

不影響 total(`null` 不入 Σ → `Σ + incorrect=null` 跟 `Σ + incorrect=0` 結果相同);但若 G4 strict check enable,checkbox 會炸。

**修法**:`gradePos` 對 checkbox 路徑即時設 `points_awarded`(對齊 exact/acceptable 一致),或 Step 2 aggregate 統一處理。

### Finding C/D:**取消** — Q1-3-a 學生寫 15 vs expected 14 是真錯不是 paper 印刷固定

初看 stu-1 + stu-2 都寫 `15`,曾懷疑 paper 印刷固定值或 blueprint expected=14 錯。**stu-3 寫 `14`**,證實 paper 不印固定值 + Pass 2 expected=14 正確 + stu-1/2 是真實 student 算錯(可能 today 6/13 → 算成 6/15 而非 6/14)。

→ Pipeline 沒問題,blueprint expected 沒問題,純學生錯誤。

### Finding G8 候選:**`phase_1_alignment.self_check_notes` mismatch 偵測**(MEDIUM,從 §2 抽出)

AI 在 pre-flight mismatch 跑時主動 surface「圖片 ≠ pos_list」,但 G1-G6a validator 全過(AI 強行 fit 24 pos 到實際圖片)。User 損失 TWD 3.06。

**修法**:`validatePass4Transcription` 加 G8:`phase_1_alignment.self_check_notes` 內含關鍵詞(「不符 / 不一致 / mismatch / 不是 / 與 pos_list 描述」)→ return `{ kind: 'student_paper_mismatch_suspected', message: ... }`;`PASS4_VALIDATOR_KIND_SET` 擴一個 kind + `PASS4_FLAG_REASON_SET` 擴 scope=structure reason `student_paper_mismatch_suspected`。driver 看到此 kind 不 retry,直接 exit 1(對齊 spec §0.3 非對稱保守 + §7.4「BLUR 不 retry」精神)。

### Finding(AI 保守度):**Q1-3-a 模糊讀數字直接 transcribe 不 flag illegible**(MEDIUM)

stu-1 + stu-2 在 Q1-3-a「明天日期」格都讀出 `15`,但實際 expected `14`;stu-3 寫 `14`(對)→ 表示 paper 不固定。然而 stu-1/2 字跡可能有判讀空間(stu-1 page1 thumbnail 「15」字筆畫不完全清晰),AI 直接 transcribe 沒 flag illegible / ambiguous。spec §0.3 預期模糊 → `needs_human`,但本輪 AI 沒守住 → needs_human 率 0%(spec 預期偏高)。

**修法**:Pass 4 prompt 強化模糊判斷紀律(不確定的字 → student_raw=null + `extraction_notes.flagged_items` 加 illegible)。難測:過嚴 → 人工太多;過鬆 → AI 灌水。留 v0.2 Pass 4 prompt review。

---

## 5. 跨學生 per-pos verdict 結果

(per-student raw 落地 `logs/sprint-b-b1-grade-output-paper-s2-blueprint-{stu_id}.json`,本表彙整)

### stu-1 (43/100 baseline / 63/100 post-fix)

| 大題 | 預期分 | code 算 | correct | incorrect | needs_human | post-fix counterfactual |
|---|---|---|---|---|---|---|
| Q1 | 16 | 12 | 3(Q1-1-a/b, Q1-3-b)| 1(Q1-3-a `15` vs `14`)| 0 | 12 |
| Q2 | 24 | 21 | 7 | 1(Q2-1-a `五` vs `六`;7/5=Sat)| 0 | 21 |
| Q3 | 40 | **0** | **0** | **8** | 0 | **20**(Finding A 修後 4 correct;Q3-3/4/5/6 學生 ○/× 對 expected.checked/unchecked)|
| Q4 | 20 | 10 | 2(Q4-1-b/d 天蠍/獅子)| 2(Q4-1-a `2` vs `1` 雙魚;Q4-1-c `1` vs `2` 巨蟹)| 0 | 10 |
| **合計** | **100** | **43** | **12** | **12** | **0** | **63** |

### stu-2 (23/100 baseline / 43/100 post-fix)

| 大題 | 預期 | code | correct | incorrect | post-fix |
|---|---|---|---|---|---|
| Q1 | 16 | 8 | 2(Q1-1-a/b)| 2(Q1-3-a `15`, Q1-3-b `五`)| 8 |
| Q2 | 24 | 15 | 5 | 3(Q2-2-a `30`/Q2-2-b `三`/Q2-3-a `7`)| 15 |
| Q3 | 40 | **0** | **0** | **8** | **20**(Q3-2/3/4/6 救回)|
| Q4 | 20 | 0 | 0 | 4(寫 4/1/3/2 vs 應 1/4/2/3,降序排)| 0 |
| **合計** | **100** | **23** | **7** | **17** | **43** |

### stu-3 (33/100 baseline / 48/100 post-fix)

| 大題 | 預期 | code | correct | incorrect | post-fix |
|---|---|---|---|---|---|
| Q1 | 16 | 4 | 1(Q1-3-a `14` ✅)| 3(Q1-1-a `5`/Q1-1-b `二`/Q1-3-b `日`)| 4 |
| Q2 | 24 | 9 | 3 | 5(Q2-1-a/c/Q2-2-a/Q2-3-b/c)| 9 |
| Q3 | 40 | **0** | **0** | **8** | **15**(Q3-1/6/8 救回)|
| Q4 | 20 | **20** | **4**(全對)| 0 | 20 |
| **合計** | **100** | **33** | **8** | **16** | **48** |

---

## 6. v0.2 Backlog(對齊 spec §8.3 留待 v0.x bump)

| # | 項目 | 優先 | 影響面 |
|---|---|---|---|
| 1 | **A**: `compareCheckbox` 加 ○/× normalize mapping(以及其他國小常見 `正/反` `對/錯`)| HIGH | +20.8% 批改準確度 baseline |
| 2 | **B**: checkbox `points_awarded` 跟 exact/acceptable 一致(incorrect → 0 不 null)| LOW | G4 strict check 一致 |
| 3 | **G8**: `student_paper_mismatch_suspected` validator(自 AI `self_check_notes` 信號)| MEDIUM | 防 TWD 3-6 / mismatch 的浪費 + 非對稱保守 |
| 4 | **Pass 4 prompt 保守度 review**:模糊字 → needs_human 紀律 | MEDIUM | 對齊 spec §0.3 非對稱保守 + needs_human 率 >0% |
| 5 | **Pass 2 v0.5 → v0.7 自動 remap helper**:`buildHybridPass2(p1v07, p2v05)` → 避免下次手動建 hybrid | MEDIUM | 對齊 spec §7.1 caveat 預警;Sprint C 樣本擴充先決條件 |
| 6 | **E**(NEW from ground truth): False positive verdict 防護 — Pass 4 prompt 模糊字優先 needs_human / Q4 sorting 連填特別提示 / 或 G9 `transcription_notes` hedge 詞 validator | HIGH | 比 Finding A false negative 更危險(沒人 audit;違 spec §0.3 非對稱保守深層精神)|

---

## 7. Next Steps

1. **User 人工核 ground truth**(對齊 spec §7.2 G7):
   - 72 pos × 「AI `student_raw` 是否 = 學生真實寫的」→ 真實**轉錄準確度**
   - 72 pos × 「正確答案 vs AI/code 比對結果」→ 真實**批改準確度**(分開兩層,spec §0.2)
2. **Web Claude v0.2 spec review**:從本檔 §4 + §6 5 條 backlog 拍板 v0.2 改什麼
3. **`PROJECT_HISTORY.md` 更新**(Phase L):§10 優先 8 第 4 行 ⏳ → ✅;§14 加 2026-06-04 Phase J 條目
4. **不**改 `grader.js`(留 v0.2 spec review 後再動);**不** push origin/main(commit on `sprint-b/day5-end` backup branch)

---

## 8. Ground Truth Findings(post-user 人工核,2026-06-04 補)

User 對 6 張原圖逐 pos 人工核 72 grade decisions(轉錄 ground truth);verdict ground truth 由 code 自動 derive(real raw + expected,checkbox 套 ○/× → checked/unchecked normalize)。落地 `logs/sprint-b-b1-grade-ground-truth-review.filled.md`(gitignored,~7 KB)。

### 8.1 4 個 AI 轉錄錯(4/72 = 5.56%)

| Stu | pos_id | AI 讀 | 學生實寫 | expected | 性質 |
|---|---|---|---|---|---|
| s2-stu-2 | Q1-3-a | `15` | `13` | 14 | 數字 5/3 形近,AI 多 1 筆畫 |
| s2-stu-3 | Q1-1-b | `二` | `三` | 四 | 中文 二/三 一橫差 |
| s2-stu-3 | Q4-1-c | `2` | `3` | 2 | 數字對調(跟 Q4-1-d 對換)|
| s2-stu-3 | Q4-1-d | `3` | `2` | 3 | 數字對調(跟 Q4-1-c 對換)|

**模式**:Sonnet 4.6 vision 對相近字形(5/3、二/三、2/3)有 systematic confusion;在 Q4 sorting 1234 連填的 context 尤其容易對調(可能因 vision attention 局部 bounding 不準)。

### 8.2 13 個 grading mismatch(baseline,跟 ground truth verdict 不一致)

**11 個 Finding A false negative**(Q3 ○/× checkbox normalize gap):
- stu-1: Q3-3 / Q3-4 / Q3-5 / Q3-6
- stu-2: Q3-2 / Q3-3 / Q3-4 / Q3-6
- stu-3: Q3-1 / Q3-6 / Q3-8

**2 個 Finding E false positive**(transcription 對調漏進 verdict 灌水):
- stu-3 Q4-1-c: AI 讀 `2`(對調),expected `2` → code 判 correct;real 寫 `3` vs expected `2` → 真實 incorrect
- stu-3 Q4-1-d: AI 讀 `3`(對調),expected `3` → code 判 correct;real 寫 `2` vs expected `3` → 真實 incorrect

### 8.3 Finding E:**False positive verdict 從 transcription 對調漏進 grading**(HIGH)

stu-3 Q4 排序題,AI 把 c/d 兩格的 `3` `2` 對調讀成 `2` `3`,**剛好** match expected `2` `3`,code 算 correct(+10 pts),但學生實際寫錯。

**為何比 Finding A 更危險**(spec §0.3 非對稱保守深層精神):
- **False negative**(學生對被判錯):學生/家長會抱怨 → 自動暴露 → 老師 fix
- **False positive**(學生錯被判對):**沒人會發現** → score 灌水永遠不被 audit → 違背安親班「家長要相信」紀律
- 違反 spec §0.3「兩種代價不對稱 → comparator 應單向偏向 needs_human」

**修法候選**(v0.2 backlog #6,§6):
1. Pass 4 prompt 整體強化「對於 ambiguous 字形(2↔3、二↔三、5↔3)優先 `student_raw=null` + flag `illegible` 不直接 transcribe」紀律
2. Q4 排序型 sub_q 額外提示「sorting 連填 1234 易對調,不 100% 確定請 needs_human」
3. 或加 G9 validator(code 端):`transcription_notes` 含 hedge 詞(「字跡 / 像 / 看起來」)→ 強制 verdict=needs_human 不直接 transcribe

### 8.4 Post-ground-truth 真實 baseline score(對齊 spec §0.2「兩層分開報」)

| Student | Baseline(code 報) | 真實 baseline | post-Finding-A-fix(只修 ○/×)| 真實 post-fix |
|---|---|---|---|---|
| s2-stu-1 | 43 | 43 | 63 | 63 |
| s2-stu-2 | 23 | 23 | 43 | 43 |
| s2-stu-3 | 33 | **23**(Q4-1-c/d 真錯,code 報 +10 是 false positive) | 48 | **38**(同上 false positive 還在) |
| **n=3 平均** | 33.0 | **29.7** | 51.3 | **48.0** |

→ Code 自己的 baseline 33.0 比真實 baseline 29.7 高 **3.3 pts/學生**(stu-3 灌水 10 pts / 3);若不靠 user ground truth review,**grading 系統自己會自欺**(對齊 SPRINT_B_B1_PROMPT_DRAFT.md §3.5 v0.5「防自欺」紀律精神)→ 人工複核 sample 不是 nice-to-have 是必要。

---

*End of SPRINT_B_B1_GRADE_RESULTS.md*
*Phase J n=3 regression 2026-06-04 — 對齊 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 §7;1 次 pre-flight mismatch 抽 G8 候選 + 3 次 success 抽 Finding A B + 取消 Finding C D + AI 保守度;post-user ground truth 2026-06-04(晚)抽 Finding E(false positive verdict 比 false negative 危險)+ 修正 §1 baseline 算錯 metric;Cost TWD 9.03 / 累計 26.77% gate*
