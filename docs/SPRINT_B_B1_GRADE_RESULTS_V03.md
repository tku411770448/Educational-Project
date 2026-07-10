# SPRINT_B_B1_GRADE_RESULTS_V03 — Pass 4 Grading v0.3 Phase I n=3 (s2 re-regression)

> **日期**:2026-06-05
> **量測卷**:s2 paper(`paper-s2-blueprint` v07-hybrid,**雙閘門完成**:Gate 1 `hasFullC1cEndorsement=true` + Gate 2 Phase H 2026-06-05 24/24 expected 人工核可)+ 3 份學生卷(2026-06-04 拍照,Phase J 已視覺驗證為 s2 paper)
> **對齊 spec**:`docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3 §7.2 4 個第一級指標 + §2.3 Step 1.5/1.6 + §0.3 false positive 防護 + **§2.3 caveat 「條件式 cascade 對 confident-misread-無-flag 無效;單次「讀對」不算殘縫關閉」**
> **執行 driver**:`scripts/diagnostics/run_sprint_b_b1_day3.mjs grade`(gitignored;`--no-db`,本機 JSON only)
> **prompt / spec / code**:不改(Phase B-D commit `7f4e690` 已落地 v0.3 code;Phase E-G commit `83d7bed` 落地 helper + driver + smoke)
> **DB**:本輪不寫(對齊 spec §1.2 全程 `--no-db`)
> **狀態**:🟢 Phase I 跑通 n=3;Phase J(本檔)+ Phase K(`PROJECT_HISTORY.md` 更新)落地;**Finding E 殘縫未測到 ≠ 殘縫關閉**(對齊 §2.3 caveat)

---

## 1. 4 個第一級指標(對齊 spec §7.2 set-builder formula + §0.2 兩層分開報)

**真實紙本 pos 總數 = 24**(blueprint `paper-s2-blueprint` 全 pos)× 3 student = **72 grade decisions**

| 指標 | v0.3 數值 | vs v0.2(Phase J) | 公式 / 註 |
|---|---|---|---|
| 1. **轉錄準確度** | **70/72 = 97.22%** | v0.2 final 68/72 = 94.44% (**+2.78%**) | `|{pos: AI.student_raw == GT.real_raw}| / |Pos|`(對齊 spec v0.3 §7.2 set-builder formula)。**2026-06-06 user 人工核**:6 個 AI 主動 null+illegible case **全 `o`**(user 拍板「AI 找出來再次確認接近人類辨識度;判讀猜測都接近實際狀態」);非 illegible 66 pos = Phase J v0.2 ground truth(stu-2 Q1-3-a `15` vs real `13` confident-misread 殘縫仍是 transcription 錯,stu-3 Q1-1-b 同) |
| 2-a. **批改準確度 baseline** | **64/72 = 88.89%** | v0.2 final 59/72 = 81.94% (**+6.95%**) | `|{pos: code.verdict == GT.verdict}| / |Pos|`;8 個 mismatch 全是「code=needs_human, GT=correct/incorrect」(過度保守 trade — 對齊 spec §0.3「false positive > false negative > over-conservative」危險度順序):6 illegible(stu-1/2 Q2-3-c + stu-3 Q2-3-b/c + Q4-1-c/d)+ 2 cascade-only(stu-3 Q4-1-a/b 被 cascade 一起變 needs_human 但實 raw 跟 expected 一致)|
| 2-b. **v0.3 vs v0.2 trade-off 全貌** | False positive: **0** ✅;False negative: **0** ✅(F1=1c 徹底修);Over-conservative: 8(留人工)| FP: 2(stu-3 Q4-1-c/d 灌水)/ FN: 11(Q3 ○/× normalize gap)/ Over-conservative: 0 | **v0.3 用 8 個過度保守 trade 掉 2 灌水 + 11 誤殺**;完全守住 spec §0.3 v0.3 深層精神(false positive > false negative > over-conservative)|
| 3. **needs_human 率** | **8/72 = 11.1%** | v0.2 0/72 = 0% | spec v0.3 §0.3 預期偏高(15-20% 在底);實際 11.1%(stu-1: Q2-3-c × 1;stu-2: Q2-3-c × 1;stu-3: Q2-3-b + Q2-3-c + Q4 cascade × 4 = 6)|
| 4. **Cost** | **TWD 6.57 / 3 張 = NT$2.19/張** | v0.2 NT$1.99/張 | vs spec §7.1 預估 NT$3-6/張,**仍在底**;v0.3 input_tokens 從 7441 → 8621(+16% 因 prompt 加 F4 保守度紀律段)|

**📌 User 拍板 2026-06-06**:**v0.3 目前紀律嚴謹是好的,應該保留**(不放寬 F4)。理由:「AI 找出來再次確認接近人類辨識度,已經接近人類默默接受不標準字跡的判斷力」。F4 紀律 + Step 1.6 cascade 留人工的 8 個 case 不算「過度敏感」— 是 design intent 對齊 §0.3 false positive > false negative > over-conservative 危險度順序的正確選擇。

**Gate**:Phase I 4 個 attempts × 3 success = TWD **6.57**;累計 v0.2 53.53 + v0.3 6.57 = **TWD 60.10 / NT$200 = 30.05% gate**(對齊 spec §7.1 預估 27-32%,**完美收尾在底**)

---

## 2. v0.3 vs v0.2 跨學生 baseline 對比

| Student | v0.2 baseline | v0.3 baseline | 差 | 主要變動 |
|---|---|---|---|---|
| s2-stu-1 | 43/100 | **60/100** | +17 | Q3 +20(F1=1c ○/× 救 4 false negative);Q2-3-c -3(F4 紀律 → illegible needs_human) |
| s2-stu-2 | 23/100 | **40/100** | +17 | Q3 +20(F1 救 4 false neg);Q2-3-c -3(F4 illegible) |
| s2-stu-3 | 33/100 | **28/100** | -5 | Q3 +15(F1 救 3 false neg);Q2-3-b -3 + Q2-3-c -3(F4 illegible × 2);**Q4 -20**(sorting cascade 因 Q4-1-c/d AI illegible 觸發 → 整 sub_q 4 nh)|
| **平均** | 33.0 | 42.7 | +9.7 | v0.2 平均含 stu-3 灌水 +10 false positive(Phase J Finding E);v0.3 平均不再含此灌水 |

---

## 3. v0.3 三層改善 surface(實證)

### 3.1 F1=1c:`compareCheckbox` ○/× normalize(HIGH,救 Phase J 11 false negative)

跨 3 學生 Q3(8 sub_q × 3 stu = 24 checkbox 判定):
- **Phase J v0.2**:24/24 全 incorrect(○/× fallthrough → matched='incorrect',實際 11 個是 false negative)
- **Phase I v0.3**:救回 11 個 false negative,Q3 score 從 0 → 20/20/15(stu-1/2/3)

每 stu Q3 跨 sub_q 細節:
- stu-1:Q3-3/4/5/6 v0.2 false neg → v0.3 correct(對齊 GRADE_RESULTS.md §8.2 預測 4 個 false neg 救回)
- stu-2:Q3-2/3/4/6 v0.2 false neg → v0.3 correct(對齊 GRADE_RESULTS.md §8.2 預測 4 個)
- stu-3:Q3-1/6/8 v0.2 false neg → v0.3 correct(對齊 GRADE_RESULTS.md §8.2 預測 3 個)

**F1=1c 成功 1:1 對齊 GRADE_RESULTS.md §8.2 預測**。

### 3.2 F4:保守度 prompt 紀律(MEDIUM,Q2-3-c cross-stu 穩定觸發)

stu-1 Q2-3-c notes(v0.3):
> 字跡潦草,數字形狀難以確定,看起來可能是「70」或「20」,**無法確定讀數,不以 context 推理,標記 illegible 留人工判讀**

stu-2 Q2-3-c notes(v0.3):
> 字跡潦草,視覺上難以確定是「20」還是「70」,**無法安全轉錄,標記 illegible 留人工確認**

stu-3 Q2-3-b notes(v0.3):
> 字跡在圖片中難以確認,看起來像12但視覺上不能100%確定,**標記為 illegible**

對比 Phase J v0.2 stu-1 Q2-3-c notes(違反 §0.3 反例):
> 字跡看起來像 70 但**結合月曆判讀為 20**,保留原樣轉錄所見字形為 20

→ **F4 紀律對「視覺相近字形」(2/3, 5/3, 等)成功觸發 self-illegible**;v0.3 AI 明顯改變行為,從「context 推理 disambiguate」→「不以 context 推理,標 illegible」。Cross-stu 4 次穩定 hit(stu-1 Q2-3-c / stu-2 Q2-3-c / stu-3 Q2-3-b + Q2-3-c)。

### 3.3 Step 1.6 sorting cascade(F2 主修,stu-3 Q4 觸發 — 但**不是 confident-misread case**)

stu-3 Q4:
- AI 讀 Q4-1-a=`1` Q4-1-b=`4` Q4-1-c=null+illegible Q4-1-d=null+illegible
- AI Q4-1-c/d notes:「字跡難以確認,**看起來像2或3,視覺上無法100%確定,標記為 illegible**」
- Step 1.6 isSorting(Q4-1) = true(純結構偵測,跨 `per_unit_type='格'`)
- Step 1.6 cascade 因 Q4-1-c AI illegible 旁路 3 觸發 needs_human → 整 Q4-1 sub_q cascade
- 結果:Q4-1-a/b/c/d 全 needs_human + comparator_path=`sorting_high_risk_swap`

**從 v0.2 vs v0.3 對比**:
- v0.2 Phase J:Q4-1-c AI=`2` Q4-1-d AI=`3`(對調,**自信讀,沒寫 hedge / illegible**)→ code 算 correct → false positive 灌水 +10 pts(Finding E 原 case)
- v0.3 Phase I:Q4-1-c AI=null+illegible Q4-1-d=null+illegible(**這次 AI 守住紀律標 illegible**)→ cascade 觸發 → needs_human × 4

→ **stu-3 Q4 v0.3 結果不會灌水**,但**這次成功是因 AI 守住紀律,不是 cascade 處理掉了 confident-misread**(對齊 §2.3 caveat,詳 §6)

---

## 4. Confident-misread 殘縫顯露(stu-2 Q1-3-a 老實證據)

stu-2 Q1-3-a:
- v0.2 Phase J:AI=`15` Phase J ground truth 真實=`13` expected=`14`(三方都不同;AI ≠ real ≠ expected)
- v0.3 Phase I:AI=`15`(同 v0.2,沒改變)
- AI notes(v0.3):「明天日曆卡片中間大字日期括號內,**學生寫「15」**」— **沒 hedge keyword 沒 illegible flag**

對齊 §2.3 caveat:
- AI 自信讀「15」,沒任何不確定信號
- G9 hedge cascade 不會觸發(transcription_notes 沒 hedge keyword)
- Step 1.6 sorting cascade 不會觸發(Q1-3 sub_q 不是 sorting 且其他 pos 也沒 ambiguous)
- v0.3 prompt 紀律(F4)對「視覺相近 1/5 字形」**沒抓住** — AI 認為自己讀對了

**結果偶然 incidentally aligned**:
- expected=14 vs AI 讀 15 → code 判 incorrect
- expected=14 vs real(stu-2 真實寫)=13 → real verdict = incorrect
- code verdict == real verdict(都是 incorrect)→ 沒造成 false positive

但 transcription 仍錯(AI 讀 15 ≠ real 13)。

→ **這是「confident-misread 殘縫仍在」的直接證據**:v0.3 prompt 紀律對「AI 自信認為自己讀對」的 case 有天花板,sorting cascade 也只在 sub_q 內有 ambiguous 信號才觸發。

---

## 5. needs_human 細節(11.1% = 8/72)

跨 stu × pos:

| Student | needs_human pos | 觸發 path | 觸發原因 |
|---|---|---|---|
| stu-1 | Q2-3-c | needs_human(旁路 3)| AI 自報 illegible「字跡潦草...不以 context 推理」 |
| stu-2 | Q2-3-c | needs_human(旁路 3)| AI 自報 illegible「字跡潦草...無法安全轉錄」 |
| stu-3 | Q2-3-b | needs_human(旁路 3)| AI 自報 illegible「字跡疑似12 但無法100%確定」 |
| stu-3 | Q2-3-c | needs_human(旁路 3)| AI 自報 illegible「字跡疑似19 但無法100%確定」 |
| stu-3 | Q4-1-a | **sorting_high_risk_swap**(Step 1.6 cascade) | 整 sub_q cascade 自 Q4-1-c 觸發 |
| stu-3 | Q4-1-b | **sorting_high_risk_swap**(Step 1.6 cascade) | 整 sub_q cascade |
| stu-3 | Q4-1-c | **sorting_high_risk_swap**(Step 1.6 cascade) | AI 自報 illegible「像 2 或 3」→ 觸發 ambiguous → cascade |
| stu-3 | Q4-1-d | **sorting_high_risk_swap**(Step 1.6 cascade) | 整 sub_q cascade |

**模式**:
- 4 個 illegible 都觸發自 **F4 prompt 紀律**(AI 對視覺相近字形自報 illegible)
- 4 個 sorting cascade 都從 1 個 illegible(Q4-1-c)觸發 → 整 sub_q
- **G9 hedge keyword detection 本輪沒觸發**(沒 AI 寫 transcription_notes 含 hedge keyword 但 student_raw 非 null 的 case)

---

## 6. §2.3 caveat 老實話(對齊 user 拍板「不宣稱 Finding E 關閉」)

Phase I 結果**不能**用來證明 Finding E 殘縫關閉。理由:

### 6.1 stu-3 Q4 cascade 觸發是「AI 守紀律」,**不是** cascade 解決了 confident-misread

- 觸發條件:Q4-1-c AI 自報 `student_raw=null + illegible`
- v0.3 prompt F4 紀律對「視覺相近 2/3 字形」**這次** AI 注意到了
- 對比 Phase J:同一張紙同位置,AI v0.2 自信讀 `2`「沒任何 hedge 沒 illegible」造成灌水
- v0.3 Phase I AI 行為改變(可能因 prompt 紀律 + 隨機性 + API 非決定性多重因素)

### 6.2 stu-2 Q1-3-a 顯露殘縫仍在

- AI 自信讀「15」(實 13),沒寫 hedge 沒 flag illegible
- 跟 Phase J v0.2 同款 confident-misread 行為,**v0.3 prompt 紀律對這個 case 沒抓住**
- 偶然沒造成 false positive(因 expected=14,AI=15 / real=13 都不是 14 → 結果都是 incorrect)
- 但 transcription 錯誤本身仍在

### 6.3 API 非決定性 ≠ 確定性的修法

- 同樣 input 跑 2 次 AI 可能不同 output(對齊 v0.7.1 教訓 + spec §7.4)
- 下次重跑 stu-3,AI 可能又自信對調讀「2/3」沒 illegible → cascade 不觸發 → Finding E 灌水又會發生
- **單次「讀對」不算殘縫關閉**(對齊 §2.3 caveat + user 2026-06-05 拍板 (3))

### 6.4 結論:Finding E v0.3 狀態 = **「緩解」**

- **F1=1c**:解決 false negative(Q3 ○/× normalize gap)— **這個是徹底修了**(deterministic comparator)
- **F4 prompt 紀律 + Step 1.5 G9 + Step 1.6 sorting cascade**:對 Finding E false positive 是「緩解」— **依賴 AI 守紀律**(prompt 對 confident-misread 有天花板,cascade 條件式需 flag 才觸發)
- 殘縫 = confident-misread + no hedge/illegible flag + happens to match expected → 仍可能發生
- **沒測到 confident-misread case** ≠ **殘縫關閉**

---

## 7. 退路 / 重評時機(對齊 PROJECT_HISTORY §10 + spec §2.3 caveat,2026-06-05 user 拍板)

若日後資料證實殘縫成真,3 條退路(隨時可部署):
- **(a) 無條件 cascade**:任何 sorting sub_q 一律 needs_human(最簡 / 最安全 / 殺自動化)
- **(b) 攔「看起來對」的**:sorting sub_q 任一格判 correct → 整 sub_q needs_human(較聰明,只攔 high risk 組)
- **遠期**:二次獨立讀取 cross-validation(同題 2 個獨立 prompt / 模型分別讀,raw 不一致就 needs_human)

重新評估時機:
1. **Sprint C 擴 sample 時**:特別觀察「排序題被 AI 自信誤讀、卻沒任何 flag」的 case
2. **任何時候只要再現 1 次 confident-misread 假性正確**(code 算 correct + ground truth = incorrect + 0 hedge)→ 直接觸發改無條件 cascade
3. **Phase I 單次「讀對」不算證據**:本輪 Phase I 雖然 stu-3 Q4 沒灌水,但是 AI 守紀律 + API 非決定性的偶然結果,**不能說殘縫關閉**

---

## 8. v0.3 vs v0.2 跨學生 per-pos verdict 細節(摘要;full raw 在 logs/)

(per-stu raw 落地 `logs/sprint-b-b1-grade-output-paper-s2-blueprint-{stu_id}-v03.json`,本表彙整核心變動)

### stu-1 v0.3:60/100(v0.2 = 43,+17)

| pos | v0.2 verdict | v0.3 verdict | 變化說明 |
|---|---|---|---|
| Q2-3-c | correct(AI=20 違反 §0.3 用 context 推理) | needs_human(AI 自報 illegible) | F4 紀律生效 — AI 不再 context disambiguate |
| Q3-3 / 4 / 5 / 6 | incorrect(○/× fallthrough) | correct | F1=1c ○/× normalize 救 4 false negative |
| 其他 | 同 | 同 | 一致 |

### stu-2 v0.3:40/100(v0.2 = 23,+17)

| pos | v0.2 verdict | v0.3 verdict | 變化說明 |
|---|---|---|---|
| Q2-3-c | correct(AI=20 同 stu-1) | needs_human | F4 紀律 cross-stu 第 2 次 |
| Q3-2 / 3 / 4 / 6 | incorrect | correct | F1=1c 救 4 false neg |
| Q1-3-a | incorrect(AI=15) | incorrect(AI=15) | **同 — confident-misread 殘縫仍在(§4 老實證據)**|

### stu-3 v0.3:28/100(v0.2 = 33,-5)

| pos | v0.2 verdict | v0.3 verdict | 變化說明 |
|---|---|---|---|
| Q2-3-b | incorrect(AI=12 vs exp=13) | needs_human(AI 自報 illegible) | F4 紀律 |
| Q2-3-c | incorrect(AI=19 vs exp=20) | needs_human(AI 自報 illegible) | F4 紀律 |
| Q3-1 / 6 / 8 | incorrect | correct | F1=1c 救 3 false neg |
| **Q4-1-c** | **correct(AI=2 = exp=2 偶然 灌水)** | **needs_human**(AI 自報 illegible「像 2 或 3」) | **F4 紀律 + sorting cascade 觸發**;不再灌水但 §6 老實話:不是 cascade 解決了 confident-misread |
| **Q4-1-d** | **correct(AI=3 = exp=3 偶然 灌水)** | **needs_human**(cascade) | 同上 |
| Q4-1-a / b | correct(AI=1 / 4)| **needs_human**(cascade)| Q4-1 sub_q cascade 拉一起進 needs_human(條件式精神「整 sub_q 一起 needs_human 比個別判錯安全」的代價)|

---

## 9. v0.4 backlog(從 Phase I + ground truth review surface)

### 9.1 **🆕 NEW Product feature 候選**(2026-06-06 user surface):**illegible → 學生重寫 workflow**

> 「可以將目前的警覺度設為一個功能,請寫功課的學生回去寫工整後再來批改」(user 2026-06-06 拍板)

把 F4 + Step 1.5/1.6 illegible/needs_human detection 從「批改副作用」轉成「教學工具」:

- 學生寫不工整 → AI flag illegible / cascade → 系統發通知「字跡不清楚,請重寫第 X 題再交」
- **安親班 / 家長受益**:強迫學生養成工整書寫習慣(教學價值)
- **系統受益**:減少人工複核 needs_human 負擔(學生自己重寫,不留模糊 case)
- **雙贏設計**:比 v0.4 「放寬 F4 紀律」優越 — **保留 v0.3 strict discipline + 加 UX layer**(user 拍板「目前的紀律嚴謹是好的應該保留」對齊)

**v0.4 / B2 工作流落地候選**(等 Sprint C 後評估):
- (a) UI 通知:F4 illegible / cascade pos → 學生 App / 家長 line 通知「請重寫第 X 題」
- (b) 教師端:批改 dashboard 顯示「N 個學生有字跡 needs_human,等學生重寫」狀態
- (c) 重寫流程:學生重寫後 → 重跑 Pass 4(同 stitched 圖 / 或新照片)→ 期望 illegible 消失

### 9.2 其他 v0.4 backlog

1. **🚨 維持 v0.3 strict 紀律**(user 拍板 2026-06-06):**不放寬 F4 / G9 / sorting cascade**;紀律嚴謹是好的 trade-off,應該保留 — 對齊 spec §0.3 「false positive > false negative > over-conservative 危險度順序」深層精神
2. **無條件 sorting cascade fallback**:若再現 1 次 confident-misread 假性正確(stu-2 Q1-3-a 殘縫 evidence)→ 切 (a) 或 (b),參考 PROJECT_HISTORY §10 退路紀錄。**user 2026-06-06 拍板:殘縫嚴重時才動,非預設**
3. **二次獨立讀取 cross-validation**(遠期):部分排序題安全自動化的最強解法
4. **Pass 4 prompt 加 explicit 字形 hint**:v0.3 紀律對「2/3 對調」抓 50%(stu-3 hit, stu-2 Q1-3-a 1/5 沒抓);**user 拍板紀律維持** — 故 v0.4 不擴 prompt,等再現 confident-misread 假性正確 1 次再評估
5. **G9 keyword 集擴張**:本輪沒觸發 G9 任一 case(因 AI 走旁路 3 自報 illegible);v0.4 評估是否擴 keyword 集還是維持 7 詞(對齊 §10 retrigger 條件 — 等 case 出現再評)
6. **Pass 2 v0.5 → v0.7 helper Guard 2 SOP**:Sprint C 擴 sample 沿用(對齊 §6.3 helper 流程 + Phase H s2 為先例)

---

## 10. Next Steps

1. ✅ **User transcription ground truth review 已完成**(2026-06-06):70/72 = 97.22%(F4 6 illegible 全 o,確認紀律嚴謹是好的應該保留);verdict review 跳過(8 個 mismatch 全是 code=needs_human 過度保守 trade,公式可推不需逐個核)
2. ✅ **PROJECT_HISTORY §10 §14 同步**(Phase K + 本檔 amend)
3. ⏳ **Web Claude v0.4 spec review**(留待 confident-misread 殘縫再現 1 次後拍板,**不預設** — user 2026-06-06 拍板維持 v0.3 strict 紀律)
4. ⏳ **Sprint C 樣本擴充**(對齊 spec §9.3):先 paper-38 / s3 各跑 `build_hybrid_pass2.mjs` + Guard 2 → 再 Phase I-style regression
5. ⏳ **NEW Product workflow:illegible → 學生重寫**(2026-06-06 user surface,§9.1):配合 B2 上線時做 — 把 v0.3 警覺度變教學工具

---

*End of SPRINT_B_B1_GRADE_RESULTS_V03.md*
*Phase I n=3 regression 2026-06-05 — 對齊 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.3 §7.2 + §2.3 caveat 誠實版「條件式 cascade 對 confident-misread 無效;單次「讀對」不算殘縫關閉」;3 層改善 confirm(F1=1c 救 11 false negative + F4 紀律 4 次 hit + sorting cascade 1 次 hit 但是 AI 守紀律不是 cascade 處理掉殘縫);**confident-misread 殘縫仍在直接證據**(stu-2 Q1-3-a AI 仍自信讀 15);Cost TWD 6.57 / NT$2.19/張 / 累計 30.05% gate*
*2026-06-06 amend (transcription ground truth review 完成 + §1 final 數字 + §9.1 NEW product feature 候選):**轉錄準確度 70/72 = 97.22%**(+2.78% vs v0.2;6 illegible 全 o)/ **批改準確度 64/72 = 88.89%**(+6.95% vs v0.2;8 個 mismatch 全是過度保守 trade 對齊 §0.3 危險度順序)/ **user 拍板 2026-06-06 維持 strict 紀律不放寬**+ **NEW product feature**「illegible → 學生重寫」 workflow(把警覺度變教學工具,§9.1 backlog)*
