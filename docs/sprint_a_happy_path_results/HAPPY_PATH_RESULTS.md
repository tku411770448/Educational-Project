# Sprint A Happy Path 結果報告

> **建立日期**:2026-05-28
> **Sprint 階段**:Sprint A Day 5+ Happy Path(批改正確性驗證階段)
> **狀態**:✅ **4 條收尾條件全達標**
> **前置文件**:`docs/SPRINT_A_KICKOFF.md`(完工標準)、`docs/SPRINT_A_INTERFACE_CONTRACT.md` §11(Day 5 validator 收斂)、`docs/PROJECT_HISTORY.md` §8 #15/#16/#19/#20(本次直接相關鎖定)
> **驗證樣本**:4 份對抗式選樣 baseline(`pivot-23-paper-mixed-01` ~ `mixed-04`)+ 1 份歷史全對 baseline(`pivot-23-paper-allcorrect-01`,row #17,只進 validator 驗證未進複核)

---

## 1. 摘要

Sprint A Happy Path 4 條收尾條件全部達標:

| 收尾條件 | 目標 | 實測 | 狀態 |
|---|---|---|---|
| 逐題二元一致率(對齊鎖定 #20, line 338) | > 60% | **95/96 = 98.96%** | ✅ 大幅超越 |
| 錯答抓取率 | 6 題抓 ≥ 4(66.7%)| **27/28 = 96.4%** | ✅ 大幅超越 |
| Mode #24 `judgment_without_reference` | 不再觸發 | 4 份全 0 觸發 | ✅ |
| Mode #25 `extraction_count_drift` | 不再觸發 | 4 份 phase_1 detected=24 全對齊 blueprint | ✅ |

**唯一一筆 miss**:mixed-01 Q1-1-b(候選 mode #26 `hallucinated_student_answer`,僅 1 份觸發,對齊鎖定 #19, line 337 不正式定義,留 Sprint B)。

---

## 2. 4 份樣本二元一致率表

| sample | status | 一致數(/24) | 一致率 |
|---|---|---|---|
| mixed-01 | failed(舊 validator 卡 sum,ai_result 完整)| 23/24 | 95.8% |
| mixed-02 | reviewed | 24/24 | 100% |
| mixed-03 | failed(舊 validator 卡 sum,ai_result 完整)| 24/24 | 100% |
| mixed-04 | reviewed | 24/24 | 100% |
| **合計** | | **95/96** | **98.96%** |

---

## 3. 錯答抓取率計算

定義:
- 「學生真實錯」= 人類複核後判定該 pos 答案不正確的數量
- 「AI 抓到」= AI 判 is_correct=false 且 human_verdict=ai_correct 的數量(即 AI 抓對且人類確認)
- 公式:抓取率 = AI 抓到 / 學生真實錯

| sample | 學生真實錯 | AI 抓到 | 漏抓 | 抓取率 |
|---|---|---|---|---|
| mixed-01 | 12 | 11 | 1(Q1-1-b 幻覺學生答案)| 91.7% |
| mixed-02 | 9 | 9 | 0 | 100% |
| mixed-03 | 5 | 5 | 0 | 100% |
| mixed-04 | 2 | 2 | 0 | 100% |
| **合計** | **28** | **27** | **1** | **96.4%** |

對齊 `docs/SPRINT_A_KICKOFF.md` 收尾條件「6 題抓 ≥ 4」(66.7% threshold)→ **96.4% 大幅超越**。

---

## 4. 唯一 miss 案例詳述:mixed-01 Q1-1-b

### 觀察事實
| 欄位 | 值 |
|---|---|
| sample_label | pivot-23-paper-mixed-01 |
| pos_id | Q1-1-b |
| kind | number |
| expected_answer (from blueprint) | `32` |
| student_answer_observed (AI 抽出) | `32` |
| is_correct (AI 判定) | `true` |
| 學生真實作答 (人類複核) | **空白(未作答)** |
| human_verdict | `ai_wrong` |

### Failure mode 對應
- **候選 mode #26 `hallucinated_student_answer`**:學生位置空白,AI 在無學生筆跡情況下幻覺出答案,且該幻覺答案剛好等於 expected → 判 is_correct=true
- 比 #21 `incomplete_answer_extraction` 更隱形:#21 是「漏抽部分位置」、#26 是「無中生有出符合期望的答案」
- 兩者共通特性:**AI 「碰巧判對」 → 一致率指標抓不到,但實際 AI 是錯的**

### 鎖定 #19 對齊判定
`docs/PROJECT_HISTORY.md` §8 #19, line 337 明文「新增 mode 必須以同等嚴格的證據(**2 份以上對抗式樣本重複觸發**)才能正式定義」。

當前狀態:
- mixed-01 Q1-1-b:1 份觸發 ✓
- mixed-02 / mixed-03 / mixed-04 / allcorrect-01:**未觸發** ✗

→ #26 仍為**候選 mode**,**不正式進 failure mode 知識庫**。

### Sprint B 接手建議
- 設計更多「故意空白 + 預期答案剛好是高機率猜測」的對抗樣本(例如數列填空,前後都是數字,空白格用後印當答案的 case)
- 累積至少 2 份重複觸發證據後正式定義 #26
- 對應 prompt v2 觀察事實:Phase 2 規則 line 117 已強制「只有學生筆跡才能填入 student_answer_observed」、line 124 已寫「學生完全沒寫 → student_answer_observed = """」— 但 mixed-01 Q1-1-b 顯示這條 prompt 規則仍會被 v2 在「空白位置 + 後印強誘」下 violate
- Sprint B 可評估是否強化 Phase 2 對空白位置的處理,但具體方案留 Sprint B 設計

---

## 5. 已知技術債(不影響本次收尾,留 Sprint B)

### 5.1 validator 修正未上 production
- Step 3b 在本地修了 `server/lib/grading-prompt-v2.js` `validateV2Output()`(`binary_judgment_invalid` 取代 `points_sum_mismatch`),**未 commit、未 push**
- Railway production 仍跑舊 validator
- 結果:user 在 production UI 手動觸發 4 份 grading,**mixed-01 / mixed-03 撞舊 validator `points_sum_mismatch` 而 fail**(AI 算錯 score)、**mixed-02 / mixed-04 巧合 AI 算對 score 而 pass**
- 但:fail 之前 server 已寫入 ai_result(`server/index.js` line 1119-1130 §4.3 統一規則),所以 4 份的 phase_3_judgments 都完整保留
- 二元一致率資料**不受影響**;只有「UI 人類複核流程」對 mixed-01 / mixed-03 走不通(status=failed 不顯示複核 UI),故走路線 III(非 UI 複核)— 直接從 DB 拉 ai_result 對表
- **強調**:validator pass/fail 只反映 score 對帳,與 phase_3_judgments 的批改正確性無關。4 份的二元判定資料品質一致,不因 status 不同而有別
- **Sprint B 接手**:Step 3b 改動的 commit/push 時機由使用者拍板(對齊鎖定 #17「v1 不上 production」精神,v2 validator 是否、何時上 production 屬獨立決策)。push 前 production 仍跑舊 validator,承擔 points_sum_mismatch 風險

### 5.2 配分層 bug(positional bias / AI 算錯 score)
- 對齊 `docs/SPRINT_A_INTERFACE_CONTRACT.md` §11.4, line 863 + `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4.9 已知 positional bias caveat
- AI 偶爾 score 算錯(mixed-01 sum=56 vs score=54、mixed-03 sum=80 vs score=75),`§9.2` 餘數公式 AI 沒 100% 遵守
- Sprint A 階段對齊鎖定 #20(`docs/PROJECT_HISTORY.md` §8 #20, line 338「Happy Path 不被配分歸屬精度污染」),score 不作為通過/失敗判定
- **Sprint B 接手**:game_points 計算時依鎖定 #16(`docs/PROJECT_HISTORY.md` §8 #16, line 334)改用 `count(is_correct=true) / total × base_points`,可同時重新評估 prompt §9.2 餘數公式是否還要留

### 5.3 候選 mode #26(本報告 §4)
- 已詳述,Sprint B 累積證據

---

## 6. 交互參照

### 鎖定決策(`docs/PROJECT_HISTORY.md` §8)
- **#15**, line 333 — 對抗式選樣紀律(本次 4 份 mixed = 對抗組合 ✓)
- **#16**, line 334 — 點數公式「對題數 / 總題數 × base_points」(Sprint B 接手)
- **#19**, line 337 — Failure mode 新增門檻「2 份對抗樣本重複觸發」(#26 候選未達)
- **#20**, line 338 — 逐題一致率 = 二元判定一致率(本報告主指標公式)

### Sprint A 介面合約(`docs/SPRINT_A_INTERFACE_CONTRACT.md`)
- **§11**, line 827 — Sprint A Happy Path validator 收斂(Day 5)
- **§11.3**, line 850 — Step 3b 落地 diff 摘要
- **§11.4**, line 863 — 留 Sprint B 處理(對齊 #16)
- **§11.5**, line 874 — dry-run 驗證 PASS

### Sprint A 啟動文件(`docs/SPRINT_A_KICKOFF.md`)
- 收尾條件原文:第 1+第 2 份 baseline 重跑,#24 / #25 不再觸發,逐題一致率 > 60%、錯答 6 題抓 ≥ 4

### 相關 Day 4 W4 retro(`docs/sprint_a_day4_w4_results/W4_RETRO.md`)
- 配分層三盲點 — Day 5 已修盲點 3(同義反覆 sanity)+ 部分修盲點 1/2(留 Sprint B)

---

## 7. Sprint A Happy Path 階段結束

對齊 `docs/SPRINT_A_KICKOFF.md` 完工標準,Sprint A Happy Path 階段宣告**收尾達標**。

下一步(等使用者拍板,**本報告不做**):
- (a) commit + push Step 3b 改動讓 production 同步
- (b) 進 Sprint A 收尾後階段(可能是 Day 6 配分層 / Sprint B 帳號系統)
- (c) 累積 #26 候選證據

---

*End of HAPPY_PATH_RESULTS.md*
*Generated 2026-05-28 Sprint A Day 5+ Happy Path 階段*
