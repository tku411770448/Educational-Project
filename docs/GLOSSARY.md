# GLOSSARY — 藍圖系統術語對照表

> **建立日期**：2026-06-12（使用者拍板）
> **性質**：跨 Sprint 共用術語定義，解決「Pass N / 中文別名 / 程式識別字」混用造成的溝通歧義。
> **使用規則**：文件中術語**首次出現**用「中文別名（Pass N）」格式；程式碼識別字（pass1-prompt.js 等檔名、函式名、欄位名）**凍結不改名**，與中文別名並存。

---

## 1. 三趟 Pass 對照表

| 內部代號 | 中文別名 | 定義 | 輸入 | 產出 |
|---|---|---|---|---|
| **Pass 1** | **拆格** | 從空白卷圖片拆出大題／小題／作答格（pos）的三層階層結構，並標記題型（fill_blank / circle_choice / unknown 等） | 空白卷圖片（一頁） | `structure.big_questions[]`：含 big_q_id / sub_q_id / answer_positions[] / type |
| **Pass 2** | **填答** | 把標準答案填進拆格（Pass 1）產出的每個 pos 格子 | 標答紙圖片 ＋ Pass 1 輸出的 structure | `expected`：每個 pos 的 mode（exact / acceptable / checkbox）＋ value |
| **Pass 3** | **配分** | 從空白卷圖片抽出版社印在題目旁的配分標註（「(5 分)」「(每題 5 分，共 20 分)」等），產出 explicit_marks[] / interpreted_points[] / sum_check | 空白卷圖片 ＋ Pass 1 + Pass 2 已落地的 structure | `explicit_marks[]`：卷面掃描到的配分 raw list；`interpreted_points[]`：推理後每 big_q / sub_q 的 publisher_points；`sum_check`：該頁加總自檢 |

> **Prompt 草稿來源**：Pass 3 prompt 見 `docs/BLUEPRINT_PASS3_PROMPT.md` §2（含完整輸出規則、推理規則、7 種範例）。
> **Server 後處理**：Pass 3 只抽到 sub_q 層；pos 層配分由 server 後處理下放（見 `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §4.4）。

---

## 2. 藍圖概念澄清

### 2.1 「一份藍圖、三趟疊加」——不是兩份物件

**正確理解**：一份評量卷（一頁）只對應 **一個 `blueprints` 資料列**，三趟 Pass 的結果**疊加寫入同一個 structure jsonb 欄位**。

| 趟次 | 寫入欄位 | 時機 |
|---|---|---|
| Pass 1（拆格） | `structure.big_questions[]`（骨架） | 建藍圖第一步 |
| Pass 2（填答） | `structure…answer_positions[].expected` | 建藍圖第二步 |
| Pass 3（配分） | `structure…publisher_points` / `pos.points` | 建藍圖第三步（本週落地） |

**常見誤解（不要這樣想）**：
- ❌ 空白卷藍圖 ＋ 標答藍圖 = 兩份物件 → **錯**，只有一份
- ❌ Pass 3 是「另一份藍圖」 → **錯**，是同一份藍圖的第三趟

### 2.2 藍圖 vs 回合（round / assessment）

- **一份藍圖** = 一張照片（一頁）對應的 structure
- **一個回合（assessment）** = 學生繳交一份作業的最小單位（通常 2 頁 = 2 份藍圖）
- **配分歸屬層級 = 回合**（不是頁）；sum === 100 只在 round 層成立

詳見 `docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md` §2。

---

## 3. 雙閘門術語

| 術語 | 定義 |
|---|---|
| Gate 1（程式化） | `hasFullC1cEndorsement(Pass1) === true`：Pass 1 scoring extraction 覆蓋每個 big_q 且加總=100 |
| Gate 2（人工） | 使用者逐 pos 核可 Pass 2 expected，全 `o` 後寫 guard2 audit 欄 |
| 完整藍圖 | Pass 1 ✅ ＋ Pass 2 Gate 2 人工核可 ✅ |
| 雙閘門通過 | Gate 1 ＋ Gate 2 兩者皆過，同一份 blueprint 文件 |

---

## 4. 本週新增術語（2026-06-12）

| 術語 | 定義 |
|---|---|
| 軌道一 | 本週執行主線：拆格＋填答＋配分＋人工複核，目標 30-50 份藍圖 |
| 軌道二 | 延後至七月主線（延後非取消）：學生樣本擴量、批改準確度收斂、case-4 圍堵等 |
| NT$600 週閘門 | 本週 API 成本上限，取代原 NT$200/session 機制（詳 `docs/TEMPLATE_SPRINT_PLAN.md` §3） |

---

*End of GLOSSARY.md*
