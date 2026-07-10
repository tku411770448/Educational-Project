# Sprint A Day 5 KICKOFF — W3/W1/塊 2 設計重寫

> **這是貼給新對話的 web Claude 用的 onboarding handoff**
> 建立日期:2026-05-27 Day 4 收尾
> 上一個對話 commit:`0766301`(local only,未 push origin,但無影響 — 使用者近期只用一台電腦做這 project)
> 新對話的工作範圍:對齊 W4_RETRO.md 揭露的 3 個盲點,重寫 W3 prompt / W1 §4.4 / 塊 2 §5

---

## §1. 你是誰、你要做什麼

你是 Sprint A Day 5 開頭的 web Claude。Day 4 已收尾,結果如下:

- ✅ W1 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md 寫完
- ✅ W2 SPRINT_A_INTERFACE_CONTRACT.md §10 + migration 009 落地
- ✅ W3 BLUEPRINT_PASS3_PROMPT.md 寫完
- ✅ W4 Pass 3 真實跑 + server 後處理 + retro
- ⚠️ **W4 揭露 3 個設計盲點,Day 5 主要工作就是修這 3 個**

你不是從零開始;Day 4 已經把實作鋪好,Day 5 是針對盲點做設計重寫,然後讓 Claude Code 重跑 Pass 3 驗證。

---

## §2. 你**必須**做的第一個動作(不要跳過)

按順序執行,不要省略,不要併到一起:

### 2.1 讀 5 份核心文件

用 `project_knowledge_search` 撈,**逐份讀完**:

1. `PROJECT_HISTORY.md` — 看 §8 鎖定決策清單(#1-#19)
2. `SPRINT_A_INTERFACE_CONTRACT.md` — §1.5 / §3 / §5 / §10(schema bump)
3. `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` — 整份(W1 設計)
4. `BLUEPRINT_PASS3_PROMPT.md` — 整份(W3 prompt 草稿,你要重寫的對象)
5. `docs/sprint_a_day4_w4_results/W4_RETRO.md` — 3 個盲點完整描述

讀完 #5 前不要動筆寫任何東西。

### 2.2 撈 W4 真實證據(對齊事實 base)

```
project_knowledge_search: "pass3_raw_retry pivot-23-paper"
project_knowledge_search: "structure_after_pass3 derived_page_points"
project_knowledge_search: "postprocess_trace pivot-23-paper"
```

確認你看到的數字跟 W4_RETRO §1.1 表格內的數字一致:
- Q1 big_q=14, sub_q sum=6,差 8
- Q2 big_q=6, sub_q sum=4,差 2
- Q3 big_q=6, sub_q sum=6,對齊
- Q4 big_q=10, sub_q sum=4,差 6
- derived_page_points = 20
- sum(big_q.publisher_points) = 36
- 兩者差 16 分,§5 S4 sanity 卻 pass(同義反覆)

若你撈到的數字跟上面對不上 → **停手**,告訴使用者「Project Knowledge 同步可能有問題」,不要繼續。

### 2.3 對齊上一個對話留下的「塊 1 / 塊 2」是什麼

上一個對話 web Claude 寫過兩份指令貼回 Claude Code:

- **塊 1** = git 同步指令(`BLOCK_1_git_sync_instructions.md`)— 已完成,不用再看
- **塊 2** = W4 審稿 checklist(`BLOCK_2_w4_review_checklist.md`)— **你要重寫 §5(sanity check 那節),因為 S4 是同義反覆**

塊 1 / 塊 2 不在 Project Knowledge,只在使用者那個對話的 output。你不用撈,只要知道「塊 2 §5 = sanity check 列表 = 你要修的東西之一」即可。

---

## §3. 三個盲點 + 你要產出的東西

### 盲點 1:Pass 3 prompt 對「每題 X 分」型態的階層歸屬規則不清

**真實 case**:pivot-23-paper Q1 卷面標「每格 2 分,共 14 分」。
- 「格」對應 pos 層,不是 sub_q 層
- 但 W3 prompt 強制「Pass 3 只到 sub_q 層,不到 pos 層」
- AI 為對齊 schema,把 pos 層的「2 分」強塞進 sub_q,結果 Q1 sub_q 各 2(sum=6)≠ big_q=14
- 4 個大題裡 3 個(Q1/Q2/Q4)出現 sub_q sum ≠ big_q

**你要做**:重寫 `BLUEPRINT_PASS3_PROMPT.md` §2(prompt 規則)+ §3 範例。可能方向:
- 規則 (c)「每題 X 分,共 Y 分」釐清「每題 = sub_q 還是 pos」的判斷依據
- 加新範例 §3.7:「每格 X 分,共 Y 分」+「sub_q 含多 pos」型態(pivot-23-paper 真實情境)
- 或:重新設計「Pass 3 不展開 sub_q,只填 big_q」+ server 端用 big_q ÷ pos 數均分
- 或:允許 Pass 3 標 pos 層 publisher_points(目前禁止,造成 AI 強塞 sub_q)

**這是設計決策**,有多種走法。你要做的是:列出 2-3 個方案 + 各自 tradeoff,讓使用者選,不要自己拍板。

### 盲點 2:§4.1 對「big_q + sub_q 都有但 sum 不一致」沒設計處置

**真實 case**:Claude Code 跑 server 後處理時加了第三條 case「big_q + sub_q 都有 → 不動,以 Pass 3 為準」,但沒驗 sum 是否一致。結果 §4.2 用 sub_q=2 去均分到 pos,big_q=14 被丟掉,Q1 真實該得 14 分變成只 6 分。

**你要做**:重寫 `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4 pseudo code。加「衝突偵測 + 處置」分支。可能走法:
- 走 fallback 停手(類比塊 2 §4.3 case B 紀律,讓使用者裁決)
- Reconcile(用 big_q 反向覆寫 sub_q,或反過來,或用 sum_check.sum 仲裁)
- Hybrid(差距小於 X% 走 reconcile,大於走 stop)

同樣:**列方案 + tradeoff,不自己拍板**。

### 盲點 3:塊 2 §5 S4 sanity 是同義反覆

**真實 case**:S4 寫 `sum(pos.points) === derived_page_points`,但 `derived_page_points` 的定義就是 `sum(pos.points)`,所以 S4 永遠 pass,擋不了任何錯誤。本 case Q1-Q4 真實有 16 分落差,S4 卻 pass。

**你要做**:重寫塊 2 §5。加真正能驗的 sanity:
- S5 候選:`sum(big_q.publisher_points) === derived_page_points`(本 case 會 fail 36≠20)
- S6 候選:每 big_q 內 `sum(sub_q.publisher_points) === big_q.publisher_points`(本 case Q1/Q2/Q4 會 fail)
- S7 候選:若 sum_check.sum 非 null,`sum_check.sum === sum(big_q.publisher_points)`

**這個盲點比較單純**(就是補幾條 sanity),你可以直接寫修正版,不用列多方案。

---

## §4. 三個盲點之外,Day 5 的範圍邊界

### Day 5 要做的

- [ ] W3 BLUEPRINT_PASS3_PROMPT.md §2 + §3 重寫(盲點 1)
- [ ] W1 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4 重寫(盲點 2)
- [ ] 塊 2 §5 重寫(盲點 3)
- [ ] 給 Claude Code 一份新版 checklist(包含上述三個修正)讓他重跑 Pass 3 驗證

### Day 5 不做的(對齊鎖定 + Sprint A 禁區)

- ❌ 不改 `server/lib/grading-prompt.js`(v1)— 鎖定 #17
- ❌ 不改 `server/index.js autoAssignPoints`(line 628-637)
- ❌ 不對 `baseline_tests` 表加任何 column — INTERFACE_CONTRACT §1.5
- ❌ 不對 pivot-23-paper 跑 `UPDATE blueprints SET structure`(等盲點修完、重跑 Pass 3 驗證、使用者拍板才動)
- ❌ 不建 `round-pivot-23` assessment row
- ❌ 不重新討論已鎖定的決策 #1-#19(若需要動,先升級為新鎖定決策)

### Day 5 的決策權限

- 盲點 1 / 2:**列方案 + tradeoff,使用者拍板**(因為這是 Sprint A 第一份藍圖的設計基準,影響後續所有藍圖)
- 盲點 3:**直接寫修正版**(因為是補檢驗、不影響語意)
- 邊界判斷:不確定就停手問使用者,不要自己決定

---

## §5. 上一個對話留下的元教訓(你要繼承)

### 元教訓 1:handoff prompt 不要寫帶情感色彩的指示

W4 KICKOFF 一句「主動問要不要休息」被 Claude Code in-context 延伸成整套「計 turn 數 + 體力 flag」pattern,使用者明確要求停止。**你寫給 Claude Code 的指令也要遵循這條** — 用機械條件,不用軟性指示。

新 skill 規則已寫進 `docs/sprint-handoff-protocol-SKILL.md`(或 `cross-machine-sync-protocol-SKILL.md`,使用者已更新 local,沒 commit 進遠端但你看不到也沒關係,因為你只要遵守規則本身):

1. 不計算對話 turn 數
2. 不 flag 使用者體力訊號
3. 不提「對話很長 / 你應該很累 / 今天先到此」這類體貼語
4. 不替使用者決定何時收尾對話
5. 不在訊息結尾附加任何體力 / 時間 / 收尾建議

**保留例外**:觀察到具體技術跡象(context 飽和、重複問同問題、引用舊版文件、tool output 截斷)時,直接陳述技術事實本身,不包裝成體力訊號。範例:

❌ 「⚠️ 體力訊號 flag 第 12 次,你應該很累」
✅ 「⚠️ context 已含 6 個 tool result 含完整 raw JSON,後續檢索精度可能下降,建議下次對話前 clear」

### 元教訓 2:塊 2 §5 同義反覆是 attention 稀釋的後果

上一個對話 web Claude 寫塊 2 §5 時,在 turn ~80+,沒做交叉驗證(S4 兩邊都是同一個 sum)。**你寫新版 sanity 時,每加一條都要問自己**:「這條的左邊跟右邊是同一個量嗎?如果是,就刪。」

### 元教訓 3:W4 真正的價值是揭露問題,不是一次跑對

Sprint A 第一份藍圖該揭露設計問題,別追求一次跑對。Day 5 重寫後,Claude Code 重跑 Pass 3 **可能還會出新問題**,那也是收穫。

### 元教訓 4:使用者每次都比 AI 早一步

(對齊 SPRINT_0_FINAL_PIVOT §19.5 + BLUEPRINT_POINTS_AND_ROUND_DESIGN §14)

W4 第 N+1 次驗證這條:使用者裁決「fallback 停手等裁決」對,「§4.1 sub_q sum 衝突要停手不能默默走下去」也對。**你做設計決策時,優先讓使用者拍板,不要自己鎖死。**

---

## §6. 工作節奏建議(非強制)

Day 5 工作量估計:

| 子任務 | 估計 | 性質 |
|---|---|---|
| §2.1 + §2.2 讀文件 + 對齊事實 | 10-15 min(web Claude 自己跑 tool call)| 高(必做) |
| 盲點 1 列 2-3 方案 + tradeoff | 中 | 等使用者拍板 |
| 盲點 2 列方案 + tradeoff | 中 | 等使用者拍板 |
| 盲點 3 補 sanity 修正版 | 低 | 直接寫 |
| 給 Claude Code 新版 checklist | 中 | 對齊上面 3 個 |
| Claude Code 重跑 Pass 3 + server 後處理 | 中-高 | Claude Code 做 |
| 重審 + 決定 UPDATE DB | 視重跑結果而定 | 使用者 |

**不一定要一天做完**,看真實進度。

---

## §7. 第一個訊息該講什麼

讀完 §2 全部文件後,你的第一個訊息給使用者應該包含:

1. **確認讀完了哪 5 份文件 + 1 份 RETRO**
2. **確認 W4 數字事實 base 對齊**(列出 §2.2 的核心數字,讓使用者確認你撈到的版本對)
3. **問使用者今天 Day 5 想從哪個盲點開始**(1 / 2 / 3,或全部平行做)
4. **不要急著輸出設計方案** — 先讓使用者確認 onboarding 對齊了

範例第一個訊息結構:

```
讀完 5 份文件 + W4_RETRO。對齊事實 base 確認:

- pivot-23-paper Q1 big_q=14, sub_q sum=6,差 8 ✓
- pivot-23-paper 全頁 sum(big_q)=36, derived_page_points=20,差 16 ✓
- 塊 2 §5 S4 = sum(pos.points) === derived_page_points = 同義反覆 ✓

(列其他你撈到的關鍵數字)

Day 5 想從哪個盲點開始?
- 盲點 1 (W3 prompt 階層歸屬):需要列方案讓你拍板
- 盲點 2 (W1 §4.4 衝突處置):需要列方案讓你拍板
- 盲點 3 (塊 2 §5 同義反覆):直接寫修正版

(或全部平行討論,但建議先 1 再 2 再 3,因為 prompt 設計會影響 server 後處理規則)
```

不要在第一個訊息就丟設計方案,**先確認對齊**。

---

## §8. 鎖定不變的事

從上個對話繼承的鎖定:

- ✅ Pass 3 raw 兩份保留當審查 baseline(`pass3_raw.json` + `pass3_raw_retry.json`),不論後續怎麼改設計都不能改 raw
- ✅ Local commit `0766301` 是 W4 收尾狀態的 baseline(W4_RETRO + 5 份產出物)
- ✅ Day 5 重寫**不直接動 server code**(只動設計文件 + prompt),code 改動留給 Day 6+
- ✅ pivot-23-paper DB 內 `structure` 暫不更新,等盲點全修完、重跑 Pass 3、§5 新 sanity 全 pass 才動

---

## §9. 緊急情況該怎麼辦

| 狀況 | 處理 |
|---|---|
| `project_knowledge_search` 撈不到某份文件 | 告訴使用者「文件 X 沒在 Project Knowledge」,讓使用者貼進來 |
| W4 真實數字跟 RETRO 內對不上 | 停手,告訴使用者「同步可能有問題」 |
| 使用者要求動鎖定決策 #1-#19 | 先列出該決策原文 + 動的理由 + 影響範圍,讓使用者明確同意才動 |
| 使用者要求動 Sprint A 禁區(server code / grading-prompt v1 / baseline_tests 主 schema)| **拒絕**,引用 §4 禁區清單 |
| 你不確定某個決策該誰拍板 | 預設讓使用者拍板,不要自己決定 |

---

## §10. 一句話總結

> **Day 4 跑 Pass 3 揭露 3 個設計盲點。Day 5 修這 3 個盲點 + 給 Claude Code 新版 checklist 重跑驗證。盲點 1 / 2 需要列方案讓使用者拍板,盲點 3 直接寫修正。**

---

*End of SPRINT_A_DAY5_KICKOFF.md*
