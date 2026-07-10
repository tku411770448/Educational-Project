# Sprint A 啟動文件:可信度重建(路線 3.5)

> **建立日期**:2026-05-21(對話 B 結尾)
> **狀態**:🟢 已定路線,待 Claude Code / Cowork 開工
> **前置文件**:必讀 SPRINT_0_FINAL_PIVOT.md(尤其 §15-§19)
> **路線命名**:「3.5」 — 因為是「路線 3(可信度重建)+ 使用者洞察(藍圖先行)」的合成

---

## 0. 給接手 Claude / Cowork / Claude Code 的開場(30 秒讀完)

**你正在接手 Sprint A。Sprint 0 已收尾,你不需要重看 baseline。**

Sprint 0 結論一句話:**v1 prompt 不具備真正判定對錯的能力,因為系統沒給它標準答案可對照。**

Sprint A 的任務:**修這個根本缺陷**。具體做兩件事:

1. **藍圖系統最小可用版(MVP)** — 讓系統有地方存標準答案
2. **prompt v2 最小修正版** — 讓 AI 知道怎麼用標準答案做對照判定

**這兩件事必須並行做,不能先後。** 理由見本文件 §2。

完工標準:第 1+第 2 份 baseline 樣本重跑,#24 跟 #25 不再觸發,逐題一致率 > 60%。

---

## 1. Sprint A 範圍鎖定

### 1.1 必做

| 編號 | 任務 | 對應修的 Mode | 預估 |
|---|---|---|---|
| A-1 | 藍圖系統 MVP:資料表 + 1 個藍圖 + 標準答案 | #24 根本前提 | 2 天 |
| A-2 | 批改 pipeline 改造:從藍圖讀取標準答案,塞進 prompt | #24 | 1 天 |
| A-3 | prompt v2 草稿:強制對照判定 + 結構先輸出 | #24, #25 | 1.5 天 |
| A-4 | 整合測試:跑第 1+第 2 份 baseline regression | 驗收 | 0.5 天 |
| A-5 | baseline_tests 表擴 jsonb 欄位(對話 B §5.3 任務 5) | 配合 A-3 輸出格式 | 0.5 天 |

**總工時估算**:5.5 天(假設無大障礙)
**緩衝**:1.5 天(預期會有,如 prompt v2 第一版輸出格式跟系統不對齊)
**總時程**:1.5-2 週

### 1.2 不做(留 Sprint B)

| 項目 | 不做的理由 |
|---|---|
| 完整藍圖編輯介面(UI 版) | MVP 階段直接從 Supabase 手動建一個藍圖即可,不需要 UI |
| 多藍圖切換 / 藍圖庫管理 | 一個藍圖就夠驗證 #24 修好沒有 |
| 題型特化處理(數列題、應用題各自不同 prompt 分支) | 等 #24 #25 修好再說,不然空中樓閣 |
| Mode #26 候選 `hallucinated_observation` | 證據不足,先觀察 |
| `/baseline-list` 顯示欄位 UI 對齊 | SPRINT_0_FINAL_PIVOT §5.3 提到,可由 Cowork 順手處理,不擋 Sprint A 主線 |
| `BaselineUploadPage` 加 `manual_review` 選項等 UI 補修 | 同上,順手 |
| 點數機制對齊「對題數 / 總題數」公式 | 留 Sprint B,production 上線前處理 |

### 1.3 禁區(絕對不要動)

- 不要動 `homework_status` 表(正式系統,跟 baseline 完全隔離)
- 不要動 `/api/upload`(學生上傳路由,production 中)
- 不要改 `human_review_questions` 已存在的欄位結構(只能擴 jsonb)
- **不要試圖「順便修」其他 mode**(#1, #4, #21, #22, #23) — 它們留給 Sprint B 或更後
- **不要建議「再多跑幾份 baseline」** — Sprint 0 已收尾,證據已足
- **不要做「留位不啟用」的 schema 設計** — 這是 §19.5 失誤 2 的同型錯誤(failure_mode_tags 當初就這樣搞,後來歸屬層級錯)。任何新欄位要嘛在 Sprint A 把歸屬/語意/誰標 三題答清楚,要嘛留到 Sprint B 連同設計一起做。詳見 §7.1

---

## 2. 為什麼藍圖 + prompt v2 必須並行

### 2.1 兩個結構性 mode 是強耦合

| Mode | 修的物理前提 |
|---|---|
| #24 `judgment_without_reference` | 系統需要存標準答案 → **藍圖系統提供** |
| #24 `judgment_without_reference` | AI 需要知道怎麼用標準答案做對照 → **prompt v2 提供** |
| #25 `extraction_count_drift` | 系統需要有「結構模板」做拆題 validate → **藍圖系統提供** |
| #25 `extraction_count_drift` | AI 需要 Phase 1 強制輸出結構 → **prompt v2 提供** |

→ **兩個 mode 的修正都同時需要「藍圖供給資料」+「prompt 處理資料」**。少任何一邊都修不掉。

### 2.2 先 prompt v2 後藍圖會發生什麼

prompt v2 寫好後,需要「標準答案」這個輸入欄位。但系統沒地方存 → prompt 拿到 NULL → 對照判定沒對象 → 等於沒寫 → **必須等藍圖建好才能驗證 prompt v2 是否真的修好 #24**。

→ 「等 0.5 天」變「等 2-3 天」,Sprint A 拉長。

### 2.3 先藍圖後 prompt v2 會發生什麼

藍圖建好但 prompt 沒改 → 系統把標準答案塞進舊 prompt → v1 沒讀取邏輯 → 跑出來跟現在一模一樣(對話 B 已驗證的災難)→ **2-3 天的藍圖工作沒看到任何改善**。

→ 確認工作有效的時間點被推到 prompt v2 寫完,士氣與信心受打擊。

### 2.4 並行做的具體分工

```
Day 1   Stream A (藍圖系統):建表 + 建第 1 個藍圖樣本 + 標準答案手寫進去
Day 1   Stream B (prompt v2):草稿 Phase 1 (結構輸出) + Phase 3 (對照判定) 兩段
Day 2   Stream A:批改 pipeline 改造,從藍圖讀標準答案
Day 2   Stream B:prompt v2 草稿完成
Day 3   合流:整合測試,跑第 1 份 baseline 看結果
Day 4   依結果迭代 prompt v2 / 微調藍圖格式
Day 5   跑第 2 份 baseline regression,看 #24 #25 是否真的不再觸發
Day 6-7 緩衝 / 寫 Sprint A 收尾文件
```

→ 兩個 stream 在 Day 3 才需要對齊,前 2 天可平行不衝突。

---

## 3. PROJECT_HISTORY.md 應該加的鎖定決策(對話 B 後)

提請使用者確認後,將以下幾條加入 PROJECT_HISTORY §8(鎖定決策清單)。**這些是 Sprint 0 後不可逆的方向**:

| 編號 | 鎖定決策內容 |
|---|---|
| 13 | Baseline 評估的主指標是「逐題一致率 + 答案抽取完整率」雙指標並列。`human_truth_score` 為 nullable,禁止 fallback 100。詳見 SPRINT_0_FINAL_PIVOT.md §3。 |
| 14 | Failure mode tag 歸屬於藍圖,不歸屬於每份作業。學生 / 上傳者不勾 tag,藍圖階段標。詳見 SPRINT_0_FINAL_PIVOT.md §11。 |
| 15 | Baseline 評估必須包含對抗式選樣(adversarial sampling),不可全部使用全對自然樣本。詳見 SPRINT_0_FINAL_PIVOT.md §10。 |
| 16 | 點數公式為「對題數 / 總題數 × base_points」,不使用「score / 100 × base_points」。詳見 SPRINT_0_FINAL_PIVOT.md §3.4。 |
| 17 | v1 prompt 不上 production。Sprint A 必須完成 prompt v2 + 藍圖系統 MVP,且雙指標通過收尾條件後才能討論 production。詳見 SPRINT_0_FINAL_PIVOT.md §19。 |
| 18 | 藍圖系統與 prompt 改版是強耦合,任一 Sprint 不可單獨進行其中之一而忽略另一個。詳見本文件 §2。 |
| 19 | Failure mode 編號至 #25 已正式定義(#26 候選)。新 mode 必須以同等嚴格的證據觸發才能正式定義。詳見 SPRINT_0_FINAL_PIVOT.md §10-§17。 |

---

## 4. Sprint A 收尾條件

### 4.1 必達(才能進 Sprint B)

- [ ] 藍圖 MVP 至少建出 1 份完整藍圖(含結構模板 + 標準答案)
- [ ] prompt v2 草稿完成,能跑批改 pipeline
- [ ] 第 1 份 baseline 重跑,**#24 不再觸發**(AI 輸出明確顯示對照流程)
- [ ] 第 2 份 baseline 重跑,**錯答 6 題中 AI 正確判錯 ≥ 4 題**(從 1/6 提升到 ≥ 4/6)
- [ ] 第 1+第 2 份重跑,**#25 不再觸發**(拆題數穩定一致)
- [ ] 逐題一致率 > 60%(從 22.2% 提升到 60%+)
- [ ] 撰寫 SPRINT_A_CLOSURE.md(收尾文件)

### 4.2 加分(有的話更好,沒有不擋進 Sprint B)

- [ ] 抽取完整率 > 70%
- [ ] #22 `intra_question_structure_loss` 觸發頻率降低(藍圖結構模板的副作用)
- [ ] #23 `silent_skip` 對 4-2 那種題不再觸發

### 4.3 失敗條件(必須退回重議)

- 第 2 份重跑後仍 ≤ 2/6 抓到錯答 → **prompt v2 對照判定沒實質生效**,要回頭檢查 prompt 結構
- 重跑後新觸發新的結構性 mode → 暫停 Sprint A,評估是否要納入

---

## 5. 給每個 agent 的入場守則

### 5.1 給 Claude(下個 web Claude / Project Knowledge Claude)

- 接手時**先讀 SPRINT_0_FINAL_PIVOT.md §19(Sprint 0 結論)**,再讀本文件
- 不要重新評估 Sprint 0 結論。它已經有 2 份對抗式選樣的實證,不需要再驗證
- 如果使用者拋出新觀察 / 新洞察,**先停下來判斷它是不是「使用者比 AI 早一步」的新案例**(對照 §11.6 與 §19.5 的 5 次模式)
- 文件更新走「**累積增量,不重寫**」原則,沿用 §X 編號往後加

### 5.2 給 Cowork

- 你的工作集中在 §1.2「不做(留 Sprint B)」之外的 UI 補修(對話 B §5.3)
- Sprint A 期間,Cowork 主要支援:
  - `/baseline-list` 加雙指標欄位顯示
  - `BaselineUploadPage` UI 補修(批改模式選項、紅筆 optional 等)
- **不要動批改 pipeline 跟 prompt** — 那是 Claude Code 主線

### 5.3 給 Claude Code

- 你的工作是 §1.1 必做清單裡的 A-1, A-2, A-3, A-4, A-5
- **A-3 prompt v2 草稿請先在 Project 內提一版 .md 給使用者看過再進 code**(避免直接寫進 grading-prompt.js 才發現方向錯)
- 整合測試(A-4)務必跑第 1 + 第 2 份兩份對比,不要只跑一份就宣稱成功
- 禁區嚴格遵守 §1.3
- **Path A(chat-based 藍圖建立)是 Sprint A MVP 過渡方案,詳見 §7.4**

---

## 6. 元教訓延續:本 Sprint Claude 該主動問自己的問題

對應 SPRINT_0_FINAL_PIVOT §19.5 第 5 次「使用者比 AI 早一步」的元教訓 — 為了**讓 Sprint A 不要再發生第 6 次**,本 Sprint 的 Claude / Cowork / Claude Code 在做任何決定前應主動問:

1. **「我現在規劃的這步,在 production 階段會擴展不出去嗎?」**(對應 §11 tag 歸屬層級洞察)
2. **「我做的這件事的好壞,什麼時候能驗證?如果要等很久才驗證,是不是該換順序?」**(對應 §2 並行 vs 先後)
3. **「我現在量的指標,會不會被某種隱形現象騙過?」**(對應 §10 incomplete_answer_extraction)
4. **「我預設的工作流程本身,有沒有可能是錯的?」**(對應 §19.5 藍圖先行洞察)

這 4 個問題不是裝飾,是 Sprint 0 累積的真實教訓濃縮。下個 agent 在重大轉折前先過一遍。

---

## 7. Day 1 方案修正紀錄(2026-05-22,Claude Code 啟動前)

> **背景**:Claude Code 於 2026-05-22 提出 Day 1 開工方案(A3 + B1 / 5 個 deliverables / 三個小問),使用者用 §6 的 4 個元教訓問題挑戰後,確認 4 點需修正、3 個小問已決。本節為「累積增量」紀錄,不重寫 §1-§6,Sprint A 進行中後續調整一律往下加 §7.X。

### 7.1 risk_tags 不做「留位不啟用」(對應 §6 Q1)

**Claude Code 原案**:risk_tags 進 schema(題目層級)、Sprint A 不啟用 prompt 分支、留給 Sprint B。

**問題識別**:這是 §19.5 失誤 2 的同型錯誤 — failure_mode_tags 當初也是「先進 schema、之後再說」,結果發現「歸屬層級」根本錯了(該歸藍圖不歸作業)。「留位不啟用」本身是警訊,意味著「還沒想清楚但想先佔位」。

**修正方向(二選一)**:
- (a) 在 SPRINT_A_INTERFACE_CONTRACT.md 把以下三題講清楚(不用實作,寫清楚就行):
  - risk_tags 的歸屬層級是「題目」、「題型」、還是「藍圖整份」?
  - 是「貢獻者標」、「AI 自動標」、還是「藍圖驗證時標」?
  - 跟鎖定決策 #14(failure_mode_tags 歸屬於藍圖)的語意關係?兩者有重疊,不界定清楚 Sprint B 又要重洗 schema。
- (b) Sprint A 先不要進 schema,等 Sprint B 啟用時一起設計。

**決定權**留給 Claude Code(看寫 INTERFACE_CONTRACT 時是否能把三題答清楚),但禁止「先佔位再說」這條路。

### 7.2 B1 對應表移到 Sprint A 收尾寫(對應 §6 Q2)

**Claude Code 原案**:Day 1 寫 `QUESTION_TYPE_TO_FAILURE_MODE_MAP.md`(題型 → 高風險 mode 對應表)。

**問題識別**:這份對應表 Sprint A 不用、Sprint B 才啟用 prompt 分支,寫完到「真正驗證對不對」之間隔 1-2 個月。Day 1 寫的話,等於拿 Sprint 0 的 23 個 mode 紙上對應,離 production 應用隔兩層。

**修正**:移到 Sprint A 收尾(D6-D7)寫。理由是 Sprint A 跑完後會知道哪些 mode 真的被 prompt v2 修好、哪些沒修好,那時候對應才有實證基礎。Day 1 deliverables 從 5 個降回 4 個,更聚焦。

### 7.3 加「藍圖過擬合 sanity check」進收尾驗證(對應 §6 Q3)

**問題識別**:§4.1 收尾條件只看雙指標,但有隱形風險 —
- 藍圖是手動為 pivot02(其中一份對抗式樣本)建的
- 標準答案直接從那份卷子的正確答案抄進去
- prompt v2 從藍圖讀標準答案
- 跑回 pivot02 → 當然抓得到錯答(標準答案就是為它客製的)

這跟 production 場景差異是:藍圖應該先建好、學生卷後到、藍圖未必完美 match。不檢查的話,Sprint A 跑完看到逐題一致率 80% 會誤判已能上 production。

**修正**:
- 在 SPRINT_A_INTERFACE_CONTRACT.md 加一段「**驗證有效性檢查**」
- 具體做法擇一:
  - (a) 用 pivot01(全對樣本)跑時,也能用同一份藍圖(因為是同一份評量)→ 證明藍圖不是「為錯答客製」的
  - (b) 明確標註「Sprint A 收尾標準是 sanity check,不是 production-readiness check」,並在 Sprint B 加 production-readiness 驗證

### 7.4 Path A 加兩條約束 + 標記為過渡方案(對應 §6 Q4)

**Claude Code 原案**:藍圖建立走 Path A(chat-based AI-assisted)。

**問題識別**:Path A 跟 Path B(寫 script)都不會是 production 的最終形態(BLUEPRINT_SYSTEM_DESIGN.md 已規劃 production 流程是「老師上傳空白卷 → AI 抽結構 → 老師複核 → 入庫」)。Sprint A 走 Path A 是因為沒 UI 也沒時間做 UI,這 OK,但要避免 Sprint B 接手的人誤以為 Path A 是設計方向。

**修正(兩條約束)**:
1. `blueprint_pivot02.json` 的 schema 必須對齊 SPRINT_A_INTERFACE_CONTRACT.md 的最終格式 — 不能因為手動就鬆散
2. 本節(§7.4)即為「Path A 是 MVP 過渡方案」的官方註記,Sprint B 必須重新設計藍圖建立流程,不可沿用 Path A 當 production 路徑

### 7.5 三個小問決議

| 小問 | 決議 | 理由 |
|---|---|---|
| 開工前讀 codebase ~15 min | (a) 先讀 | Sprint 0 期間多次出現「Claude Code 寫的跟設計規格落差」(§19.5 失誤 6 的源頭),根因就是不對齊既有 code。15 分鐘成本極低、規避誤解風險高。讀的重點:`grading-prompt.js` v1 結構 + `baseline_tests` 現有 schema + 批改 pipeline 進出口 |
| `blueprint_id` 怎麼接 `baseline_tests` | (a) nullable FK 欄位 | 塞 jsonb 無法 join,Sprint B 要做「這份藍圖被哪些 baseline 用過」會很痛。nullable 符合漸進式遷移(舊 baseline 沒、新的有)。§1.3 禁區「只能擴 jsonb」是針對既有結構,加獨立欄位也算擴,不衝突 |
| 藍圖建立路徑 | Path A(chat-based)+ §7.4 兩條約束 | — |

### 7.6 調整後的 Day 1 deliverables(4 個)

```
#1  docs/SPRINT_A_INTERFACE_CONTRACT.md
    含:藍圖↔prompt v2 JSON 介面 + risk_tags 三題答案(或明確不進 schema 的理由)
        + 驗證有效性檢查段落(§7.3)
#2  supabase/migrations/<ts>_create_blueprints.sql
    含:blueprints 表 + baseline_tests 加 nullable blueprint_id FK
       (risk_tags 是否進 schema 依 #1 結論決定)
#3  supabase/seed/blueprint_pivot02.json
    Path A 現場產出,schema 對齊 #1
#4  docs/PROMPT_V2_DRAFT.md
    只結構驅動防禦(Phase 1 + Phase 3),tag-conditional 標 Sprint B TODO
```

B1(`QUESTION_TYPE_TO_FAILURE_MODE_MAP.md`)移到 D6-D7 寫。

### 7.7 調整後的開工順序

```
D1.0    讀 codebase ~15 min(grading-prompt.js / baseline_tests / pipeline)
D1.0a   INTERFACE_CONTRACT.md(含 risk_tags 三題決議 + 驗證有效性段) ~45 min
D1.A1   空白卷掃描 → Pass 1 結構抽取(chat-based)
D1.A2   答案紙掃描 → Pass 2 答案抽取
D1.A3   Pass 3 合併 + MISMATCH;Pass 4 略過(risk_tags 看 #1 結論)
D1.A4   chat 複核 → 修 → blueprint_pivot02.json 落地
D1.B    並行寫 migration sql(含 blueprint_id FK)+ PROMPT_V2_DRAFT.md
D1.End  diff 給使用者看,確認後才考慮 commit
```

---

*End of SPRINT_A_KICKOFF.md*
