# GAME MVP v0.1 — 整合世界藍圖（plan.md 起點）

> 作業點數 → 一個 RPG 角色（簡單探險）→ 商店 + 藏書館兩棟建築 → 一隻寵物
> 草擬者：web Claude（無 repo 存取）。狀態：**草稿，需 Claude Code 對照後才可實作。**
> 對應專案：安親班作業批改與遊戲化獎勵系統（homework-grader）

---

## §0 開工前必讀（Claude Code 必須先做，不可跳過）

這份 plan 由 web Claude 在**沒有讀到 `PROJECT_HISTORY.md` 與現行 Sprint 藍圖**的情況下草擬。實作前，Claude Code 必須：

1. **先跑 Boot Sequence**：讀完整的 `PROJECT_HISTORY.md` + 當前 Sprint 藍圖，`git log/tag/status/branch`，回報目前停在哪。
2. **對照鎖定決策**：本 plan 若與 §8 任何鎖定決策牴觸，**停下來問 Jason**，不要默默覆蓋。
3. **禁區（§11）絕對不碰**：`TeacherPage`（轉生審核／批改面板／週五活動／統計）、`src/contexts/StudentContext.jsx`、`src/lib/games.config.js`、前端 TTS、點數規則（§6.1 的 100 分制 + 賺取公式）。
4. **DB 變更**：一律新增編號 migration 檔（例如 `migrations/0NN_game_mvp.sql`），**不得**改既有 migration。
5. **成本**：本 Sprint 不呼叫 Claude API，無 per-call 成本；不適用成本閘門。

### DECISION-GW1 — 已由 Jason 拍板：**(A) 取代**

整合世界 v0.1 **取代**舊的「養成／建築／戰鬥三款分開」設計。`src/lib/games.config.js` 的 §11 禁區鎖定**就此被授權撤除**（Jason 明確同意 revisit），Claude Code 在 Boot 時須將此變更記入 `PROJECT_HISTORY.md §8`（新鎖定）與 §11（移除舊禁區項，改記為「退役中，勿擅自刪」）。

**但「取代」必須是安全取代，遵守下列強制條款（違反即停）：**

1. **先盤點學生資料（GW1-AUDIT，開工第一步）**：查舊三款（養成/建築/戰鬥）是否已有真實學生累積資料（寵物、建築、等級、扭蛋紀錄等）。
   - 若**無**真實學生資料 → 可乾淨取代。
   - 若**有** → 在動手前提出「轉換或補償方案」給 Jason 確認；未確認不得繼續。
2. **退役不刪（deprecate, not delete）**：舊資料表與 `games.config.js` 一律標記退役/唯讀保留，**不得 DROP、不得清空**，直到新系統穩定且 Jason 同意清理（屆時走另一個獨立決策）。
3. **絕不銷毀已累積進度**（§2 原則 4）：任何學生在舊遊戲裡已得到的東西，不因取代而消失。
4. **§6.1 點數規則不受影響**：取代的是「遊戲玩法」，不是「作業點數賺取」。`game_points` 賺取公式仍鎖定。

> 在 `PROJECT_HISTORY.md §8/§11` 正式更新前，舊鎖定仍優先於本 plan。

---

## §1 Sprint 目標與範圍

**目標（一句話）**：跑通「寫作業賺點數 → 投資建築 → 角色探險成長 → 寵物加成」這個**單一學生帳號內**的最小閉環，驗證它有不有趣、能不能拉動寫作業。

**範圍內（v0.1）**：1 個 RPG 角色、1 種探險、2 棟建築（商店、藏書館）、1 隻寵物、雙貨幣、最小資料表、最小前端顯示。

**範圍外（明確延後，見 §9）**：打鐵鋪／醫院／黑市／澡堂／城牆／飼養殿、職業鐵三角的合作玩法、班級合作王、gacha 整合、學生間交易、社交層、紙娃娃換裝外觀（屬另一條 track）。

---

## §2 本 Sprint 鎖定的設計原則（來自前期討論共識）

1. **乙結構（個人世界）**：每個學生有自己的角色／建築／寵物，互相影響**只發生在同一學生帳號內**，不跨學生。
2. **互相影響閉環**：建築加成自己的角色；寵物加成自己的角色與探險；探險產出回頭餵建築與寵物。
3. **雙貨幣**：見 §5。
4. **絕不銷毀已累積進度**：任何機制不得扣除／摧毀學生已擁有的東西（延續「不要懲罰性機制」原則）。
5. **內容即資料**：建築／物品／寵物／探險／加成數值全部是「定義表」裡的資料列，新增內容＝新增資料，不改引擎程式。

---

## §3 資料模型

分兩類，永遠分開：**定義表**（規則書，全班共用）與**狀態表**（每個學生各自）。所有新表用 `game_` 前綴。

### 3.1 定義表（rulebook，v0.1 最小子集）

```sql
-- 建築定義
game_buildings (
  id            text primary key,      -- 'shop' | 'library'
  name_zh       text not null,         -- '商店' | '藏書館'
  description   text,
  asset_url     text,                  -- 沿用 assets.config.js 風格，放網址
  created_at    timestamptz default now()
)

-- 建築每一等級的花費與加成（加成是資料，不是程式）
game_building_levels (
  building_id   text references game_buildings(id),
  level         int  not null,
  cost_points   int  not null,         -- 花「作業點數」升級（見 §5）
  effect_type   text not null,         -- 只能是 §4 詞彙表裡的字串
  effect_value  numeric not null,
  primary key (building_id, level)
)

-- 物品 / 裝備定義
game_items (
  id            text primary key,
  name_zh       text not null,
  slot          text,                  -- 'weapon' | 'armor' | 'consumable' ...
  shop_tier     int not null,          -- 商店等級 >= 此值才買得到
  price_gold    int not null,          -- 用「金幣」買（見 §5）
  base_power    int default 0,
  asset_url     text
)

-- 寵物定義
game_pets (
  id            text primary key,
  species_zh    text not null,
  effect_type   text not null,         -- §4 詞彙表
  effect_value  numeric not null,
  asset_url     text
)

-- 探險定義（v0.1 先一種即可）
game_expeditions (
  id              text primary key,
  name_zh         text not null,
  required_power  int  not null,
  cooldown_sec    int  not null,
  reward_xp       int  not null,
  reward_gold     int  not null,
  item_drop_id    text references game_items(id),  -- 可空
  item_drop_rate  numeric default 0                -- 0~1，受 loot_luck 加成
)
```

### 3.2 狀態表（per-student，記錄每個學生做了什麼）

```sql
-- 學生的角色（v0.1 一人一隻）
game_characters (
  student_id     text primary key,      -- 對應現有學生鍵
  level          int default 1,
  xp             int default 0,
  base_power     int default 10,
  role           text default 'dps',    -- 'dps'|'tank'|'healer'（鐵三角先存著，玩法延後）
  equipped_pet   text references game_pets(id),  -- 可空
  next_expedition_at timestamptz,        -- 探險冷卻
  updated_at     timestamptz default now()
)

-- 學生錢包（金幣；未來其他資源加欄位即可）
game_student_wallet (
  student_id  text primary key,
  gold        int default 0
)

-- 學生已蓋的建築與等級
game_student_buildings (
  student_id   text,
  building_id  text references game_buildings(id),
  level        int default 1,
  primary key (student_id, building_id)
)

-- 學生背包 / 已裝備
game_student_inventory (
  student_id  text,
  item_id     text references game_items(id),
  qty         int default 1,
  equipped    boolean default false,
  primary key (student_id, item_id)
)

-- 學生擁有的寵物
game_student_pets (
  student_id  text,
  pet_id      text references game_pets(id),
  primary key (student_id, pet_id)
)
```

> `game_points`（作業點數）**沿用現有 schema，不在此重建**。Claude Code 在 Boot 時確認它現在存在哪（§6.1）。本 Sprint 只「花用」它（扣減），**不改它的賺取公式**。

---

## §4 效果詞彙表（effect vocabulary）

引擎只認得這組固定字串。建築／寵物的 `effect_type` 只能填這裡有的值。

| effect_type | 意義 | v0.1 用在 |
|---|---|---|
| `xp_gain_pct` | 探險獲得的 XP 加成 % | 藏書館 |
| `shop_tier` | 解鎖更高階商品（值＝可買到的最高 tier） | 商店 |
| `loot_luck_pct` | 探險掉寶機率加成 % | 寵物 |
| `power_pct` | 角色戰力加成 %（保留給未來寵物/裝備） | （備用） |

**規則**：新內容只要用上表現有詞彙 → 純資料（A 級，見 §6）。
要新增一個全新 `effect_type` → 動引擎程式（B 級），且必須過 smoke test 後才列入本表。

---

## §5 雙貨幣

| 貨幣 | 來源 | 用途 | 性質 |
|---|---|---|---|
| **作業點數**（`game_points`，現有） | 寫作業批改（§6.1，鎖定不改） | 蓋／升級建築（基礎建設投資） | 稀有、激勵核心 |
| **金幣**（`gold`，本 Sprint 新增） | 探險產出 | 在商店買物品（日常消耗） | 靠玩遊戲產出，自成循環 |

設計意圖：作業點數負責「基礎建設」這種有份量的決策，金幣負責日常購買。這樣作業點數不會貶值成唯一貨幣，遊戲也有自己的內部產出循環。**兩者帳本分離，不可互換。**

---

## §6 MVP 核心循環（v0.1 要跑通的）

1. 學生寫作業 → 批改 → 得 `game_points`（**現有流程，不動**）。
2. 花 `game_points` 蓋／升級 **商店**、**藏書館**。
3. 角色去**探險**：檢查 `required_power`、檢查冷卻 → 回傳 `reward_xp + reward_gold + 機率掉寶`。
4. **藏書館等級** → `xp_gain_pct`，放大探險 XP。**商店等級** → `shop_tier`，解鎖更好的商品。
5. **寵物**裝備到角色 → `loot_luck_pct` 提高掉寶。
6. XP 累積 → 角色升級 → `base_power` 提高 → 能挑戰需求更高的探險 → 更好的產出。閉環成立。

---

## §7 變更流程（未來新增/修改內容怎麼做）

**A 級 — 內容變更（只動資料，零部署）**：平衡微調、用現有 §4 詞彙的新建築/寵物/物品/探險。
- 初期：直接在 Supabase 表格編輯器改 `game_*` 定義表的數值列。
- 內容變多後：建一個掛在 `TEACHER_PASSWORD` 後的「內容管理表單」（屬未來 B 級小工程）。

**B 級 — 新機制（動程式，走完整 Sprint）**：新增 `effect_type`、新子系統（黑市/合作王等）。
- 走 sprint-handoff-protocol，Claude Code 實作引擎能力 + 資料結構 → 過 smoke test → 寫進 `PROJECT_HISTORY.md`。

---

## §8 平衡與版本紀律

1. **只對未來生效**：漲價／削弱不回頭追扣已擁有者；必要時對舊持有者保留原值（grandfather）。
2. **版本欄位**：定義表的每次調整記入 `PROJECT_HISTORY.md`（含日期），方便日後對照學生行為。
3. **先試算再上線**：大幅平衡調整前，先拿幾個樣本學生試算影響（沿用 baseline 取樣習慣）。
4. **Schema 只增不改**：新欄位可為空 + 預設值；新內容用新列/新表；絕不重新賦予舊欄位新意義。

---

## §9 本 Sprint 任務清單（Claude Code 實作項，依序）

> 開工前提：DECISION-GW1 已由 Jason 拍板、Boot Sequence 五道閘門全綠。

- [ ] 0. 跑 Boot Sequence，回報 git 狀態與目前 Sprint，確認 DECISION-GW1 = (A) 取代
- [ ] 0b. **GW1-AUDIT**：盤點舊三款是否有真實學生資料；有則先提轉換/補償方案給 Jason，未確認不得繼續
- [ ] 0c. 將舊 `games.config.js` 與相關舊表標記**退役/唯讀**（不刪、不清空）；§8/§11 記錄此變更
- [ ] 1. 新增 migration：建立 §3 的 `game_*` 定義表與狀態表（新編號檔）
- [ ] 2. seed 定義資料：商店 / 藏書館（各 1~3 級）、1 種探險、3~5 件物品、1 隻寵物
- [ ] 3. 引擎：效果套用器（讀 §4 詞彙，計算角色有效數值）
- [ ] 4. 後端 API：蓋/升級建築（扣 `game_points`）、買物品（扣 `gold`）、出發探險（產出 xp/gold/掉寶 + 冷卻）
- [ ] 5. 前端：最小顯示（角色狀態、兩棟建築、背包、寵物、探險按鈕）— **不碰禁區檔案**
- [ ] 6. smoke test：見 §10
- [ ] 7. Closeout：更新 `PROJECT_HISTORY.md`（§8/§9/§10/§11）、打 tag

---

## §10 驗收（smoke test，當門檻）

延續「smoke test 當驗收門檻」紀律，至少涵蓋：

- [ ] 蓋建築正確扣 `game_points`；點數不足時拒絕且不扣
- [ ] 升級藏書館後，探險回傳的 XP 確實套用 `xp_gain_pct`
- [ ] 商店等級提高後，對應 `shop_tier` 的物品才買得到
- [ ] 買物品正確扣 `gold`；金幣不足時拒絕
- [ ] 探險冷卻期間無法重複出發
- [ ] 裝備寵物後，掉寶率確實套用 `loot_luck_pct`
- [ ] 角色 XP 達標正確升級、`base_power` 提高
- [ ] **回歸**：既有批改流程與 `game_points` 賺取完全不受影響（§6.1 未被動到）

---

## §11 Closeout 提醒（Sprint 收尾時）

- 更新 `PROJECT_HISTORY.md`：§9 加產出、§10 更新待辦、§8 若 DECISION-GW1 鎖定則記錄、§11 若有新禁區則補上（例如 `game_*` 引擎完成後哪些不要再亂改）
- 打 tag、push、寫一段 release note
- 明確告訴 Jason：下一階段建議（例如打鐵鋪 + 金幣 sink，或紙娃娃外觀 track）

---

*本文件為起點草稿。最終權威是 `PROJECT_HISTORY.md` 與現行 Sprint 藍圖；兩者與本文件衝突時，以前者為準並請 Jason 裁決。*
