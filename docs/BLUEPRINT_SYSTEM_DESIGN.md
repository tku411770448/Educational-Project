# 評量藍圖系統設計文件

> **建立日期**:2026-05-18
> **建立背景**:Sprint 0 進行中、Commit B 開工前的架構討論
> **狀態**:🟡 設計討論,**未實作**。目標是為 Sprint 0 結束後的 Sprint 規劃預做準備。
> **重要**:這份文件**不是**要立刻動 code 或 DB schema。所有實作必須等 Sprint 0 baseline 完成、數據出來後重新檢視。
>
> **⚠️ 必讀連動文件**:`ANSWER_FLOW_REDESIGN.md`(2026-05-18 新增) — 使用者後續發現「藍圖貢獻者」可吸收「老師當天上傳答案」的工作,觸發整個系統工作流從 Pull 變 Push 的根本性翻轉。**那份文件補充了本文件未涵蓋的角色與資料流重組細節**,讀本文件時務必並讀。

---

## 0. 一句話總覽

把「批改流程」從「**每張作業都從零開始拆題+批改**」升級成「**先建立標準化評量藍圖庫(康軒/南一/翰林),批改時只做答案比對**」,以同時達成**準確度提升**與**單位成本下降**。

---

## 1. 戰略定位(2026-05-18 使用者決策)

| 決策點 | 選擇 | 影響 |
|---|---|---|
| 對外開放程度 | **開放給合作的安親班,需簽合作協議** | 需設計帳號權限、合作協議模板、藍圖庫使用條款 |
| 藍圖貢獻人力 | **拉 2-3 個合作安親班老師分擔** | 需要多人協作 UI、貢獻者排程、衝突處理機制 |
| Sprint 優先級 | **即便 v1 baseline > 90% 也要做(為了成本優化)** | 藍圖系統會排進 Sprint 3 或 4,不會被推遲到「準確度差才做」 |

**戰略含義**:這是一個**「半開放生態系」模型**。不是完全內部工具,也不是完全公益開源。需要設計合作協議、用戶權限、共享資源的治理機制。

---

## 2. 為什麼這個方向戰略上正確

### 2.1 市場結構支撐

台灣國小評量市場高度標準化:**康軒、南一、翰林**三大出版社涵蓋 95% 以上的安親班與學校使用量。這代表:

- 一份藍圖的潛在重用次數是 **1,000-10,000 倍**
- 一份藍圖預處理成本約 USD 0.04
- 分攤到 10,000 個學生 → 每學生分攤成本 ≈ USD 0.000004(幾乎零)

### 2.2 經濟模型試算

假設一份評量被 100 個學生寫(中型安親班一週的量):

| 方案 | 預處理成本 | 批改成本 | 總成本 | 每學生成本 |
|---|---|---|---|---|
| 無藍圖(現役 v1) | $0 | 100 × $0.043 = $4.30 | **$4.30** | $0.043 |
| 有藍圖 | $0.04 | 100 × $0.030 = $3.00 | **$3.04** | $0.030 |
| **節省** | | | **$1.26 (29%)** | **30%** |

擴大到每天 10,000 份的目標規模:
- 無藍圖:$430/day → $12,900/月 → **NT$390,000/月**
- 有藍圖:$304/day → $9,120/月 → **NT$275,000/月**
- **每月省下 NT$115,000**(且準確度更高、人工複核工時降低)

### 2.3 網路效應

- 越多合作安親班 → 藍圖庫越完整
- 藍圖庫越完整 → 對新加入的安親班吸引力越大
- 對你而言:藍圖貢獻者社群本身就是「進入障礙」,難被複製

---

## 3. 系統角色定義

藍圖系統會引入兩個現在沒有的角色:

| 角色 | 現有系統 | 加入藍圖後 |
|---|---|---|
| 學生 | 上傳作業照片 | 上傳作業 + 選出版社/年級/科目/單元(或用預設值) |
| 老師(安親班) | 上傳當天標準答案、複核批改 | 不變 |
| **藍圖貢獻者(新)** | — | 每學期前掃描整本評量,觸發 AI 生藍圖,人工確認後送審 |
| **藍圖審核員(新)** | — | 核可貢獻者送出的藍圖,有問題就退回修改 |
| **使用者(合作安親班)** | — | 簽合作協議後可查詢/使用藍圖庫批改 |

**初期人力分配**(根據 2026-05-18 使用者決策):
- 藍圖貢獻者:你 + 2-3 個合作安親班老師
- 藍圖審核員:你自己(初期)
- 規模擴大後再考慮分權

---

## 4. DB Schema 草案

> ⚠️ 這是**設計草案**,不是要現在執行的 migration。等正式進入藍圖 Sprint 才會寫成 `migrations/00X_*.sql`。

### 4.1 出版社字典 `evaluation_publishers`

```sql
id              uuid PRIMARY KEY DEFAULT gen_random_uuid()
name            text NOT NULL UNIQUE  -- '康軒' / '南一' / '翰林' / '何嘉仁' / ...
display_order   int4                  -- UI 排序用
is_active       boolean DEFAULT true
created_at      timestamptz DEFAULT now()
```

初始 seed:康軒、南一、翰林、何嘉仁、奇鼎、其他

### 4.2 合作安親班 `partner_organizations`

```sql
id                  uuid PRIMARY KEY DEFAULT gen_random_uuid()
name                text NOT NULL          -- 'XX 安親班 / YY 補習班'
contact_person      text
contact_email       text
agreement_signed_at timestamptz             -- 合作協議簽署日期
agreement_url       text                    -- 協議檔案位置(PDF)
status              text DEFAULT 'active'   -- active / suspended / terminated
created_at          timestamptz DEFAULT now()
```

### 4.3 用戶 - 組織 - 角色關聯 `user_org_roles`

```sql
id              uuid PRIMARY KEY
user_id         uuid                     -- 對應到使用者帳號
org_id          uuid REFERENCES partner_organizations(id)
role            text NOT NULL            -- contributor / reviewer / user / admin
created_at      timestamptz DEFAULT now()
```

### 4.4 藍圖主檔 `evaluation_blueprints`

```sql
id                  uuid PRIMARY KEY DEFAULT gen_random_uuid()
publisher_id        uuid REFERENCES evaluation_publishers(id)
grade               int4 NOT NULL              -- 1-6 年級
semester            text NOT NULL              -- '上學期' / '下學期'
academic_year       text                       -- '113' / '114'(學年度)
subject             text NOT NULL              -- '數學' / '國文' / '英文' / ...
unit_number         int4                       -- 第幾單元
unit_name           text                       -- '第四單元 整數的乘除'
evaluation_type     text                       -- '單元評量' / '段考' / '習作' / '隨堂'
page_number         text                       -- '第 12-13 頁'(可選)

-- 藍圖內容
blueprint_json      jsonb                      -- 完整題目藍圖(下面詳述)
total_questions     int4
question_types_summary jsonb                   -- 題型統計 {circle:2, matching:1, fill:10}

-- 來源照片
blank_paper_image_url    text                  -- 空白評量卷照片
answer_key_image_url     text                  -- 官方標準答案照片(若有)

-- 審核狀態
status              text DEFAULT 'pending_review'
                    -- pending_review / approved / disputed / deprecated
created_by_user_id  uuid                       -- 哪個貢獻者上傳
created_by_org_id   uuid                       -- 哪個組織貢獻
reviewed_by_user_id uuid                       -- 哪個審核員確認
reviewed_at         timestamptz

-- 統計
usage_count         int4 DEFAULT 0             -- 累計使用次數
last_used_at        timestamptz

created_at          timestamptz DEFAULT now()
updated_at          timestamptz DEFAULT now()

-- 唯一鍵
UNIQUE (publisher_id, grade, semester, academic_year, subject, unit_number, evaluation_type, page_number)
  WHERE status = 'approved'
```

### 4.5 藍圖版本歷史 `blueprint_versions`

(避免某人改壞了藍圖,保留歷史)

```sql
id              uuid PRIMARY KEY DEFAULT gen_random_uuid()
blueprint_id    uuid REFERENCES evaluation_blueprints(id)
version_number  int4 NOT NULL
blueprint_json  jsonb
changed_by      uuid
change_note     text
created_at      timestamptz DEFAULT now()
```

### 4.6 `blueprint_json` 內部結構(完整版)

```json
{
  "schema_version": "1.0",
  "page_layout": {
    "total_pages": 1,
    "has_example_section": true,
    "example_section_location": "top_left",
    "question_layout_type": "two_column"
  },
  "questions": [
    {
      "q_num": 1,
      "answer_type": "A_numeric",
      "question_text": "計算 24 + 18 = ?",
      "answer_position": "等號右側底線",
      "expected_answer": "42",
      "required_components": ["數字 42"],
      "scoring_weight": 1.0
    },
    {
      "q_num": 5,
      "answer_type": "D_circle",
      "question_text": "圈出比 100 大的數字",
      "all_options": ["12", "25", "100", "150", "8", "200"],
      "should_be_circled": ["150", "200"],
      "scoring_weight": 1.0,
      "uncertainty_handling": "若 Claude 無法判斷某個選項是否被圈,標 uncertain"
    },
    {
      "q_num": 8,
      "answer_type": "D_matching",
      "question_text": "連連看",
      "left_items": ["3+2", "7-1", "4×2"],
      "right_items": ["5", "6", "8"],
      "correct_pairs": [["3+2", "5"], ["7-1", "6"], ["4×2", "8"]],
      "scoring_weight": 1.0
    },
    {
      "q_num": 12,
      "answer_type": "B_number_with_unit",
      "question_text": "媽媽買了 5 條巧克力,平均分給 4 個小孩,每人幾條?",
      "expected_answer": "1 又 1/4 條",
      "required_components": ["數字 1 又 1/4 或 1.25", "單位 條"],
      "is_remainder_problem": false,
      "scoring_weight": 1.0
    }
  ],
  "example_section": {
    "exists": true,
    "content": "例:48 ÷ 8 = 6",
    "location": "第一題上方",
    "instruction_to_grader": "此區為示範,跳過不批改"
  },
  "metadata": {
    "generated_by": "claude-sonnet-4.6",
    "generation_cost_usd": 0.041,
    "generation_date": "2026-05-18",
    "human_reviewed": true,
    "reviewer_notes": "第 8 題連線答案 AI 抓錯,已修正"
  }
}
```

### 4.7 改造 `homework_status`

```sql
ALTER TABLE homework_status ADD COLUMN blueprint_id uuid REFERENCES evaluation_blueprints(id);
ALTER TABLE homework_status ADD COLUMN publisher_selected text;
ALTER TABLE homework_status ADD COLUMN unit_selected int4;
ALTER TABLE homework_status ADD COLUMN blueprint_mismatch_flag boolean DEFAULT false;
```

---

## 5. 學生端 UI 改動

### 5.1 上傳流程

**現役**:`[拍照] → [選 source(學校/安親班)] → [送出]`

**新流程**(兩層設計):

**快速模式**(預設):
```
[拍照] → [選 source] → [送出]
  → 系統用 AI 自動判斷出版社/單元(沿用現役 v1)
```

**精準模式**(點一下展開):
```
[拍照] → [選 source] → [選出版社] → [選年級/科目] → [選單元] → [送出]
  → 系統用藍圖批改
```

### 5.2 學生 profile 預設值

如果某學生綁定的安親班一律用康軒,系統自動把出版社預設為康軒。學生只要確認單元即可。**這個是降低國小生 UI 負擔的關鍵設計**。

### 5.3 找不到單元時的 fallback

```
1. 提示:「這份評量還沒在藍圖庫,將用傳統批改方式(可能稍慢)」
2. 仍然能批改(走現役 v1 流程)
3. 背景標記:「這份評量是熱門但缺藍圖的候選」,通知藍圖貢獻者
```

---

## 6. 藍圖貢獻者後台流程

### 6.1 路徑與權限

- 路徑:`/blueprint-admin` 或 `/teacher/blueprints`
- 權限:`user_org_roles.role IN ('contributor', 'reviewer', 'admin')`
- 不掛在學生端入口

### 6.2 上傳流程

```
[選出版社/年級/學期/學年度]
  → [選科目/單元/評量類型]
  → [拍/上傳空白評量卷照片](可多張,跨頁的評量)
  → [拍/上傳官方標準答案照片](若有,可選)
  → [按「AI 自動產出藍圖」]
  → Claude 跑藍圖 prompt → 輸出 blueprint_json
  → [貢獻者預覽 + 編輯介面]
  → [送審 / 直接核可(若貢獻者本身有審核權)]
```

### 6.3 預覽 / 編輯 UI 元素

- **左半邊**:空白卷照片(可放大)
- **右半邊**:Claude 產出的 `blueprint_json`,每題用 card 展示
- 每題 card 顯示:題號 / `answer_type` / 預期答案 / required_components
- 每題 card 操作:[編輯] [標記有問題] [刪除] [新增題目]
- **底部統計**:「12 題,2 題圈選,1 題連線,9 題填空」
- **底部按鈕**:[儲存草稿] [送審] [核可發布]

### 6.4 多人協作機制

| 情境 | 處理方式 |
|---|---|
| 衝突上傳(兩人同時為同一單元做藍圖) | 後上傳者看到「這份已存在,你要編輯還是放棄?」,並顯示前者狀態 |
| 審核分權 | 貢獻者可上傳,但要審核員核可才生效(status: `pending_review` → `approved`) |
| 版本歷史 | 藍圖被修改時自動寫一筆 `blueprint_versions` |
| 貢獻統計 | 後台顯示誰貢獻最多藍圖、誰的藍圖最常被使用 |

---

## 7. 批改流程的改變

### 7.1 有藍圖時(快速路徑)

```
學生上傳作業
  → 系統 SELECT blueprint WHERE publisher=X AND grade=Y AND subject=Z AND unit=U AND status='approved'
  → 找到藍圖 → 把 blueprint_json 塞進 prompt
  → Claude 只做「比對」工作(input/output token 大幅減少)
  → blueprint.usage_count += 1
  → 結果回傳
```

預估成本:每份從 NT$0.19 降到 **NT$0.08-0.12**

### 7.2 沒藍圖時(fallback)

```
學生上傳作業
  → 系統找不到對應藍圖
  → 走現役 v1 prompt 流程(全自動拆題+批改)
  → 背景記錄「此單元缺藍圖」,通知貢獻者社群
  → 結果回傳
```

### 7.3 藍圖錯誤時(安全網)

```
Claude 批改時若判斷「學生卷題目跟藍圖明顯不符」
  → 設 blueprint_mismatch_flag = true
  → 自動回退到「不用藍圖」的批改模式
  → 通知藍圖審核員:「此藍圖可能過期或錯誤,請複查」
```

### 7.4 藍圖品質回饋迴路

- 學生 / 老師可在 ResultPage 按「這題批改有問題」
- 若同一藍圖被多位用戶回報問題 → 系統自動標 `disputed`,進入審核員工作佇列
- 審核員修正後重新發布,版本號 +1

---

## 8. 風險與對策

### 8.1 版本差異(學年度、改版)

- 加 `academic_year` 欄位
- 學生上傳時可選「我用的版本」(若預設無法判斷)
- 改版時保留舊藍圖,新版本另開一筆

### 8.2 出版社改版

- 學生 / 老師回報機制(7.4)
- 審核員定期巡檢熱門藍圖
- 每學期初貢獻者社群盤點是否有改版

### 8.3 涵蓋率冷啟動

- 第一學期目標:康軒數學 1-6 年級各 4 個單元 = 24 份藍圖
- 沒藍圖的單元仍能正常批改(走 v1 fallback)
- 顯示「藍圖庫覆蓋率」儀表板,讓貢獻者有目標感

### 8.4 智財權問題(⚠️ 最重要)

**標準答案是出版社的版權財產**。將藍圖庫共享給多家合作安親班,**有踩到智財權地雷的風險**。

對策(根據使用者決策「簽合作協議」):
- 藍圖庫**僅限合作安親班授權使用**,不公開
- 合作協議應載明:
  - 藍圖只用於「批改該安親班學生作業」,不可二次轉售
  - 藍圖內容歸屬(誰擁有?貢獻者?平台?)
  - 出版社若提出異議,如何處理
- **強烈建議**:正式上線前**諮詢律師**,擬定合作協議範本
- 長期解:跟康軒/南一/翰林談合作授權(成為他們的數位服務夥伴)

### 8.5 國文/英文比數學難很多

- 數學:格式結構化,藍圖效益高
- 國文閱讀測驗:題目本身就是長文,藍圖難做
- 英文克漏字:有藍圖空間但需要不同 prompt
- **建議分階段**:Sprint 藍圖-A 只做數學,證明價值後再擴張

### 8.6 合作協議模板缺失

這是**技術以外的工作**,但跟系統上線同樣關鍵。需要準備:
- 合作協議範本(法務文件)
- 用戶條款(平台 ToS)
- 藍圖庫使用條款(資料治理)
- 隱私權政策(學生資料保護)

**這項工作建議找法律專業協助**,不在工程 sprint 範圍。

---

## 9. 兩個 Prompt 設計

藍圖系統需要兩個分開的 prompt:

### 9.1 藍圖生成 prompt(`blueprint-generation-prompt.js`)

輸入:空白評量卷照片 + (可選)官方標準答案照片
輸出:`blueprint_json`

關鍵設計:
- 強制 Claude 對每題輸出 `answer_type`(A-F,見 PROMPT_V2_DESIGN_NOTES §2)
- 強制標記示範區
- 強制描述「作答位置」
- 若有官方標準答案,直接抄入 `expected_answer`
- 若沒有,Claude 自己推算(精準度較差,需人工複核)

### 9.2 藍圖批改 prompt(`grading-with-blueprint-prompt.js`)

輸入:學生作業照片 + `blueprint_json`
輸出:批改結果(沿用現役 schema)

關鍵設計:
- 大幅縮短 prompt(因為題目結構已在藍圖中)
- 重點放在「答案比對」、「required_components 檢查」
- 加入 `blueprint_mismatch` 偵測:「如果學生卷題目跟藍圖差異 > 30%,標 mismatch」

---

## 10. 路線圖

### Phase 0(現在):完成 Sprint 0 baseline
- 不動藍圖系統
- 拍 30-35 份樣本,跑 baseline,看 v1 表現

**Sprint 0 樣本小調整建議**:
- 從 35 份樣本中,挑 **3-5 組「同一份康軒評量、不同學生」**(同一份評量重複拍 3 次,只是學生作答不同)
- 這樣 baseline 報告可以驗證「同一份評量 Claude 是否每次拆題結果一致」
- 若一致 → 藍圖預處理收益相對有限(現役已能穩定拆題)
- 若不一致 → 藍圖預處理價值極高(穩定性問題可由藍圖解決)

### Phase 1(Sprint 0 結束後):決策點

根據使用者明確決策(2026-05-18):**即便 baseline 表現好也會做藍圖系統,因為成本優化值得**。

但 Sprint 0 baseline 結果仍會影響**優先級**:
- 整體 > 95% → 藍圖系統可排在 Sprint 4(先做 Sprint 3 多份作業)
- 整體 80-95% → 藍圖系統 = Sprint 3 主題
- 整體 < 80% → 先套 prompt v2 修準確度,再做藍圖

### Phase 2(Sprint 藍圖-A):MVP

範圍最小化:
- 只做**數學**
- 只做**康軒**一個出版社
- 只做**1 個年級 × 1 個學期 × 4 個單元 = 4 份藍圖**
- 你自己當貢獻者 + 審核員 + 唯一用戶
- DB schema 完整建好,但只有 1 個合作組織(你自己)

**驗證目標**:
- 批改準確度真的提升了嗎?(目標:藍圖類型題 +15%)
- 成本真的降了嗎?(目標:每份成本 -25%)
- 老師複核工時降了嗎?

### Phase 3(Sprint 藍圖-B):擴張

- 加上南一、翰林
- 加上國文/英文(難度高,可選)
- 開放 2-3 個合作安親班老師當貢獻者(根據使用者 2026-05-18 決策)
- 簽第一份合作協議(找律師)
- 加入學生端「選出版社」UI(精準模式)
- 加上版本歷史、貢獻統計

### Phase 4(Sprint 藍圖-C):生態化(可選)

- 開放更多合作安親班
- 設計貢獻者獎勵機制(藍圖被使用 N 次 → 點數 / 報酬)
- 跟出版社談合作授權
- 藍圖品質回饋機制全自動化

---

## 11. 對 PROJECT_HISTORY.md / Sprint Blueprint 的影響(預期)

當這份設計正式進入實作時,要更新:

- `PROJECT_HISTORY.md §10` 加入「藍圖系統」優先級
- `PROJECT_HISTORY.md §8` 加入新鎖定決策:
  - 學生上傳時加「精準模式」(選出版社/單元),不改變「不選 subject」的鎖定原則(出版社不是 subject)
  - 藍圖系統獨立於正式批改系統,可選擇性啟用
- `PROJECT_HISTORY.md §11` 加入新「不要動」項目:
  - 合作協議範本不可未經法律審查改動
  - 藍圖 schema_version 一旦發布不可改動,只能新增版本

---

## 12. 待回答的開放問題

這些問題現在不用答,但 Sprint 藍圖-A 開工前必須答:

1. **用戶帳號系統怎麼做?** 現在只有「老師密碼」一個共用密碼。藍圖系統需要每個貢獻者有獨立帳號(才能追蹤誰貢獻了什麼)。要用 Supabase Auth?自建?
2. **學生 profile 怎麼綁定安親班?** 現役 `students` 表沒有「所屬組織」概念。要怎麼讓某個學生預設用某出版社?
3. **跨組織共享機制?** 若安親班 A 貢獻了康軒三上第四單元的藍圖,安親班 B 是否能直接用?(根據「合作生態系」定位,答案應是 Yes,但要在合作協議中載明)
4. **計費模型?** 平台對合作安親班是免費、訂閱、按用量計費?(這影響到要不要做計費系統)
5. **冷啟動的 MVP 範圍?** 用戶決策已選「拉 2-3 個合作安親班分擔」,但具體找誰?什麼時候開始?

---

## 13. 這份文件的下一步

- ✅ 存進 Project Knowledge(這份文件)
- ⏸ Sprint 0 完成前**不動手**
- 📌 Sprint 0 完成後,**專門開一個對話**討論「藍圖系統 Sprint 規劃」,把這份文件當起點,把 schema/UI/API 細化成可執行的 Sprint blueprint
- 📌 同時開始準備合作協議範本(找律師,跟工程平行)
