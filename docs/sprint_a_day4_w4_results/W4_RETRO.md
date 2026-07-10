# W4 Retrospective:Pass 3 真實 run 揭露的 3 個設計盲點

> 建立日期:2026-05-27(Sprint A Day 4 W4 收尾)
> 對應:`pass3_raw.json` / `pass3_raw_retry.json` / `structure_after_pass3.json` / `postprocess_trace.md`
> 性質:**事實觀察,不下結論**。給 web Claude 看後決定 W3 prompt / W1 §4 / 塊 2 §5 怎麼重寫。
> Pass 3 raw 跟 5 份產出物**保留當審查 baseline**;暫不 push、不 UPDATE DB、不重跑 Pass 3。

---

## 盲點 1:Pass 3 prompt 對「每題 X 分」型態的階層歸屬規則不清

### 1.1 事實:Q1/Q2/Q3/Q4 raw_text vs sub_q 抽到值 vs pos 真實層級

| 大題 | raw_text | structure 真實層級 | AI 標 `sub_q.publisher_points` | sub_q sum | big_q | 真實對齊層 |
|---|---|---|---|---|---|---|
| Q1 | 「每格 2 分,共 14 分」 | 3 sub_q,7 pos(2/2/3) | Q1-1=2, Q1-2=2, Q1-3=2 | **6** | **14** | pos 層(2 分 × 7 格 = 14)|
| Q2 | 「每個答案 2 分,共 6 分」 | 2 sub_q,4 pos(2/2) | Q2-1=2, Q2-2=2 | **4** | **6** | pos 層,但 4 pos × 2 = 8 ≠ 6(AI flag unchecked checkbox 可能不計分)|
| Q3 | 「每個答案 2 分,共 6 分」 | 1 sub_q,5 pos | Q3-1=**6** | **6** | **6** | sub_q 層巧合對齊(只 1 sub_q,sub_q=big_q)|
| Q4 | 「每個答案 2 分,共 10 分」 | 2 sub_q,8 pos(4/4) | Q4-1=2, Q4-2=2 | **4** | **10** | pos 層,但 8 pos × 2 = 16 ≠ 10(AI flag 部分 pos 不計分)|

### 1.2 AI 自己的證據:它知道「答案/格」是 pos 層,但 prompt 強迫塞 sub_q

`sum_check.notes` 內 AI 自己寫:
- 「Q1 共有 7 個填空格(Q1-1 有 2 格、Q1-2 有 2 格、Q1-3 有 3 格,合計 7 格),2×7=14,與『共14分』一致,無衝突」
- 「Q2 依 structure 共 4 個 answer_positions,2×4=8≠6,存在衝突」
- 「Q3 共有 5 個 checkbox answer_positions,2×5=10≠6,存在衝突」
- 「Q4 共有 8 個 answer_positions(Q4-1 有 4 個 number、Q4-2 有 4 個 checkbox),2×8=16≠10,存在衝突」

AI 明確識別「2 分」對應的是 `answer_positions`(pos)層,不是 sub_q 層 — 但 W3 Pass 3 prompt §0 / §1 強制「Pass 3 只到 sub_q 層,不到 pos 層」(理由:出版社不在每個答案空格旁印分)。

AI 為對齊 prompt schema,把 pos 層的「2 分」強塞進 `sub_q.publisher_points`,結果在 4 個大題裡 3 個(Q1/Q2/Q4)出現 sub_q sum ≠ big_q。

### 1.3 為什麼之前 W3 寫 prompt 時沒看到

W3 BLUEPRINT_PASS3_PROMPT.md §3.3 範例:
```
"raw_text": "(每題 5 分,共 20 分)"
"big_q_id": "Q2",  "publisher_points": 20
"sub_q_id": "Q2-1", "publisher_points": 5
"sub_q_id": "Q2-2", "publisher_points": 5
"sub_q_id": "Q2-3", "publisher_points": 5
"sub_q_id": "Q2-4", "publisher_points": 5
```

範例的「每題」**剛好對齊 sub_q 一對一**(Q2 有 4 sub_q,「每題 5 分」就是「每 sub_q 5 分」)— 因為範例設計時假設「每題 = 1 sub_q」,沒考慮:

- **「每格 X 分」**(本 case Q1 raw_text)— 「格」對應 pos,不對應 sub_q
- **「每個答案 X 分」+「sub_q 內含多 pos」**(本 case Q1/Q2/Q4)— 「答案」對應 pos,sub_q 內含 N 個 pos
- **「每個答案 X 分」+「sub_q 內 pos 部分有效」**(本 case Q3 checkbox 5 個但只 3 個正解)— pos 層還有「干擾選項」概念

W3 §2 規則 (c) 寫「每題 5 分,共 20 分」→ sub_q 全部標 5 分,**這個規則對「每題 = 1 sub_q」case OK,對「每答案 = 1 pos + sub_q 含多 pos」case 不適用**。

### 1.4 影響(供 web Claude 後續決定)

- W3 prompt §2 規則 (c) 要釐清:「每題 / 每格 / 每個答案」三者的階層歸屬怎麼判斷
- W3 §3.3 範例可能要改(現有「每題 5 分」對齊 1-sub_q-1-題的巧合,沒覆蓋多 pos 真實 case)
- 可能要加新範例 §3.7「每格 X 分,共 Y 分」+「sub_q 含多 pos」型態(本 case Q1 真實情境)
- 可能要決定:Pass 3 prompt 是否允許 AI 標 pos 層 publisher_points(目前 prompt 禁止,造成 AI 強塞 sub_q)
- 或:Pass 3 prompt 加邏輯「若 raw_text 是『每格/每個答案/每個』,標到 big_q 即可,不標 sub_q;server 後處理用 big_q÷pos 數均分到 pos」

---

## 盲點 2:§4.1 對「big_q + sub_q 都有但 sum 不一致」沒設計處置

### 2.1 事實:3/4 大題 sub_q sum ≠ big_q

| 大題 | big_q.publisher_points | sum(sub_q.publisher_points) | 是否一致 |
|---|---|---|---|
| Q1 | 14 | 6(2+2+2)| ❌ 差 8 |
| Q2 | 6 | 4(2+2)| ❌ 差 2 |
| Q3 | 6 | 6(僅 1 sub_q=6)| ✓ |
| Q4 | 10 | 4(2+2)| ❌ 差 6 |

### 2.2 §4.1 spec(塊 2 §4.1)的「都有 → 不動」分支沒驗證 sum

塊 2 §4.1 原文:
> - 若都有 → 不動(以 Pass 3 抽到的為準)

`pass3_postprocess.mjs` 實作對齊原文 — 看到「big_q 有 + sub_q 都有」直接走「不動」case,**完全沒驗證 sum 是否一致**。

實際後處理結果:
- §4.2 用 `sub_q.publisher_points=2` 去均分到 pos(Q1-3 變成 [0, 0, 2])
- big_q.publisher_points=14 被丟掉(不參與 §4.2 計算)
- Q1 真實 14 分變成 sub_q sum 6 分 → derived_page_points 漏算 8 分

### 2.3 對齊「以 Pass 3 為準」紀律的疑問

塊 2 §4.1 寫「以 Pass 3 為準」 — 但 Pass 3 內部自己矛盾(AI 自己 flag sum 不一致),不能視為單一可信來源。需要再決定:
- 「以 Pass 3 為準」是指 big_q 為準?還是 sub_q 為準?還是 sum_check.sum 為準?
- 衝突時應該 stop(類比 §4.3 case B fallback 觸發停手)?還是試 reconcile?
- Reconcile 怎麼做(用 big_q 反向覆寫 sub_q?還是反過來?)

### 2.4 影響(供 web Claude 後續決定)

- W1 §4.4 pseudo code 要加「衝突偵測」分支:`if (big_q !== null && sub_q 都有 && sum(sub_q) !== big_q) → ???`
- 「???」可能是 stop + 報告(對齊 §4.3 fallback 停手紀律)、或 reconcile(用某個權威來源覆寫另一個)
- 塊 2 §4.1 spec 文字要對應更新(目前「都有 → 不動」太寬鬆)

---

## 盲點 3:§5 S4 sanity (sum(pos.points) === derived_page_points) 是同義反覆

### 3.1 事實:S4 永遠 pass,因為 derived_page_points 的定義就是 sum(pos.points)

塊 2 §4.4 定義:
```
blueprint.derived_page_points = sum(all pos.points across big_questions[].sub_questions[].answer_positions[])
```

塊 2 §5 S4:
```
sum(pos.points) === derived_page_points
```

兩者是同一個量,S4 等於檢查「sum(pos.points) === sum(pos.points)」 — **數學恆真**,擋不了任何真錯誤。

### 3.2 本 W4 case:S4 ✓ 但真實有 16 分落差

- derived_page_points = 20(sum of pos.points after §4.2 拆分)
- sum(big_q.publisher_points) = 36(AI 抽的 big_q 加總,= sum_check.sum)
- 兩者差 16 分,但 **S4 仍 pass**(20 === 20 同義反覆)

### 3.3 真正該驗的 sanity

對齊 §10.7 設計 spirit(內部一致性):

| 既有 sanity | 內容 | 本 case 結果 |
|---|---|---|
| S1 | derived_page_points > 0 | ✓(20)|
| S2 | 每 pos.points_source 非 null | ✓ |
| S3 | 每 pos.points 是非負整數 | ✓ |
| S4 | sum(pos.points) === derived_page_points | ✓(同義反覆)|

漏的 sanity 候選(供 web Claude 決定要不要加):

| 候選 | 內容 | 本 case 應該的結果 |
|---|---|---|
| S5 | sum(big_q.publisher_points) === derived_page_points | **❌**(36 ≠ 20)|
| S6 | 每 big_q:sum(該 big_q 下 sub_q.publisher_points) === big_q.publisher_points | **❌**(Q1/Q2/Q4 三題不對齊)|
| S7 | 若 Pass 3 sum_check.sum 非 null:sum_check.sum === sum(big_q.publisher_points)| ✓ (36 === 36) |

S5 / S6 / S7 都會在本 W4 case 抓到問題(S5、S6 fail,S7 pass 因為 AI sum_check 自洽)。

### 3.4 影響(供 web Claude 後續決定)

- 塊 2 §5 要加 S5(或 S5/S6 一起)抓「raw 內配分階層不對齊」問題
- 也要決定:S5 / S6 fail 時是 stop 還是 warning
- §10.7 spec 文字要對應更新(目前 S4 同義反覆,沒擋住真錯誤)

---

## W4 真正的價值

這 3 個盲點都是 **Pass 3 真實 run 才暴露的**(W3 寫 prompt 時、塊 2 寫 checklist 時都沒看到):

- 盲點 1:Pass 3 範例 3.3 巧合避開,真實「每格 X 分」case 才碰到
- 盲點 2:§4.1「都有 → 不動」分支在 W4 第一次被觸發,sum 衝突才浮現
- 盲點 3:S4 sanity 看起來合理,真實 case 才發現它是同義反覆

對齊 W4 KICKOFF §2「raw output 不擅自詮釋」+ §「真實 case 才能驗 prompt / spec」精神。

**Pass 3 raw 跟 5 份產出物保留當審查 baseline,等 web Claude 重寫 W3/W1/塊 2 設計後再決定:**
- (i) 重跑 Pass 3 用新 prompt
- (ii) 改 server 後處理用新 §4.1 / §5 規則
- (iii) UPDATE blueprints.structure 進 DB(只有 (i) + (ii) 都過才動)
