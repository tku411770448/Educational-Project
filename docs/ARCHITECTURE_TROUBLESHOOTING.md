# ARCHITECTURE_TROUBLESHOOTING — 藍圖管線排查地圖

> 建立日期:2026-07-04(Jason 拍板 B 案)
> 性質:排查入口文件。只做三件事:責任分界、flag→環節對照、排查順序。
> 鐵則:本文件不重述邏輯細節。細節一律連到正典檔;
> 若本文件與正典檔矛盾,以正典檔為準,並回報修正本文件。

## 0. 正典來源(邏輯細節去這裡看)

| 環節 | 正典檔案 |
|---|---|
| Pass 1 拆格 / Pass 2 填答 | docs/SPRINT_B_B1_PROMPT_DRAFT.md |
| Pass 3 配分 | docs/BLUEPRINT_PASS3_PROMPT.md + docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4 |
| Pass 4 批改 | docs/SPRINT_B_B1_GRADE_DRAFT.md + docs/SPEC_tr1_accuracy_fixes.md |
| 連連看題型 | docs/SPEC_matching_pipeline.md |
| 術語 | docs/GLOSSARY.md |

## 1. 四趟 Pass 責任分界

| | 做什麼 | 明文禁止做什麼 |
|---|---|---|
| Pass 1 拆格 | 階層結構、格數、pos_id 命名、題型分類(sub_q.type / pos.kind)、位置文字描述、配分字樣抽取(僅供 C1c 格數交叉核) | 抽答案(驗證規則 C6);使用座標(鎖定拒絕項) |
| Pass 2 填答 | 只填每格 expected(exact / acceptable / checkbox / matching);以題號回填,不靠頁面位置 | 改 Pass 1 任何欄位(C5);從印刷字/相似題型/常識推測答案 |
| Pass 3 配分 | 抽版面配分標註 + 推理 publisher_points;pos 層由 server 後處理下放 | 自創題號 ID;把配分搬離 server 端計算(鎖定 #3) |
| Pass 4 批改 | 感知/判斷分離:AI 只轉錄(拿不到標準答案),程式比對給分 | AI 直接判對錯;模糊時猜「錯」(非對稱保守:必標 needs_human) |

## 2. 錯誤傳播方向與第一原則

- 錯誤單向傳播:Pass 1 → 2 → 3 → 4。上游錯,下游全錯且可能無 flag。
- Pass 1 漏格 = 最嚴重靜默錯誤:該格永遠不被批改、永遠不響任何 flag。
- 危險度排序:假性正確(case-4)> 漏判 > 過度保守。
- 因此:撞牆時永遠先驗 Pass 1 結構,再往下游查。

## 3. 症狀 → 先查哪一環

| 症狀 | 先查 | 說明 |
|---|---|---|
| 總分/配分不對 | Pass 3 | 注意:加總=100 只在回合層(2 頁)成立,單頁不必=100 |
| 某題整題沒被批改、無任何 flag | Pass 1 漏格 | 最嚴重靜默錯誤,對照空白卷逐格數 pos |
| 批到卷面上不存在的題 | Pass 1 幻格 | TR1 實測最大宗之一(62 筆) |
| 比對用的標準答案本身錯 | Pass 2 | 核對標答卷筆跡,確認非從印刷字推測 |
| 學生寫對被判錯 | Pass 4 | 先看轉錄(student_raw)再看 comparator normalize |
| AI 無 flag、很有信心、但錯 | case-4 | 不走 flag 佇列,走盲審佇列(軌道二範圍) |
| 連連看/圈選整批 needs_human | 結構缺口 | 題型未支援,非感知失敗;查 SPEC_matching_pipeline.md §0 |

## 4. flag / validator → 環節對照表

下表為 repo 現有 validator Set 的實抽(2026-07-04,基準 = 本分支開分支點 origin/main `4175b59`)。只列 repo 現有內容,未補想像值;行號指向定義所在。

**matching 擴充狀態**:連連看(matching)相關合法值 **已 merge 進 main**——`PASS1_KIND_SET` 的 `match_from`、`PASS1_TYPE_SET` 的 `matching`、`PASS2_EXPECTED_MODE_SET` 的 `matching`、`PASS2_FLAG_REASON_SET` 的 `matching_ambiguous`、`PASS4_COMPARATOR_FLAG_REASON_SET` 的 `matching_line_ambiguous` 皆在 main 內,無需另指 feature 分支。

### Pass 1 — `server/lib/pass1-validate.js`

| Set | 合法值 | 行號 |
|---|---|---|
| `PASS1_KIND_SET`(pos.kind) | `number` / `checkbox` / `match_from` | 19 |
| `PASS1_TYPE_SET`(sub_q.type,6 種) | `fill_with_printed_hint` / `fill_blank` / `fill_then_check` / `circle_choice` / `matching` / `unknown` | 23–30 |
| `PASS1_FLAG_REASON_SET`(10 種;AI-facing 僅 `unknown_type`/`ambiguous_pos_count`/`other`,其餘系統產出) | `unknown_type` / `ambiguous_pos_count` / `totals_canonicalized` / `scoring_not_divisible` / `pos_count_mismatch_with_scoring` / `sub_q_count_mismatch_with_scoring` / `single_pos_expected_but_multiple` / `scoring_total_mismatch` / `driver_fallback_self_check` / `other` | 41–52 |
| `PASS1_FLAG_SCOPE_SET` | `structure` / `big_question` / `sub_question` / `pos` | 55–60 |

### Pass 2 — `server/lib/pass2-validate.js`

| Set | 合法值 | 行號 |
|---|---|---|
| `PASS2_EXPECTED_MODE_SET`(expected.mode,或整個 expected=null) | `exact` / `acceptable` / `checkbox` / `matching` | 19 |
| `PASS2_FLAG_REASON_SET`(7 種) | `missing_from_answer_key` / `blank` / `illegible` / `ambiguous` / `matching_ambiguous` / `coverage_canonicalized` / `other` | 24–32 |

### Pass 3 — `server/lib/pass3-validate.js`

無 enum Set(無合法值列舉常數);Pass 3 驗證為配分數值/加總邏輯,非集合白名單。故此環節無 flag 對照 Set,配分細節見 §0 正典檔。

### Pass 4 — `server/lib/pass4-grading-validate.js`

| Set | 指向 | 合法值 | 行號 |
|---|---|---|---|
| `PASS4_TRANSCRIPTION_FLAG_REASON_SET`(6 種) | AI 轉錄端 | `illegible` / `blank` / `image_marking_out_of_scope` / `unknown_type` / `student_paper_mismatch_suspected` / `other` | 23–30 |
| `PASS4_COMPARATOR_FLAG_REASON_SET`(10 種) | 程式比對端 | `ambiguous_match` / `expected_missing` / `image_marking_out_of_scope` / `illegible` / `blank` / `sub_q_mixed_verdict` / `sorting_high_risk_swap` / `transcription_uncertain` / `matching_line_ambiguous` / `other` | 36–47 |
| `PASS4_FLAG_SCOPE_SET` | 兩端共用 | `structure` / `big_question` / `sub_question` / `pos` | 49 |
| `PASS4_POS_VERDICT_SET` | 每 pos 判定 | `correct` / `incorrect` / `blank` / `needs_human` | 96 |
| `PASS4_SUB_Q_VERDICT_SET` | 每 sub_q 判定 | `correct` / `incorrect` / `needs_human` / `null` | 97 |
| `PASS4_MISMATCH_KEYWORDS`(G8 觸發:結構層 mismatch → 不 retry) | 觸發詞 | `不符` / `不一致` / `mismatch` / `與 pos_list 描述` / `不同版本` / `不同回次` | 60–67 |
| `PASS4_HEDGE_KEYWORDS`(G9 觸發:hedge → 強制 needs_human) | 觸發詞 | `字跡` / `像` / `看起來` / `接近` / `unclear` / `不確定` / `推測` | 70–78 |

> flag 分流消費端:`server/lib/grading-flag-store.js:15,26,29` 依 reason 屬 TRANSCRIPTION 或 COMPARATOR set 決定歸屬。

## 5. 排查標準順序(SOP)

1. 先讀 flag,用 §4 對照定位環節。
2. 無 flag 但結果錯 → 依 §2 懷疑 case-4,進盲審,不信 AI 自報信心。
3. 驗 Pass 1:pos 數、pos_id 與題號對齊、有無漏格/幻格。
4. 驗 Pass 2:expected 值對照標答卷筆跡。
5. 驗 Pass 3:回合層加總=100、下放邏輯。
6. 最後才驗 Pass 4:轉錄 → comparator。
