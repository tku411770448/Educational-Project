# BLUEPRINT_POINTS_AND_ROUND_DESIGN:藍圖配分與評量回合設計

> **建立日期**:2026-05-27(Sprint A Day 4)
> **狀態**:🟢 設計文件(Day 4 W1 deliverable,未進 code)
> **前置文件**:`SPRINT_A_INTERFACE_CONTRACT.md` §3 §4、`PROMPT_V2_DRAFT.md` §9.2、`PROJECT_HISTORY.md` §8(鎖定 #3 #16)、`SPRINT_A_DAY3_KICKOFF.md`(Day 3 §9.2 失敗紀錄)
> **狀態起點**:Day 3 commit `0246104` v2 path 5/6 看點通過(剩 §9.2 餘數公式沒過)
> **後續文件**:`SPRINT_A_INTERFACE_CONTRACT.md §10`(W2 schema bump)、`BLUEPRINT_PASS3_PROMPT.md`(W3)

---

## 0. 一句話總覽

**Prompt 只負責「對 / 錯」,藍圖負責「每題幾分」,Server 把兩者乘起來。**

並把藍圖系統從「單張紙 = 滿分 100」修正為「**一回合 = 滿分 100;一回合由 N 張紙(pages)組成;每張紙是一份 blueprint**」。

---

## 1. 觸發背景

### 1.1 Day 3 §9.2 失敗

Day 3 嘗試在 prompt v2 寫餘數公式 + 範例,讓 AI 自己算 `result.questions[].points_earned`,目標讓 `sum(points_earned) === score`。對 pivot-02 全對版本(N=24)期望 sum=100,但 AI 一律全填 base=4,sum=96。連續兩次 prompt 修補(N=19 範例 + N=24 範例 + 警告)均無效。

→ Day 3 v2 path 5/6 看點通過,唯一沒過的是 §9.2 餘數公式。

### 1.2 使用者比 AI 早一步的兩個觀察(Day 4 對話)

**觀察 1**:評量本身就有出版社印的配分(「(每題 5 分)」、「(共 20 分)」這類),不需要 AI 算、不需要 prompt 寫公式,藍圖建立階段抽出來存進來就好。

**觀察 2**:學生交一份「作業」(回合)通常是 2 張照片,單頁不可能加總 = 100。原本「每張藍圖 sum=100」這條設計錯了 — 配分歸屬層級不是「頁」,是「回合」。

→ 兩個觀察合起來重新定義:**藍圖配分歸屬層級 = 回合,Pass 3 抽題分而非頁分,server 端從 blueprint 讀分數計算**。

### 1.3 為什麼這份文件存在

對齊 `SPRINT_0_FINAL_PIVOT.md §19.5` 元教訓「使用者每次都比 AI 早一步意識到我們在量錯的東西」。Day 4 觸發第 N+1 次相同模式 — 而且這次是「**配分歸屬層級錯了**」,跟對話 B 的「**failure mode 歸屬層級錯了**」是同型錯誤。

獨立檔的理由:
1. Sprint B 規模化(BLUEPRINT_PRODUCTION_SCALING_NOTES)接手時,「assessment vs page」這個概念是規模化設計的核心,不能埋在 PROMPT_V2_DRAFT §9.2 補丁裡
2. 廢頁規則(延伸 1)、藍圖配對(延伸 2)、學生上傳辨頁(延伸 3)三件事 Sprint A/B/C 都會碰,需要明確規則來源
3. Pass 3 抽配分流程需要 prompt + server post-process + validation 三方協作,單章節寫不下

---

## 2. 核心概念定義(三層)

### 2.1 三層階層

```
評量「回合」(round / assessment)        ← 學生繳交一份作業的最小單位
  ├─ Page 1 (一張照片) = 1 份 blueprint
  │    └─ big_questions[].sub_questions[].answer_positions[]
  │           └─ 每個 pos 有 points (整數)
  └─ Page 2 (一張照片) = 1 份 blueprint
       └─ ...
```

### 2.2 配分流動方向

```
題分 (出版社印在大題 / 小題旁,Pass 3 從圖片抽)
   ↓ server 後處理:大題分 → 小題分 → 位置分(平均下放,最後一個吃餘數)
位置分 (pos.points,落地在 blueprint.structure.big_questions[].sub_questions[].answer_positions[].points)
   ↓ 該頁所有 pos.points 加總
頁分 (derived_page_points,衍生量,純 audit / UI 用)
   ↓ 該 round 所有 page 加總
回合分 (assessment.publisher_total === 100,鎖定 #3)
```

**重點**:
- 出版社**只標題分**(大題或小題),**不標頁分**
- 頁分是衍生量,Pass 3 **不抽**頁分
- sum === 100 約束**只在 round 層成立**,page 層 sum 是任意整數(可能 60、可能 40、可能 50)

### 2.3 鎖定決策對齊

| 鎖定編號 | 內容 | 本設計怎麼對齊 |
|---|---|---|
| #3 | 配分由 server 端自動算(總分 100,最後一題吃餘數) | server 從 blueprint 讀分;最後一個吃餘數作為「Pass 3 抽不到時的 fallback」+「題分往下拆時的下放邏輯」兩處使用 |
| #4 | 老師複核可手動調配分,加總 ≠ 100 不擋 | 加 `points_source = "manual_override"` 來源;round 層 sum validation 對 manual_override 來源放行 |
| #16 | 點數公式為「對題數 / 總題數 × base_points」 | 本設計修的是 `pos.points`(批改結果的分數計算),**不是 game_points**。鎖定 #16 不受影響 |
| #17 | v1 prompt 不上 production | 本設計只動 v2 path,v1 完全不動 |

---

## 3. Schema 設計(對齊 W2 INTERFACE_CONTRACT §10)

完整 schema 寫在 `SPRINT_A_INTERFACE_CONTRACT.md §10`。本節給設計摘要。

### 3.1 新增 `assessments` 表

```sql
CREATE TABLE assessments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id     text UNIQUE NOT NULL,         -- e.g. "round-pivot-23"
  schema_version    text NOT NULL,                -- 'sprint-a-v2'
  publisher_total   int4 NOT NULL DEFAULT 100,    -- 鎖定 #3「總分 100」
  expected_pages    int4 NOT NULL,                -- 2 / 1 / 3-4
  metadata          jsonb NOT NULL DEFAULT '{}',  -- 出版社、年級、單元、回數
  validation_status text DEFAULT 'pending',       -- 見 §3.4
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
```

### 3.2 `blueprints` 表擴欄(往 sprint-a-v2 接續)

```sql
ALTER TABLE blueprints
  ADD COLUMN assessment_id        text REFERENCES assessments(assessment_id),  -- nullable
  ADD COLUMN page_number          int4,                                        -- nullable
  ADD COLUMN derived_page_points  int4;                                        -- nullable
```

`schema_version` 字段升級:
- 既有 `pivot-23-paper` = `sprint-a-v1`(向後相容,Sprint A 內共存)
- 新建藍圖 = `sprint-a-v2`(必填 assessment_id + page_number)

### 3.3 `blueprints.structure` jsonb 內新欄位(A+D)

big_question / sub_question 層加 `publisher_points` + `points_source`。
answer_position 層加 `points` + `points_source`。

完整 TypeScript schema 看 INTERFACE_CONTRACT §10。

### 3.4 `assessments.validation_status` 狀態

| 狀態 | 觸發條件 | 含義 |
|---|---|---|
| `pending` | assessment 剛建,還沒 page 進來 | 等 pages 上傳 |
| `incomplete` | 部分 pages 進來,還缺其他 page | 對應延伸 1 廢頁規則 |
| `page_X_missing` | 知道哪頁缺(e.g. `page_2_missing`) | Sprint A 階段 pivot-23-paper 的真實狀態(Page 2 沒空白卷) |
| `valid` | 所有 pages 都入庫 + sum(所有 pos.points) === 100 | 藍圖合法可用 |
| `invalid_sum` | 所有 pages 都入庫 + sum !== 100 | 觸發人工釐清,擋下 production 使用 |
| `manual_override` | 老師手動調配分後 | 對齊鎖定 #4,sum 不擋 |

---

## 4. Pass 3 流程(藍圖建立階段新增的一步)

完整 prompt 草稿寫在 `BLUEPRINT_PASS3_PROMPT.md`(W3)。本節給設計概要。

### 4.1 在哪一步跑

對齊 `BLUEPRINT_PRODUCTION_SCALING_NOTES §2.3` 規模化路徑 C 的 Pass 設計:

```
Pass 1: 抽題目結構 (big / sub / pos 三層,既有,Sprint A D1.A 已實作)
Pass 2: 抽 expected (每個 pos 的標準答案,既有,Sprint A D1.A 已實作)
Pass 3: 抽配分 (★ 新增)
        ↓
[Server 後處理]:題分下放到位置分 + sum 驗證
        ↓
入 blueprints 表
```

### 4.2 Pass 3 prompt 輸入

- 該頁**空白卷**圖片(Sprint A 已有 `metadata.blank_paper_image_url`)
- Pass 1 + Pass 2 輸出(已落地的 structure)

注意:**不傳答案紙**,因為標準答案紙通常不印分數,Pass 3 只看空白卷。

### 4.3 Pass 3 prompt 輸出

```jsonc
{
  "explicit_marks": [
    {
      "location": "Q1 標題旁",
      "raw_text": "(共 20 分)",
      "applies_to": "Q1"
    },
    {
      "location": "Q2 標題旁",
      "raw_text": "(每題 5 分,共 20 分)",
      "applies_to": "Q2"
    },
    {
      "location": "Q3 旁",
      "raw_text": null,
      "applies_to": "Q3"
    }
  ],
  "interpreted_points": [
    { "big_q_id": "Q1", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" },
    { "big_q_id": "Q2", "publisher_points": 20, "source": "publisher_explicit", "confidence": "high" },
    { "sub_q_id": "Q2-1", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" },
    { "sub_q_id": "Q2-2", "publisher_points": 5,  "source": "publisher_derived",  "confidence": "high" },
    { "big_q_id": "Q3", "publisher_points": null, "source": null, "confidence": "none" }
  ],
  "sum_check": {
    "sum": 40,
    "expected": null,
    "missing_big_q_ids": ["Q3"],
    "notes": "Q3 旁沒看到配分標註,可能在卷尾 / 另一頁 / 出版社沒印"
  }
}
```

### 4.4 Server 後處理(配分下放)

> **W4 Day 5 重寫**:本節原本只有「big_q→sub_q」+「sub_q→pos」兩條下放分支。Day 5 W4 真實 case 揭露盲點 2:「big_q 有 + sub_q 都有 + sum 不一致」case 走錯路。本節改為完整 case 表 + 衝突 reconcile。

#### 4.4.0 case 表(全部分支)

server 後處理 `pass3_postprocess.mjs` 對每個 big_q 依序判斷:

| case | big_q.publisher_points | sub_q.publisher_points 狀態 | sum 一致? | 處理 |
|---|---|---|---|---|
| 1 | 有 | 全 null | — | 走 §4.4.1:big_q 跨層下放到 pos(W3 prompt c' 觸發後常見)|
| 2 | null | 全有 | — | 走 §4.4.2:sub_q 反向推 big_q + sub_q 下放到 pos |
| 3 | 有 | 全有 | ✅ | 走 §4.4.3:不動,sub_q 下放到 pos |
| 4 | 有 | 全有 | ❌ | 走 §4.4.4:big_q 反向覆寫 sub_q(W4 Day 5 新增,方案 B)|
| 5 | 有 | 部分有 | — | 走 §4.4.5:fallback 停手 |
| 6 | null | 全 null | — | 走 §4.4.5:fallback 停手 |
| 7 | null | 部分有 | — | 走 §4.4.5:fallback 停手 |

#### 4.4.1 case 1:big_q 有 + sub_q 全 null → 跨層下放(W4 Day 5 新增分支)

對應 W3 prompt 規則 (c') 觸發的情境(「每格 X 分」/「每個答案 X 分」型)。
big_q 跨 sub_q 邊界直接均分到 pos,最後一個 pos 吃餘數。

```python
# Pseudo code
for big_q in blueprint.structure.big_questions:
    sub_qs = big_q.sub_questions
    sub_q_points = [sq.publisher_points for sq in sub_qs]

    if big_q.publisher_points is not None and all(p is None for p in sub_q_points):
        # case 1:big_q 跨層下放到 pos
        pos_list = [pos for sq in sub_qs for pos in sq.answer_positions]
        total_pos = len(pos_list)
        per_pos = big_q.publisher_points / total_pos

        for i, pos in enumerate(pos_list):
            if i < total_pos - 1:
                pos.points = floor(per_pos)
            else:
                pos.points = big_q.publisher_points - floor(per_pos) * (total_pos - 1)
            pos.points_source = "publisher_derived"
        continue  # 本 big_q 處理完
```

#### 4.4.2 case 2:big_q null + sub_q 全有 → 反向推

```python
    elif big_q.publisher_points is None and all(p is not None for p in sub_q_points):
        # case 2:從 sub_q 反向推 big_q,接著走 sub_q→pos 下放
        big_q.publisher_points = sum(sub_q_points)
        big_q.points_source = "sub_q_aggregated"
        # 落到 §4.4.3 邏輯繼續下放 pos
```

#### 4.4.3 case 3:都有 + sum 一致 → 不動,sub_q 下放到 pos

```python
    elif big_q.publisher_points is not None and all(p is not None for p in sub_q_points):
        sub_q_sum = sum(sub_q_points)

        if sub_q_sum == big_q.publisher_points:
            # case 3:不動,走標準 sub_q→pos 下放
            for sub_q in sub_qs:
                _distribute_sub_q_to_pos(sub_q)
        else:
            # 走 case 4(下方 §4.4.4)
            _reconcile_case_4(big_q)
```

`_distribute_sub_q_to_pos`(原 §4.4 舊邏輯,保留):
```python
def _distribute_sub_q_to_pos(sub_q):
    if sub_q.publisher_points is None:
        return
    poses = sub_q.answer_positions
    if all(pos.points is None for pos in poses):
        per_pos = sub_q.publisher_points / len(poses)
        for i, pos in enumerate(poses):
            if i < len(poses) - 1:
                pos.points = floor(per_pos)
            else:
                pos.points = sub_q.publisher_points - floor(per_pos) * (len(poses) - 1)
            pos.points_source = "publisher_derived"
```

#### 4.4.4 case 4:都有 + sum 不一致 → big_q 反向覆寫 sub_q(W4 Day 5 新增,方案 B)

當 big_q.publisher_points 與 sub_q sum 不一致時,**信任 big_q**(出版社印大題總分通常比印小題分數可信),把 big_q 均分覆寫到 sub_q,落 audit trail。

```python
def _reconcile_case_4(big_q):
    sub_qs = big_q.sub_questions
    sub_q_sum = sum(sq.publisher_points for sq in sub_qs)

    log_warning(f"big_q {big_q.big_q_id} sum 衝突:big_q={big_q.publisher_points}, sub_q sum={sub_q_sum}")

    total_sub_q = len(sub_qs)

    # 整數性檢查:若不能均分,fallback 停手
    if big_q.publisher_points % total_sub_q != 0:
        log_error(
            f"big_q {big_q.big_q_id} reconcile 失敗:"
            f"{big_q.publisher_points} ÷ {total_sub_q} 不為整數,觸發 fallback"
        )
        raise PostprocessFallback(big_q.big_q_id, reason="reconcile_non_integer")

    # 整數可均分,覆寫 sub_q
    per_sub_q = big_q.publisher_points // total_sub_q
    for sub_q in sub_qs:
        original = sub_q.publisher_points
        sub_q.publisher_points = per_sub_q
        sub_q.publisher_points_source = "server_reconciled"  # 新 source 值,§4.4.7 同步加 INTERFACE_CONTRACT
        sub_q.publisher_points_override_reason = (
            f"big_q sum 衝突,從 {original} 反向覆寫為 {per_sub_q}(big_q {big_q.publisher_points} ÷ {total_sub_q} sub_q 均分)"
        )

    # 接著走標準 sub_q → pos 下放
    for sub_q in sub_qs:
        _distribute_sub_q_to_pos(sub_q)
```

#### 4.4.5 case 5/6/7:部分混合 / 全 null → fallback 停手

```python
    else:
        # case 5/6/7:其他組合,走 fallback
        raise PostprocessFallback(big_q.big_q_id, reason="incomplete_or_mixed")
```

`PostprocessFallback` 由 §4.5 fallback 邏輯接手(該 page 走平均分配 + 最後吃餘數)。
**注意**:case 4 整數性失敗也走同一個 fallback channel,但 reason 不同,trace 可區分。

#### 4.4.6 算 derived_page_points

```python
blueprint.derived_page_points = sum(pos.points for big_q in blueprint.structure.big_questions
                                    for sub_q in big_q.sub_questions
                                    for pos in sub_q.answer_positions)
```

#### 4.4.7 新增 source 值(INTERFACE_CONTRACT §10.6 同步)

- `"server_reconciled"`:case 4 reconcile 時用,標明 sub_q.publisher_points 不是 AI 抽的,是 server 從 big_q 反向覆寫的
- 這個 source 值要同步加入 SPRINT_A_INTERFACE_CONTRACT.md 內 publisher_points_source enum

#### 4.4.8 設計推測標註(將來 bug 回頭看用)

本節走「big_q 反向覆寫」是 Sprint A Day 5 最佳推測(方案 B),前提假設:
- 出版社印大題總分比印小題分數可信
- 衝突 case 較罕見(W3 prompt c' 改完後 sub_q 為 null 是主流,case 4 觸發機率低)
- big_q ÷ sub_q 數 不為整數時 fallback 停手,不冒險 reconcile

若將來 case 4 大量觸發 + reconcile 後實測配分不合理,翻案候選:
- 改走方案 A(純停手)
- 改走方案 D(AI sum_check 仲裁)
- 改走方案 E(hybrid,差距小於 X% 走 reconcile,大於走 stop)

翻案信號(對齊 BLUEPRINT_PASS3_PROMPT §6 第 6 條):
- case 4 reconcile 失敗率 > 30%
- big_q÷sub_q 不為整數的 case 頻繁出現
- 反向覆寫後跟人工複核結果不一致比例高

#### 4.4.9 已知限制:per_X 非整數時的 positional bias(W4 Day 5 新增 caveat,Sprint B 處理)

§4.4.1(case 1 跨層下放)與 `_distribute_sub_q_to_pos`(case 2/3/4 標準下放)的均分演算法,在 `per_pos = total / N` **非整數**時,採「N-1 個取 floor、最後一個吃餘數」策略。此策略有兩個已知缺陷,Sprint A 不修,留債到 Sprint B:

**缺陷 1:位置敏感(positional bias)**

「最後一個吃餘數」會讓 `answer_positions[]` 內**最後一個 pos** 的配分異常偏高,前 N-1 個取下界。實際 pos 在陣列內的順序由 Pass 2(空間抽取)決定,排版又由出版社頁面決定 → 變相把「卷面排版位置」引入了配分,違反「配分歸屬應由出版社語意決定」這條原則。

真實 case(W4 pivot-23-paper Page 1 重跑後預期):
- Q2(big_q=6, 4 pos, case 1):per_pos=1.5 → server 算出 `1 / 1 / 1 / 3`(case 1 跨層直接均分,最後一個 pos 吃所有餘數 6 - 1×3 = 3),出題者本意可能是「每 pos 2 分,共 4 pos 但部分不計分」
- Q3(big_q=6, 5 pos checkbox, case 1):per_pos=1.2 → server 算出 `1 / 1 / 1 / 1 / 2`,出題者本意是「5 選 3,正解各 2 分、干擾選項 0 分」
- Q4(big_q=10, 8 pos, case 1):per_pos=1.25 → server 算出 `1 / 1 / 1 / 1 / 1 / 1 / 1 / 3`(case 1 跨層直接均分,最後一個 pos 吃所有餘數 10 - 1×7 = 3),出題者本意是「每 pos 2 分,共 8 pos 但 3 個不計分」。**注意**:Q4 是 case 1「跨 sub_q 邊界一次均分到 pos」最極端的位置敏感案例 — 整題只有最後一格特別高分

**缺陷 2:無法區分「均分對」vs「配分歸屬模糊」**

當 `per_pos` 整除時,均分結果 = 真實(例:Q1, big_q=14, 7 pos → 2/2/2/2/2/2/2)。當 `per_pos` 不整除時,**任何均分結果都不會等於真實**,演算法仍會輸出一組數字。這組數字是「強行填數」,不是「正確均分」。

**影響範圍評估**

| 系統 | 是否受影響 |
|---|---|
| 鎖定 #16「對題數 / 總題數」點數公式 | ❌ 不受影響(公式不看 pos.points) |
| 學生實得點數 / 扭蛋 / 等級 | ❌ 不受影響 |
| TeacherPage 統計(score) | ⚠️ 受影響(顯示精度) |
| BaselineDetailPage 顯示的 score | ⚠️ 受影響(顯示精度) |
| Production ResultPage「得 X 分 / 共 Y 分」 | ⚠️ 受影響(顯示精度,Sprint B 任務) |
| 老師人工 override 看到的分數基準 | ⚠️ 受影響(顯示精度) |

**Sprint A Day 5 處置**

- §4.4.1 / `_distribute_sub_q_to_pos` 演算法本身**不動**(保留「最後吃餘數」)
- **不**新增 `pos.points_source` enum 值(避免 migration / 避免 INTERFACE_CONTRACT §10.6 衝擊)
- 在 `SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md` §3.5 觀察性 log 記錄非整除 case(見該文件 §3.5 / L1 uneven log)
- 留債到 Sprint B 解決

**Sprint B 候選修法**

- 重新設計 pos 層配分邏輯(例如對 checkbox 題型走特殊路徑,對齊 SPRINT_A_DAY5_KICKOFF §3.2.4 的 Q3 干擾選項配分歧義)
- 引入 `publisher_derived_uneven` enum + UI 警示
- 把餘數平均散布到前 K 個 pos(緩解位置敏感)
- 改用浮點 + UI 顯示時 round(違反塊 2 §5 S3,不建議)

**翻案信號**

若 W4 重跑 + 後續藍圖跑都顯示 uneven 占比很低,代表 positional bias 影響面有限 → Sprint B 可降此缺陷優先序;反之 uneven 占多數 → Sprint B 必修。具體閾值留待實測決定,本節不預設數字。

### 4.5 Fallback:抽不到配分

如果 Pass 3 抽出來 `interpreted_points` 大多為 null 或 sum 極低(代表卷面真的沒印),走 fallback:

```
total = round 內所有 pages 平均分配 (e.g. round 有 2 page,每頁假設 50 分)
   ★ Sprint A MVP 因為沒辦法跨 page 計算(pivot-23-paper 只有 1 頁),
     fallback 假設「該頁 = 全部 100 分」
N = blueprint.structure.totals.answer_positions
base = floor(該頁分 / N)
remainder = 該頁分 - base * N
前 N-1 個 pos: points = base, points_source = "fallback_evenly"
最後 1 個 pos: points = base + remainder, points_source = "fallback_remainder"
```

→ 也就是 Day 3 嘗試讓 AI 自己算的那套公式,**改在 server 端算**,而且**只在 Pass 3 抽不到時才用**。

### 4.6 Round 層 sum validation(在 assessment 層級)

```
trigger: assessment 內所有 expected_pages 數量的 blueprints 都入庫後
       OR Sprint A 手動觸發

for assessment:
    total = sum(blueprint.derived_page_points for all blueprints under this assessment)
    if total === 100:
        assessment.validation_status = "valid"
    else:
        assessment.validation_status = "invalid_sum"
        # 顯示「Round X: pages 加總 = Y,預期 100」
        # 擋下 production 使用,但不擋 Sprint A baseline 跑
```

Sprint A 階段 pivot-23-paper 因 Page 2 空白卷未拍到 → trigger 條件不滿足 → validation_status 保持 `page_2_missing` → Sprint A baseline 仍可跑(因為 baseline 跑的是 page-level)。

---

## 5. Prompt v2 對應改造(Day 5 任務,本節寫設計)

`grading-prompt-v2.js` 改三處:

### 5.1 §2 prompt 文字「批改原則」段

**刪掉**:
```
N = blueprint.structure.totals.answer_positions
base = Math.floor(100 / N)
remainder = 100 - base × N
...
```
**整段刪掉**(對應 Day 3 §9.2 失敗的那個指令)。

### 5.2 §2 prompt 輸出格式 `result.questions[i]`

**刪除**這兩個欄位的 AI 填寫要求:
- `points_earned`
- `points_possible`

只保留:`is_correct`、`student_answer`、`correct_answer`、`feedback`、`number`(pos_id)。

→ Prompt 真的只負責「對 / 錯」,完全不碰分數。

### 5.3 `validateV2Output`

把 §9.2 的 `sum(points_earned) === score` 檢查**從 prompt 輸出 validate 改為 server post-process 後 validate**:

```js
// 流程:parse → postProcess → validate (而非 parse → validate)
const parsed = parseGradingResponseV2(rawText);
const processed = postProcessV2Scoring(parsed, blueprintSnapshot);
validateV2Output(testId, processed, blueprintSnapshot);  // 此時 sum === score 必通過
```

### 5.4 新增 `postProcessV2Scoring` function

```js
export function postProcessV2Scoring(parsedResult, blueprint) {
  // 從 blueprint_snapshot 讀每個 pos 的 points
  const posPointsMap = {};
  for (const bq of blueprint.structure.big_questions) {
    for (const sq of bq.sub_questions) {
      for (const pos of sq.answer_positions) {
        posPointsMap[pos.pos_id] = pos.points;  // 必非 null(Pass 3 後保證)
      }
    }
  }

  // 補 points_earned 到 phase_3_judgments
  let totalEarned = 0;
  let totalPossible = 0;
  for (const j of parsedResult.phase_3_judgments) {
    const possible = posPointsMap[j.pos_id];
    const earned = j.is_correct ? possible : 0;
    j.points_possible = possible;
    j.points_earned = earned;
    totalEarned += earned;
    totalPossible += possible;
  }

  // flatten 到 result.questions[]
  for (let i = 0; i < parsedResult.result.questions.length; i++) {
    const q = parsedResult.result.questions[i];
    const j = parsedResult.phase_3_judgments[i];
    q.points_earned = j.points_earned;
    q.points_possible = j.points_possible;
  }

  parsedResult.score = totalEarned;
  parsedResult.total_points = totalPossible;  // ★ 注意:該頁的滿分,不一定是 100

  return parsedResult;
}
```

**重要**:`total_points` 是**該頁的滿分**(= derived_page_points),不是 100。因為一頁可能只佔 round 的 60 分。UI 顯示「Page-level X / 60」而不是「X / 100」。

---

## 6. UI 顯示規則(對齊延伸 1 廢頁規則 γ)

### 6.1 BaselineDetailPage(Sprint A 主場)

對齊 PROMPT_V2_DRAFT §5「UI 相容層 flatten 邏輯」,UI 顯示**該 page 的分數**:

```
顯示:「對 X 題 / 共 Y 題」
顯示:「Page 1 得分:Z / total_points」  ← total_points = derived_page_points,不一定 100
顯示:「Round 總分:待 Round 完整才顯示」(若 assessment.validation_status !== "valid")
顯示:「Round 總分:R / 100」(若 valid)
```

### 6.2 Production ResultPage(Sprint B 任務)

- Page-level 顯示「該頁 X 分 / Page 滿分 Y 分」
- Round-level 顯示「Round R / 100」**只在 Round 完整時顯示**
- 點數系統:對齊鎖定 #16「對 X / 總 Y × base_points」,跟頁/round 概念脫鉤

---

## 7. 延伸 1:廢頁 / 缺頁規則(方案 γ)

```
場景:Round 預期 N 頁,學生只交 M < N 頁
  → Round 整體 validation_status = "incomplete"
  → 已交 pages:正常批改 + 該頁 server 算分(以該 page 的 derived_page_points 為滿分)
  → Round 總分:不顯示 / 顯示「待補頁才能算 round 總分」
  → 點數系統:已交 pages 先發放部分點數(對齊鎖定 #16「對 X / 總 Y × base_points」)
  → 等其他 pages 上傳後:
     - server 端合併 → 重算 round 總分
     - server 不重發點數,只更新 round 總分顯示
     - 全部 pages 都進來且 sum === 100 → validation_status = "valid"
```

**Sprint A 不寫進 code**(因為 Sprint A 只跑 baseline,不跑 production 學生交頁流程),只寫進設計文件 + skill 文件。
**Sprint B / C 拿這份規則進 production code**。

---

## 8. 延伸 2:藍圖建立時兩頁配對

### 8.1 Sprint A 走 manual(對齊 Path A 手動建藍圖)

```
1. 老師(或開發者)決定:這份評量是幾頁 round → 建 assessment_id
2. 為每頁分別跑 Pass 1 + Pass 2 + Pass 3,建一份 blueprint
3. blueprint.assessment_id = 該 round 的 ID
4. blueprint.page_number = 1 / 2 / 3 ...
5. 全部 pages 建好後 → 跑 assessment-level sum validation
```

### 8.2 pivot-23-paper 在 Sprint A 的處理(實例)

```
建 assessment:
  assessment_id = "round-pivot-23"
  expected_pages = 2
  validation_status = "page_2_missing"  ← Sprint A MVP 接受這個狀態

backfill pivot-23-paper:
  blueprint_id = "pivot-23-paper" (沿用既有 ID)
  assessment_id = "round-pivot-23"
  page_number = 1
  跑 Pass 3 → 抽配分
  → 假設 Pass 3 抽出每題分,server 後處理算出 derived_page_points = 60
```

**Sprint A 收尾條件**(對齊裁決):
> 「至少 1 份 page-level blueprint」(原定義保留,不變)
> 註:assessment-level sum=100 validation 在 Sprint A 因 pivot-23-paper Page 2 空白卷未拍到,
> 該 round 標 `validation_status="page_2_missing"`,不影響 Sprint A 收尾。
> Sprint B 完整驗證(拍 Page 2、跑 Pass 3、驗 sum=100)。

### 8.3 Sprint B 規模化的配對(本文件不解,留給 Sprint B)

對齊 BLUEPRINT_PRODUCTION_SCALING_NOTES §2.3 路徑 C 規模化討論,Sprint B 開工時討論「老師批量掃描 → 自動 metadata 配對」的設計。

---

## 9. 延伸 3:學生上傳時系統辨認哪頁(留 Sprint B)

production 真實問題,本文件不解。Sprint B 開工時討論。可能方向:
- 學生上傳時手動選回合 + 頁(對齊鎖定 #2 學生只選 source 的精神)
- AI 自動辨識(看評量左上角的單元/回數標記)
- QR code / 條碼

→ **Sprint A 不寫進 code,不寫進 schema,Sprint B 必解**。

---

## 10. Day 4 ~ Day 5 工作分配

### Day 4 (本文件當下)

| 工作項 | 文件 | 狀態 |
|---|---|---|
| W1 | 本文件 `BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` | 🟢 完成 |
| W2 | `SPRINT_A_INTERFACE_CONTRACT.md` §10 + `migrations/008_sprint_a_v2.sql` | 🟡 待寫 |
| W3 | `BLUEPRINT_PASS3_PROMPT.md` | 🟡 待寫 |
| W4 | 跑回 pivot-23-paper 驗 Pass 3 + 配對 | 🟡 W3 完成後跑 |

### Day 5

| 工作項 | 內容 |
|---|---|
| W5 | 改 `grading-prompt-v2.js`(刪算分公式 + 加 `postProcessV2Scoring` + 對齊本文件 §5)|
| W6 | 跑回 pivot-02 全對 + 錯答兩份驗證 #24 #25 + sum 修好 |

---

## 11. 不做的事 / 風險邊界

| 不做 | 為什麼 |
|---|---|
| 改 `server/lib/grading-prompt.js`(v1) | 對齊鎖定 #17、Sprint A 不修 v1 |
| 改 `autoAssignPoints`(server/index.js line 628-637)| v1 production 邏輯,A+D 是 v2 path 的新邏輯,並行不取代 |
| 擴 prompt v2 修其他 mode(#1 #4 #21 #22 #23)| A+D 只修分數計算,不順手修其他 |
| 擴範圍到藍圖編輯 UI | Sprint B 任務 |
| 擴 baseline_tests schema | 配分資訊全部存在 `blueprint_snapshot` jsonb 內 |
| 對 pivot-23-paper Page 2 強行補拍 | 使用者選擇「Sprint A 只能 Page 1 電藍圖」,Page 2 留 Sprint B |
| 在 Sprint A code 內實作延伸 1+2+3 production 邏輯 | Sprint A 只跑 baseline,不跑 production 交頁流程 |

---

## 12. 鎖定的關鍵設計選擇(Sprint A → Sprint B 繼承)

這些選擇 Sprint A 做了,Sprint B/C/D 必須繼承不能改:

1. **配分歸屬層級 = round / assessment,不是 page** — page 是衍生量
2. **Pass 3 只抽題分,不抽頁分** — 出版社不標頁分
3. **server 端算分,prompt 不算分** — Day 3 §9.2 失敗血淚教訓
4. **「最後一個吃餘數」邏輯保留為 fallback** — Pass 3 抽不到時用
5. **`points_source` audit trail 必存** — 複核時知道分數哪來、能不能信
6. **assessment.validation_status `page_X_missing` 為合法狀態** — Sprint A MVP 階段允許,Sprint B 觸發警示
7. **學生點數系統脫鉤於 round 是否完整** — 鎖定 #16「對 X / 總 Y × base_points」,跟頁/round 無關

---

## 13. 預期反對意見 / FAQ

### Q1:Pass 3 多一次 API call,藍圖建立成本上升?

A:BLUEPRINT_PRODUCTION_SCALING_NOTES §2.3 寫「production 1 份藍圖總工時 ≈ 10 min 人力 + 30 秒 AI」,Pass 3 加上去 ≈ 10 min + 45 秒。可接受。

### Q2:出版社配分如果跟「題目實際難度」不匹配怎麼辦?

A:出版社問題,不是 AI 問題,藍圖如實反映。鎖定 #4「老師可手動調配分」+ `points_source = "manual_override"` 是兜底機制。

### Q3:Pass 3 抽錯怎麼辦?

A:`points_source` 記錄抽出來的來源,藍圖建立的「人工複核」(BLUEPRINT_PRODUCTION_SCALING_NOTES §3.5)會看到 publisher_total ≠ 100、low confidence 等紅旗。Sprint A MVP 階段使用者就是複核者,看到不對手動改即可。

### Q4:v2 path 已經跑通(Day 3 5/6 看點),改 v2 會不會打破 Day 5 規劃?

A:A+D 只刪 prompt 內算分公式 + 加 server postProcess。Phase 1 / Phase 3 / matches_blueprint / expected_answer / pos_id 全不動。Day 5 跑 pivot-02 全對 + 錯答兩份的核心訊號(#24 #25)不受影響。

### Q5:出版社用 % 標(不是分數)怎麼辦?

A:Pass 3 prompt 加識別規則:`(每題 5%)` 等同 `(每題 5 分)`,如果整份卷子用 % 標,server 後處理把 % 當 「5/100」 處理,並將 publisher_total 從 100 校驗。

### Q6:多份 round 共用同一份 page 的情況(很罕見但邏輯上存在)?

A:Sprint A 不考慮這個 edge case。設計上 `blueprints.assessment_id` 是 1:N(一個 assessment 多 page),不是 N:N。Sprint B 規模化時若真的遇到 → 重新設計 schema。

---

## 14. 後記:這次設計擴張的元教訓

對齊 SPRINT_0_FINAL_PIVOT §19.5「使用者每次都比 AI 早一步」的累積:

**第 1 次**:紅筆解析(2026-05-20)— 使用者廢掉紅筆,AI 想修 prompt
**第 2 次**:30 份目標(2026-05-21 對話 A)— 使用者判 13 份夠廢就夠廢
**第 3 次**:分數 → 逐題對錯(2026-05-21 對話 B)— 使用者判 human_truth_score 不該主導
**第 4 次**:藍圖先行(2026-05-22 Sprint A Day 1)— 使用者判藍圖必須先行
**第 5 次**:risk_tags 不留位(2026-05-22 Day 1)— 使用者判 schema 留位是警訊
**第 6 次**(本次 Day 4):**配分歸屬層級 = round 不是 page** — 使用者判單頁假設錯了

**模式**:AI 容易在「現有框架內 debug」(Day 3 一直想修 §9.2 餘數公式 prompt),使用者比較容易跳出框架重定義問題(「藍圖建立時就讓 AI 識別出版社印的分」+「一回合是 2 頁不是 1 頁」)。

**對下個 Sprint(Sprint B)接手的 Claude 的提醒**:
- 看到 Day 4 的設計時,先問「assessment vs page 這個區分對嗎?」而非「怎麼實作這個 schema?」
- 看到「Pass 3」這個概念時,先問「production 階段 Pass 3 應該由誰跑、什麼時候跑?」而非「Pass 3 prompt 怎麼寫?」
- 遇到反覆 debug 不順時,先停下來問「我們在量的東西本身是不是錯了」

---

*End of BLUEPRINT_POINTS_AND_ROUND_DESIGN.md*
