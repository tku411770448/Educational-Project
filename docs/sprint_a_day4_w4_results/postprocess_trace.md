# Sprint A Day 4 W4 — Pass 3 Post-process Trace

> 建立日期:2026-05-27
> 對應:`pass3_raw.json`(第一次)+ `pass3_raw_retry.json`(retry,L5 補)
> 對齊 BLOCK_2_w4_review_checklist.md §4 + §5 + §6

---

## 0. Retry 紀錄(對齊使用者裁示走 (b) 變體 — multi-turn retry)

### 0.1 第一次 API call 結果

- §3 11 條:**10 pass + 1 fail**
- Fail:L5 `sum_check` 缺 `missing_big_q_ids` key(只有 `sum` / `expected` / `notes`)
- 其他都對:JSON 格式 / ID 對齊 / source 枚舉 / 整數

### 0.2 為什麼選 multi-turn retry,不手動補

對齊塊 2 §4.5「不修改 Pass 3 raw 輸出」紀律。手動補 `missing_big_q_ids: []` 是改 raw,違反 audit trail 原則。multi-turn retry 讓 AI 自己重輸出完整 JSON,raw 一/raw 二都保留,符合紀律。

### 0.3 Follow-up 訊息(原樣)

```
你的 sum_check 缺了 missing_big_q_ids 欄位。

依 prompt 規格,sum_check 必須含四個 key:sum / expected / missing_big_q_ids / notes。
missing_big_q_ids 是陣列,列出所有 publisher_points: null 的 big_q_id;
若沒有任何 big_q 是 null,填空陣列 []。

請重新輸出完整 JSON(三段:explicit_marks / interpreted_points / sum_check),
sum_check 必含四個 key。其他內容若無事實變更,維持原樣。

絕對不可違反:直接以 { 開頭,以 } 結尾,不加 markdown / preamble。
```

### 0.4 Retry 結果

- §3 11 條:**全 pass / N/A**(L5 補上 `missing_big_q_ids: []` 空 array)
- 後處理用 retry raw;第一次的 `pass3_raw.json` 保留不動 = audit trail

---

## §4 Server 後處理

### §4.1 big_q → sub_q 下放

- Q1: big_q=14 + sub_q 都有 (sum=6 ⚠️ 不等於 big_q) → 不動,以 Pass 3 為準
- Q2: big_q=6 + sub_q 都有 (sum=4 ⚠️ 不等於 big_q) → 不動,以 Pass 3 為準
- Q3: big_q=6 + sub_q 都有 (sum=6) → 不動,以 Pass 3 為準
- Q4: big_q=10 + sub_q 都有 (sum=4 ⚠️ 不等於 big_q) → 不動,以 Pass 3 為準

### §4.2 sub_q → pos 下放

- Q1-1: sub_q=2, 2 pos → [1, 1]
- Q1-2: sub_q=2, 2 pos → [1, 1]
- Q1-3: sub_q=2, 3 pos → [0, 0, 2]
- Q2-1: sub_q=2, 2 pos → [1, 1]
- Q2-2: sub_q=2, 2 pos → [1, 1]
- Q3-1: sub_q=6, 5 pos → [1, 1, 1, 1, 2]
- Q4-1: sub_q=2, 4 pos → [0, 0, 0, 2]
- Q4-2: sub_q=2, 4 pos → [0, 0, 0, 2]

### §4.3 Fallback 判斷

case A:全部 pos 都有 points,無 fallback 觸發

### §4.4 derived_page_points

derived_page_points = 20

### §5 過擬合 sanity check

- S1 derived_page_points > 0: ✓ (20)
- S2 pos.points_source 非 null: ✓
- S3 pos.points 非負整數: ✓
- S4 sum(pos.points) === derived_page_points: ✓ (sum=20, derived=20)

---

## Special Note:Q3 checkbox 配分歸屬歧義(對齊使用者 (b) 變體裁示 #6)

**事實:**
- Q3(第 3 大題:用 3 塊三角形可排出哪些圖形,圈出來)
- raw_text:「每個答案 2 分,共 6 分」
- structure 內 Q3-1 是 `circle_choice` 題型,展開為 **5 個 checkbox pos**(路徑 2 記法,對齊 `blueprints.metadata.notes`)
- 「共 6 分」÷ 2 = 3 個答案
- AI 在 `sum_check.notes` 自己 flag:「Q3 共有 5 個 checkbox answer_positions,2×5=10≠6,存在衝突;照實抽出,server 端請複核,可能只有 3 個正確答案計分(3×2=6)」

**§4.2 server 後處理實際落地:**
- Q3-1 publisher_points = 6 / 5 pos → floor(6/5)=1, remainder=1 → 分配 `[1, 1, 1, 1, 2]`
- server 把「6 分」均分到 5 個 checkbox pos(最後一個吃餘數)
- **不對齊「實際只 3 個 checkbox 正確選項該得分」的真實邏輯**

**為什麼仍走均分(對齊塊 2 §4 紀律):**
1. Pass 3 prompt 只到 sub_q 層,不涉及 pos
2. §4.2 後處理的均分公式不知道「哪些 checkbox 是干擾選項、哪些是正確答案」
3. 「哪些是正確答案」資訊在 `blueprint.expected`(Pass 2 抽),不在 `publisher_points`
4. 塊 2 §4 沒設計處理 checkbox 配分歸屬規則的邏輯;按現有規則跑均分

**對 W3 prompt / W1 設計的影響(供 web Claude 後續看):**
- 這是 W4 真實 case 第一次出現的「checkbox 配分歸屬」歧義
- 可能影響:
  - `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4 server 後處理規則(均分是否要對 `circle_choice` 特殊處理?例如只均分給 `expected=checked` 的 pos)
  - `BLUEPRINT_PASS3_PROMPT.md` §2 是否要主動推 sub_q.publisher_points 對齊 expected checkbox 數量
- W4 不下結論;記下供 W5+ 或 Sprint B 設計討論

**其他類似歧義(AI retry notes 也 flag,但 user 只強調 Q3):**
- Q2: structure 4 pos × 2 = 8 ≠ raw 6 分(AI 推測「unchecked checkbox 不計分」)
- Q4: structure 8 pos × 2 = 16 ≠ raw 10 分(AI flag「請複核哪些 pos 計分」)

兩者同 root cause(per-pos 2 分 vs per-sub_q 2 分語意混淆);server 後處理都走均分。

---

## §6 開放問題回填(對齊 BLUEPRINT_PASS3_PROMPT.md §6)

### §6.1 pivot-23-paper 卷面是 5 種型態的哪一種?

```
Pass 3 抽到的 explicit_marks 數量:4(Q1/Q2/Q3/Q4 各 1 筆)
卷面型態觀察:
- 是否每個 sub_q 旁都標分?[No]
- 是否大題標「(共 X 分)」?[Yes - 4 個大題標題旁都有「共 X 分」]
- 是否用「每題 X 分,共 Y 分」格式?[Yes - 4 個大題都是「每格/每個答案 2 分,共 X 分」]
- 是否完全沒標(底線守則 case)?[No]
- 是否用 % 標?[No]
判斷對應的型態:c(「每題 X 分,共 Y 分」格式)
```

### §6.2 fallback 走哪條路徑?

未觸發 fallback(case A 路徑),本問題等下一份藍圖再驗。

### §6.3 sum_check.expected 何時非 null?

```
本 run 的 sum_check.expected = null
卷面是否真的沒印「該頁總分」?[Yes - AI 未抽到任何「滿分 X」或「該頁 X 分」標註]
觀察:卷頭有「得分:_____」欄位但沒印整卷總分數字
```

### §6.4 server 後處理要不要主動反向推 big_q = sum(sub_q)?

```
本 run 有觸發反向推嗎?[No,本 case 所有 big_q 都有 publisher_points,反向推邏輯沒走]
觀察:若 W5+ 出現 big_q=null + sub_q 都有 publisher_points 真實 case,§4.1 反向推邏輯會跑
```

---

## §7 完成回報摘要

3 份產出物(+ 2 個附件)已落地 `docs/sprint_a_day4_w4_results/`:

1. `pass3_raw.json` — Pass 3 AI 第一次原始輸出(L5 fail audit trail)
2. `pass3_raw_retry.json` — Pass 3 multi-turn retry 後輸出(L5 pass,後處理用這份)
3. `pass3_retry_followup.txt` — Retry 用的 follow-up 訊息(原樣)
4. `structure_after_pass3.json` — §4 後處理後完整 structure
5. `postprocess_trace.md` — 本檔

derived_page_points = 20
sum(big_q.publisher_points from raw) = 36(AI 抽的 sum_check.sum = 36)

⚠️ derived_page_points (20) ≠ sum(big_q.publisher_points) (36) — 不是 §5 sanity fail(S1-S4 全 pass),但反映 raw 內 sub_q.publisher_points 跟 big_q.publisher_points 對不上(對齊 Q3/Q2/Q4 checkbox 歧義)。round 層 sum check(W1 §4.6)會 catch 這類問題,但 W4 不跑。

DB 暫不更新,等使用者看完 5 份產出物拍板才動 `UPDATE blueprints SET structure = ...`。
