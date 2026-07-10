# 安親班作業批改與遊戲化獎勵系統 — 專案現況交接書 v5

> **這份文件的用途**:讓接手的 AI(包括 Claude Code、Cowork、新對話的 Claude)在 0 上下文情況下,1 分鐘內掌握整個專案現況、避免重做或走回頭路。
>
> **資料來源**:整理自 2026-05-04 ~ 2026-05-21 共 15+ 個歷史對話 + Sprint 0 階段 2a/2b 實作經驗 + 路線 C 策略轉向 + 對話 B Sprint 0 收尾。
>
> **最後更新**:2026-05-21 對話 B(**v5**:Sprint 0 正式收尾,baseline 評估典範轉移為「逐題對錯導向 + 雙指標 + 對抗式選樣」,新增 5 個 failure mode #21-#25,確認 v1 prompt 結構性失效)
>
> **變更摘要(v4 → v5)**:
> - 第 8 章新增鎖定決策第 13-19 條(對話 B 累積)
> - 第 9 章 Sprint 0 標記為已收尾,Sprint A 範圍重新定義為「路線 3.5:藍圖 MVP + prompt v2 並行,focus mode #24 #25」
> - 第 14 章新增 2026-05-21 對話 B 里程碑
> - 註記:`docs/` 資料夾在 repo 新建,Claude Code 改為從 docs/ 讀取 Sprint 文件(以前只存 Project Knowledge → Claude Code 看不到)
> - 註記:對話 B 累積 6 次「使用者比 AI 早一步」的元教訓,詳見 SPRINT_0_FINAL_PIVOT.md §19.5 與 SPRINT_A_KICKOFF.md §6

---

## 0. 一句話總覽

讓老師上傳標準答案、學生上傳作業照片,系統用 Claude AI 自動批改,結果回傳學生看到鼓勵性回饋與點數,老師看到結構化錯題報告,點數可在內建遊戲(寵物/RPG/城市建造)消費。

**長期目標**:完全去除人工批改,只留現場成人維持秩序。

**長期願景**(2026-05-18 確認):導入「藍圖系統」(`BLUEPRINT_SYSTEM_DESIGN.md`),讓老師從「每天上傳答案」改為「學期初一次性建立藍圖」,工作量降低 50-100 倍。

---

## 1. 技術棧(已鎖定,不要更換)

| 層級 | 技術 | 備註 |
|------|------|------|
| 前端 | **React 19 + Vite** | 路由用 React Router |
| 後端 | **Node.js + Express** (`server/index.js`) | 處理上傳、查詢、觸發批改 |
| 資料庫 | **Supabase** (PostgreSQL) | 含 RLS、`pg_cron` |
| 檔案儲存 | **Supabase Storage** | buckets: `homework-photos`、`answer-keys`、**`baseline-photos`** (Sprint 0 新增,皆 public) |
| AI 批改 | **Anthropic Claude Sonnet 4.6** | `temperature=0`, `max_tokens=8192`, Effort=High(但 Extended Thinking=Disabled 所以 Effort 實際無效) |
| 工作流編排 | **Make.com** (免費版 1000 ops/月) | 兩個場景 |
| 部署 | **Railway** | `homework-grader-production.up.railway.app` |
| 版控 | GitHub: **bbhsunbox-stack/homework-grader** | 最新 tag: `v1-sprint2-done` |
| 圖片壓縮 | `sharp` npm 套件 | 確保 < 4MB 才送 Claude |
| **Anthropic SDK** | **`@anthropic-ai/sdk`** | Sprint 0 新增,讓 server 端能直接呼叫 API |
| TTS | (前端已實作,正常運作) | 不要動 |

---

## 1.5 費用結構(請分清楚兩類)

### A. 開發者個人訂閱費
- **目前是 Claude Max**(使用者 2026-05-16 確認)

### B. 系統運作每筆作業的成本
- **Anthropic API**:預付制,**約 NT$0.19/張作業照片**(單次批改)
- **Baseline 測試(v4 起)**:**約 USD 0.022/份**(只跑 AI 批改,不再跑紅筆解析)
- ~~Baseline 測試(舊)~~:USD 0.045/份(兩次 API 呼叫)— v4 廢止
- 規模警示:每天 10000 份 → 約 NT$57,000/月(僅 API)

### 模型策略
- **批改與解說**:Claude Sonnet 4.6(精準度高)
- **照片模糊度判斷**:希望最終改用更便宜模型(Gemini Flash / Haiku),目前全部由 Claude 處理

---

## 2. Supabase 資料庫 Schema(目前狀態,2026-05-20 最新)

### 2.1 `students`(學生)
含遊戲相關欄位:點數、轉生、英雄陣容。

### 2.2 `answer_keys`(老師上傳的標準答案)
```sql
id              uuid PRIMARY KEY DEFAULT gen_random_uuid()
date            date NOT NULL
subject         text NOT NULL
source          text NOT NULL
format          text                            -- with_questions / answers_only
is_active       boolean NOT NULL DEFAULT true
parsed_json     jsonb                           -- Claude 解析後的題目+正確答案
raw_image_url   text NOT NULL
parse_status    text NOT NULL DEFAULT 'pending' -- pending/parsing/parsed/reviewed/failed
created_at      timestamptz NOT NULL DEFAULT now()
updated_at      timestamptz NOT NULL DEFAULT now()
```

**⚠️ 重要更正**:之前文件記載有 `teacher_edited_data` 欄位是**錯的**。實際上 migration 002 重建表時已移除此欄位。**老師複核後直接寫回 `parsed_json`,用 `parse_status='reviewed'` 區分**。

### 2.3 `homework_status`(學生作業批改紀錄)
主要欄位:`id, student_id, status, result, score, subject, game_points, photo_url, answer_key_id, attempt_number, error_count, session_id`

`status`: WAITING / DONE / BLUR / WAITING_FOR_ANSWER_KEY

### 2.4 `homework_sessions`(同日多次訂正追蹤)

### 2.5 **Sprint 0 baseline 系統**(完全獨立於正式系統)

#### `baseline_tests`(累積 migration 004/005/006 + v4 新增 007)

```sql
id                      uuid PRIMARY KEY
sample_label            text                    -- 你給的編號
grade                   int4
subject                 text NOT NULL
failure_mode_tags       text[]                  -- 'remainder' / 'unit' / 'parenthesis' / 'example' / 'unit_in_answer' / 'normal'
raw_image_url           text NOT NULL           -- 原版作業
marked_image_url        text                    -- 紅筆改過(v4:改為 nullable,新樣本不需要)
answer_key_image_url    text                    -- 廢欄位,不再使用(留著當死欄位)
grading_mode            text NOT NULL           -- with_questions / answers_only / no_answer_key
ai_score                int4
ai_result               jsonb
ai_run_at               timestamptz
ai_prompt_version       text DEFAULT 'v1'

-- ⚠️ v4 起 deprecated:紅筆解析路徑(留欄位但不再寫入)
truth_score             int4                    -- @deprecated v4
truth_questions         jsonb                   -- @deprecated v4
truth_run_at            timestamptz             -- @deprecated v4
diff_summary            jsonb                   -- @deprecated v4 (改用 human_review 算 diff)

is_perfect_match        boolean                 -- v4 起改由 human_review 決定
status                  text DEFAULT 'uploaded' -- uploaded / running / completed / failed / awaiting_review
notes                   text
created_at              timestamptz
updated_at              timestamptz

-- migration 005:
linked_answer_key_id    uuid REFERENCES answer_keys(id)
answer_key_snapshot     jsonb                   -- 凍結的 { id, subject, format, parsed_json }

-- migration 006:
total_cost_usd          numeric(10,6)
total_input_tokens      int4
total_output_tokens     int4
error_message           text

-- ⭐ migration 007 (Commit B 縮減版新增):
truth_source            text DEFAULT 'redpen'   -- 'redpen' (舊 2 份) / 'human_review' (新樣本)
human_reviewed_at       timestamptz
human_review_questions  jsonb                   -- [{q_no, ai_judgment, human_verdict, note}, ...]
                                                 -- human_verdict: 'ai_correct' / 'ai_wrong' / 'uncertain'
missed_question_count   int4 DEFAULT 0          -- AI 漏判的題數(prompt 沒抓到的題)
human_truth_score       int4                    -- 由人類複核算出的真實分數
```

#### `baseline_test_runs`(預留給未來 rerun)
目前 Sprint 0 不寫入,等 prompt v2 才用。

### 2.6 Supabase Storage Buckets
- `homework-photos`(public,既有)
- `answer-keys`(public,既有)
- **`baseline-photos`**(public,Sprint 0 新增) ← **手動建立**,不能用 SQL 建

### 2.7 自動排程
`cleanup_old_photos()` 函數每週五清除 7 天前的 `photo_url`(只清 url,保留 `result`)。

---

## 3. Make.com 兩個場景

### 場景 1:標準答案解析
Webhook → Anthropic Claude → Parse JSON → 寫回 `answer_keys.parsed_json`

### 場景 2:作業批改主流程
Webhook → Anthropic Claude(Sonnet 4.6, max_tokens=8192, temperature=0) → Parse JSON → Router(Clear/Blur) → Supabase Upsert

**⚠️ Make.com 設定的真相(Sprint 0 發現)**:
- Effort Level: High,但因 Extended Thinking: Disabled,**這個欄位實際沒有作用**
- 也就是說現役批改是「Sonnet 4.6 + temperature=0 + max_tokens=8192,沒有 thinking」
- 啟用 thinking 可能改善 failure mode 表現,但這是未來的事

### 重大歷史 Bug(必記)
**Parse JSON 模組指向錯誤**:JSON string 欄位應指向 `4. Content[].text`(不是整個 `4. Content[]`)。已修復。**未來若出現 `parsed_json.questions=[]` 空殼,先檢查 Parse JSON 設定**。

---

## 4. 前端頁面(目前狀態)

### 4.1 學生端(正式系統)
| 路徑 | 檔案 | 功能 |
|------|------|------|
| `/` 學生入口 | `UploadPage.jsx` | 學生選 source 拍照上傳 |
| 等待中 | `WaitingPage.jsx` | polling 每 3 秒查 status |
| 結果 | `ResultPage.jsx` | 結構化批改詳情 |

### 4.2 老師端(正式系統)
| 路徑 | 檔案 | 功能 |
|------|------|------|
| `/teacher/login` | 老師登入 | env `TEACHER_PASSWORD=AI_teacher_2026`(**小寫 teacher**) |
| `/teacher` | `TeacherPage.jsx` | 轉生審核/批改面板/週五活動/統計 |
| `/teacher/students` | 學生 CRUD | |
| `/teacher/answer-keys` | `TeacherAnswerKeysPage.jsx` | 標準答案上傳列表 |
| `/teacher/answer-keys/:id/review` | `TeacherAnswerKeyReviewPage.jsx` | 六題型逐題複核 |

### 4.3 **Sprint 0 baseline 系統**(隔離,只給開發者用)
| 路徑 | 檔案 | 狀態 |
|------|------|------|
| `/teacher/baseline/upload` | `BaselineUploadPage.jsx` | ✅ 完成(階段 2a),**Commit B 要瘦身:拿掉紅筆照片必填** |
| `/teacher/baseline/list` | `BaselineListPage.jsx` | **❌ 待做(Commit B)** |
| `/teacher/baseline/:id` | `BaselineDetailPage.jsx` | **❌ 待做(Commit B),含人類逐題複核 UI** |
| `/teacher/baseline/report` | `BaselineReportPage.jsx` | **❌ 待做(Commit B),優先採用 `human_truth_score`** |

**設計原則**:baseline 入口不掛在 TeacherPage,只能直接記網址進入。

### 前端 polling 重大細節
查詢必須加 `nullsFirst: false`,否則 `limit(1)` 會抓到 `updated_at=NULL` 的舊紀錄。已修復。

---

## 5. 後端 API(`server/index.js`)

### 正式系統(不要動)
- `POST /api/login`
- `GET/POST/PATCH/DELETE /api/students`
- `POST /api/upload`
- `/api/answer-keys/*`

### Sprint 0 baseline 系統
| Endpoint | 狀態 | 備註 |
|---|---|---|
| `POST /api/baseline/upload` | ✅ 完成,**Commit B 微調**:`marked_image_url` 改 optional |
| `POST /api/baseline/:id/run` | ✅ 完成,**Commit B 改造**:移除 ground truth 解析那一段,只跑 AI 批改 |
| `GET /api/baseline` | ✅ 完成,Commit B 補 `total_cost_usd` 等欄位 |
| `GET /api/baseline/:id` | ✅ 完成,Commit B 回傳加入 `human_review_questions` 等 |
| `GET /api/baseline/report` | ✅ 完成,Commit B 改造:報表優先用 `human_truth_score`,沒有才退回 `truth_score` |
| `GET /api/baseline/available-answer-keys` | ✅ 完成 |
| ⭐ **`POST /api/baseline/:id/review`** | **❌ Commit B 新增** | 存入人類複核結果 |

### Server 端 Anthropic 整合
- `server/lib/grading-prompt.js` — 1:1 複製自 Make.com 場景 2 的 prompt(`GRADING_PROMPT_VERSION = 'v1'`)
- ~~`server/lib/baseline-ground-truth-prompt.js`~~ — **@deprecated v4(2026-05-20)**。檔案保留但不再被 import,理由:讀紅筆批改照片不準,改用人類複核
- `server/lib/baseline-diff.js` — 純邏輯比對函數 `computeDiff()`,含 self-test。**Commit B 微改**:增加 `computeDiffFromHumanReview()` 新函數,接收人類勾選結果
- **重要**:這些 prompt 檔案跟 Make.com 場景 2 是**手動同步關係**,改一邊另一邊也要改

---

## 6. 遊戲與點數系統規則(已鎖定,本 sprint 不動)

### 6.1 點數規則(100 分制)
| 分數區間 | 獎勵點數 |
|---------|---------|
| 90-100 | 3 點 |
| 70-89 | 2 點 |
| 50-69 | 1 點 |
| 50 以下 | 0 點 |
| 第一次就 100 分 | 額外 +1 點 |

### 6.2 三款遊戲(共通點數)
- **寵物養成** — 6 種寵物 + `myth_pet`
- **城市建造** — 普通 + `myth_city`
- **戰鬥 RPG** — 6 種職業(warrior/archer/mage_b/assassin/paladin/healer)+ `myth_hero`

進化點數階段:**0 / 50 / 120 / 200**

### 6.3 轉生
- **頂標 200 點**
- 保留比例:第1次10% → 第2次20% → 每次再+10%,無上限
- 勳章:旅行者⭐ / 探險家⭐⭐ / 傳說者⭐⭐⭐ / 不朽者⭐⭐⭐⭐ / 神話⭐⭐⭐⭐⭐(上限 5 星)

### 6.4 紙娃娃系統(規畫中,待做)
裝備槽、3D Avatar 可旋轉、半年商店循環 — 等 Sprint 4 或更後。

### 6.5 已存在不要動的設計組件
- `src/lib/games.config.js`
- `src/lib/assets.config.js`
- `src/contexts/StudentContext.jsx`

---

## 7. 批改 Prompt 與 Baseline 驗證機制

### 7.1 已知準確度問題(5 個 failure modes)

5 個 failure modes(2026-05-15 診斷):
| # | 問題 | 範例 |
|---|------|------|
| 1 | ( ) 內數字歸屬錯題 | 學生填入括號的數字被誤判為上一題答案 |
| 2 | 餘數進位題不讀題只看算式 | 500人坐6人車要幾輛 → 應答 84,但算式 500÷6=83…2 就判 83 對 |
| 3 | 多元素答案漏單位 | 「幾顆?剩幾顆?」只比數字,忽略「顆/段/組/輛」 |
| 4 | 範例算式被當學生作答 | 題目自帶「例:48÷8=6」被當成學生作答 |
| 5 | 標準答案有單位但批改只比數字 | `correct_answer="23段"` 但批改只比「23」就判對 |

### 7.2 三種批改模式
- `with_questions`:標準答案含題目+答案,Claude 可完整對照
- `answers_only`:標準答案只有答案,Claude 從學生作業推題目 — **使用者觀察(2026-05-20):實務上罕見,因為學生答案是寫在評量上,照片必然含題目**
- `no_answer_key`:沒有標準答案,Claude 自己讀題判斷(最易出錯,但**最關鍵**因為這是非藍圖評量的真實情境)

### 7.3 ⭐ Baseline ground truth 機制(2026-05-20 重大轉向)

**舊機制(廢止)**:拍兩張照片(原版 + 紅筆批改),`baseline-ground-truth-prompt.js` 解析紅筆得出 ground truth。

**為什麼廢止**(2026-05-20 發現):
- 第 2 份樣本上傳後使用者觀察到:AI 批改本身跟實際正確答案**一致**,但**紅筆解析**讀錯了老師的批改
- 結論:錯的不是 AI,是「裁判」(紅筆解析機制)
- 同時:正式系統未來不需要老師拿紅筆批閱,這個機制只是 Sprint 0 baseline 的臨時工具,投資不划算

**新機制(方案 B)**:
- 上傳只需 1 張原版作業照片(不用紅筆)
- 後端跑完 AI 批改後,進入 `awaiting_review` 狀態
- 開發者進入 `BaselineDetailPage`,逐題勾選「AI 判對了 / 判錯了 / 我看不出來」
- 系統用勾選結果算 `human_truth_score`
- 若 AI 漏判某題,在「漏題數」欄位打數字(此題視為失分,但統計上獨立記錄)

**好處**:
- 成本減半(USD 0.045 → USD 0.022/份)
- 拍照工作量減半(2 張 → 1 張)
- 真正測「AI 批改是否準」,不再被「AI 解析紅筆是否準」干擾
- 跟未來「藍圖系統」的「審核員人工複核」UI 概念一致,程式碼可重用

### 7.4 Prompt v2 草稿(已存在,未測試)
強化方向:強制 `question_summary`、`required_components`/`student_provided`、區分題幹/範例/學生作答、餘數進位特別流程。

**Sprint 0 baseline 完成後**才會決定是否套用。詳見 `PROMPT_V2_DESIGN_NOTES.md`。

### 7.5 長期方向:藍圖系統(2026-05-18 決策)

不論 baseline 結果如何,使用者已決定要做藍圖系統,理由是成本與工作量改善太顯著。Sprint 0 baseline 只影響藍圖系統的**優先級**與**驗證證據強度**。詳見 `BLUEPRINT_SYSTEM_DESIGN.md` 與 `ANSWER_FLOW_REDESIGN.md`。

---

## 8. 已鎖定的設計決策(請勿改動)

1. 學生上傳作業時**不選 subject**(Claude 自己判)
2. 學生上傳時**只選 source**(學校/安親班)
3. 配分由 server 端自動算(總分 100,最後一題吃餘數)
4. 老師複核可手動調配分,加總 ≠ 100 不擋
5. ~~同 `(date, subject, source)` 只能 1 份 `is_active=true` 標準答案~~ ← **待 Sprint A(藍圖設計 Sprint)解除**,目前先保留
6. 0 候選 → `WAITING_FOR_ANSWER_KEY`,老師補答案後 retrigger
7. 結果 schema:**頂層扁平**(score/subject/...) + **巢狀 result**(mode/questions/summary)
8. `result` 在 DB 是 jsonb 但 Make.com 寫入時會 stringify,前端要 try-parse
9. 照片 7 天後自動清除 url(批改文字永久保留)
10. ResultPage 顯示「+3 點」是寫死鼓勵分數,DB `game_points` 是真實值
11. ⭐ **(2026-05-20 新)Sprint 0 baseline ground truth 採「人類逐題複核」(方案 B)**,不再用紅筆解析。歷史 2 份紅筆樣本仍可用,只需要重新點開做人類複核覆蓋
12. ⭐ **(2026-05-20 新)新 baseline 樣本只拍 1 張原版作業照片**,`marked_image_url` 改為 nullable。`baseline-ground-truth-prompt.js` 正式 deprecated
13. ⭐ **(2026-05-21 對話 B)Baseline 評估的主指標是「逐題一致率 + 答案抽取完整率」雙指標並列**。`human_truth_score` 為 nullable,系統 MUST NOT fallback 到預設 100。詳見 `docs/SPRINT_0_FINAL_PIVOT.md` §3
14. ⭐ **(2026-05-21 對話 B)Failure mode tags 歸屬於藍圖,不歸屬於每份作業**。學生 / 上傳者不勾 tag,藍圖階段標(由 AI 自動辨識 + 貢獻者複核)。詳見 `docs/SPRINT_0_FINAL_PIVOT.md` §11
15. ⭐ **(2026-05-21 對話 B)Baseline 評估必須包含對抗式選樣(adversarial sampling)**,不可全部使用全對自然樣本。詳見 `docs/SPRINT_0_FINAL_PIVOT.md` §10
16. ⭐ **(2026-05-21 對話 B)點數公式為「對題數 / 總題數 × base_points」**,不使用「score / 100 × base_points」。GAMIFICATION_VISUAL_ROADMAP 待對齊此公式。詳見 `docs/SPRINT_0_FINAL_PIVOT.md` §3.4
17. ⭐ **(2026-05-21 對話 B)v1 prompt 不上 production**。Sprint A 必須完成 prompt v2 + 藍圖系統 MVP,且雙指標通過收尾條件後才能討論 production。詳見 `docs/SPRINT_0_FINAL_PIVOT.md` §19
18. ⭐ **(2026-05-21 對話 B)藍圖系統與 prompt 改版是強耦合,Sprint A 必須並行做**,任一 Sprint 不可單獨進行其中之一。詳見 `docs/SPRINT_A_KICKOFF.md` §2
19. ⭐ **(2026-05-21 對話 B)Failure mode 編號至 #25 已正式定義(#26 候選)**。新增 mode 必須以同等嚴格的證據(2 份以上對抗式樣本重複觸發)才能正式定義。Mode 清單見 `docs/SPRINT_0_FINAL_PIVOT.md` §10-§17
20. ⭐ **(2026-05-27 Sprint A Day 5)逐題一致率 = 二元判定一致率**。Sprint A 收尾條件「逐題一致率 > 60%」的計算方式採二元判定:對單一 pos,AI 說「對」vs ground truth 說「對」就算一致(1),不一致就 0;不看 pos.points 數值、不看 AI 給多少分。理由:鎖定 #16 點數公式只看「對題數 / 總題數」,#20 跟它對齊;且 BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4.9 已知 positional bias 缺陷讓 pos 層配分顯示精度受影響,把一致率定義鎖在二元判定可確保 Happy Path 不被配分歸屬精度污染。對應使用者元教訓「批改不正確的話算分數沒意義」(失誤 #8,見 SPRINT_A_DAY5_KICKOFF §9 模式)
21. ⭐ **(2026-06-11)AI 批改核心採 model-agnostic 轉接層**:後端把模型呼叫包成可抽換的 adapter,固定 JSON 輸出契約。換模型=改設定,不改系統。現階段不做在地化;中期路線為 hybrid(在地處理前處理/切題/規則性比對,雲端處理錯字偵測與低信心判斷,以信心分數路由)。任何新模型上線,必須通過既有 smoke test 套件全綠才准切換。對應 CONTRACTS.md C-02 §8 引用

---

## 9. Sprint 進度

### Sprint 1 ✅(已完成)
老師密碼登入、學生 CRUD、答案紙 schema、Storage bucket

### Sprint 2 ✅(已完成)
學生上傳作業、Claude 批改、Result 頁、Make.com 場景

### Sprint 0 ✅(2026-05-21 對話 B 正式收尾)
- Commit B 縮減版上線(2026-05-21 上午)
- 對話 B 完成 2 份對抗式選樣 baseline 樣本(全對 + 錯答)
- 確認 v1 prompt **結構性失效**(逐題一致率 22.2%、錯答漏抓 5/6)
- 新增 5 個 failure mode(#21-#25)
- 撰寫 `docs/SPRINT_0_FINAL_PIVOT.md` 與 `docs/SPRINT_A_KICKOFF.md`
- **結論**:v1 prompt 不上 production,直接進 Sprint A

### Sprint A ✅(已完成,2026-05-28)

**完成狀態**(2026-05-28 update):
藍圖系統 + v2 prompt + 二元一致率驗證 **98.96%(95/96)**、錯答抓取 **96.4%(27/28)**、Mode #24 / #25 不再觸發。
**真實耗時**:6 天(2026-05-22 ~ 2026-05-28)
**新增鎖定**:#20 逐題一致率 = 二元判定一致率(§8, line 338)
**詳見**:`docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md` 跟 `docs/SPRINT_A_CLOSURE.md`

**原始 KICKOFF 規劃**(2026-05-22 寫,保留歷史):
- 範圍:藍圖 MVP + prompt v2 並行,focus 修 mode #24 #25
- 時程預估:1.5-2 週
- 收尾條件:第 1+第 2 份重跑後逐題一致率 > 60%、錯答 6 題抓到 ≥ 4 題、#24 #25 不再觸發
- 詳見:`docs/SPRINT_A_KICKOFF.md`

**預估 vs 真實對比**:預估 1.5-2 週,真實 6 天(對齊元教訓「Web Claude 容易高估,Claude Code 查真實狀態才準」— 詳見 SPRINT_A_CLOSURE §6.1 失誤 #9)

---

## 10. 待辦事項(優先順序)

### 🔥 優先 1:完成 Sprint 0(路線 C)
- [ ] **Commit B 縮減版**:migration 007 + 4 個前端頁面 + review API
- [ ] **補拍 5-10 份原版作業照片**(不用紅筆)
  - 建議分配:`with_questions` 3-4 份、`no_answer_key` 3-4 份
  - 涵蓋至少 3 個 failure modes
- [ ] **逐題複核**(含既有 2 份重新覆蓋紅筆結果)
- [ ] **解讀 baseline 數據**,寫進 PROJECT_HISTORY.md 與 Sprint A 開工指引

### 🆕 優先 2:依 baseline 結果分支
- 整體準確度 ≥ 85% → **進 Sprint A(藍圖系統設計)**,baseline 結果作為「v1 prompt 起點數據」備查
- 整體準確度 70-85% → 仍進 Sprint A,但 Sprint C(藍圖實作)的 prompt 設計時要兼顧現有 failure modes
- 整體準確度 < 70% → 先攻 prompt v2,再做藍圖

### 🆕 優先 3:Sprint A(藍圖系統設計)
詳見 `BLUEPRINT_SYSTEM_DESIGN.md` 與 `ANSWER_FLOW_REDESIGN.md`。Sprint A 是設計 sprint,不寫 code,產出:
- 答案管理新模型正式定義
- 資料遷移計畫(`answer_keys` 退化為例外路徑)
- API 與 UI 改造清單
- 回退方案

### 🎮 優先 4:遊戲系統升級(等藍圖系統穩定)
- 3D Avatar 可旋轉
- 紙娃娃系統
- 半年商店循環(學制 6 年)

### 💸 優先 5:成本優化
- Claude Haiku 4.5 評估
- Prompt caching
- 模糊度判斷改用便宜模型

### 🧹 優先 6:其他技術債
- `migrations/003_homework_status_drift_capture.sql` 凍結 7 個未進版控欄位
- 複核 UI 防呆:`parse_status=pending` 不應該允許進入複核儲存
- hardcoded `STUDENTS` 陣列改成從 DB 動態讀

### 🆕 優先 7:Sprint B Day 3 後續(2026-06-02 拉出 / 2026-06-03 Day 4 v0.6/v0.6.1 / 2026-06-04 Day 5/6 v0.7 更新,詳 `SPRINT_B_DAY3_RESULTS.md` + `SPRINT_B_B1_PROMPT_DRAFT.md` §8.12-§8.17)
- [x] **C1b validator** — ✅ Day 4 v0.6 已落地(`server/lib/pass1-validate.js` + canonicalize + system flag `totals_canonicalized`);Phase G s3 Pass 1 + v0.7 Phase 7 3 paper 都觸發成功,救 audit 軌跡
- [x] **C7b validator**(Pass 2 covered vs 實際 non-null)— ✅ Day 4 v0.6 已落地;同 C1b 機制
- [x] **C1c validator + 「每格 X 分 / 共 XX 分」推算 pos 數** — ✅ Day 5/6 v0.7 已落地;Pass 1 prompt 加 scoring extraction(extraction-only)+ `validateC1c` / `applyC1cFlags` + 5 個新 system reason;Phase 7 3 paper 驗證:scoring 12/12 抽對 + 第 38 回 Q2 月曆圈漏抓被自動 surface(超出 spec 預期 audit 價值)+ **s3 v0.7 raw 結構意外對齊 round 2 真實(Q1-5 phantom 消失)**
- [x] **driver C1 fail handling**(v0.7.1)— ✅ 2026-06-04 Day 6 落地;caller-side fallback(server route + driver `runPass1` 對稱,`if (!result.success)` 內 4 條 precondition 全中才觸發:`!success` / `validation.kind='self_check_inconsistent'` / `parsed.structure.big_questions.length>0` / `hasFullC1cEndorsement(parsed)===true`);新 helper `hasFullC1cEndorsement` 比 `validateC1c().ok` 嚴(要求每個 big_q 都被 scoring 主動覆蓋驗證 + 加總=100);加 `driver_fallback_self_check` system flag(9→10 種)+ `fallback_success` result_status enum(4→5 種);Pass 2 不對稱(YAGNI);smoke 126/126 + Phase G dry sim 6/6 + API regression(TWD 6.32,累計 ~TWD 44.5 / 22.2% gate)attempt 2 retry_success 走 success path 沒觸發 fallback(API 非決定性,fallback path 邏輯已被 dry sim + smoke 充分覆蓋,user 拍 Accept;留下次自然 fail case 再驗 end-to-end)
- [ ] **「圖上標記題」批改能力** — 第 38 回 ②(1) 月曆圈 4 個星期四為新題型,本質要圖座標識別 → **獨立新對話**設計 prompt + UI;留 Sprint C 評估擴展(對齊 v0.5 §8.4 out-of-scope);**v0.7 副作用 surface 此問題**(Q2 -4 pos)
- [ ] **經驗值樣本不足** — 目前 3 份卷(第 38 回 + s2 + s3);需再跑數份(尤其含「圖標記」髒卷 / 不同單元 / 不同年級;**特別需要 `per_unit_type=null` case** 驗證 C1c Case 3);才能可靠估算 Sprint C 規模化人力 + 成本
- [ ] **B2 掃描工作流** — Sprint B 後續(對齊 KICKOFF §1.1),B1 全部通過收尾後啟動
- [ ] **HTTP 5xx api_error 區分重試**(transient 應 retry,非 BLUR/NOT_*)— Day 3 s2 Pass 2 觸發 4× 529;改 `driver runWithRetry`(獨立低優先;可跟 v0.7.1 一起做)
- [x] ~~Pass 1 prompt 強化「括號識別 + 拆題保守」~~ — ❌ Day 4 v0.6 落地後 Phase G revert(矯枉過正);v0.7 用「每格分數」客觀路代替,**意外副作用是拆題行為反而對齊真實**(scoring extraction 讓 AI 更重視 ground truth)

### 🆕 優先 8:Sprint B1-Grade — Pass 4 Grading(2026-06-04 Day 6 拉出,詳 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 §8 + §9 Phase plan)

平行新批改路徑(不碰 §11 禁區 `grading-prompt.js` v1 / Make.com 場景 2)。消費已人工核可的 blueprint(Pass 1 + Pass 2)+ 學生卷批改。核心設計:**感知/判斷分離**(AI 只轉錄 + 拿不到 expected 防偏誤;code 做比對 + 給分 deterministic);**非對稱保守**(讀不清/比對模糊 → needs_human, 絕不猜 incorrect)。
- [x] **spec v0.1 → v0.2** — ✅ 2026-06-04 Day 6 落地;v0.1 由 user 拍 4 條(B1-Grade sub-sprint / 同 blueprint 兩頁 / 先 spec 後實作 / 3 張學生卷);v0.2 由 web Claude review 拍 5 條(A throw / B 2 set / C driver-only+共用 module / D 混合才 needs_human / E 獨立 grading-flags schema)+ 4 lock-point 修(#3 加 v0.1 caveat / #4 改獨立 schema / #5 帶原 reason / #6 revert 均分)。spec doc 684 行,commit `aed61d9` (v0.1) + `f1d9434` (v0.2)
- [x] **Phase B-I code 落地**(driver-only baseline + 共用 module)— ✅ 2026-06-04 Day 6;5 新檔 +1360 行 commit `e27d64c`:
  - `server/lib/pass4-grading-prompt.js`:`PASS4_PROMPT_VERSION='pass4-v0.1'` + AI 拿不到 expected 防偏誤
  - `server/lib/pass4-grading-validate.js`:G1/G2/G3/G6a + 2 set(TRANSCRIPTION 5 / COMPARATOR 7 含 `sub_q_mixed_verdict`)
  - `server/lib/pass4-grader.js`(共用 module 核心):`gradeWithBlueprint()` 純函式 + `normalizeRaw` 3 條 baseline + 3 comparator + Step 1 per-pos + Step 2 per-sub_q aggregate(`per_unit_type='小題'` 混合→needs_human, lock-point #6)+ G4/G5/G6b code-side throw + precondition `hasFullC1cEndorsement`
  - `server/lib/grading-flag-store.js`(獨立 schema 不擴 flag-store.js 11 keys):15 keys 含 `grading_flag_id` / `student_id` / `upstream_pass2_reason`
  - `server/lib/run-logger.js` JSDoc enum 加 `'pass_4_grading_transcription'`
  - driver `runGrade()` thin wrapper(gitignored)+ smoke +57 cases(`testV4Normalize` / `testV4Validator` / `testV4Grader` / `testV4Constants`)— smoke **183/183 全綠**(126→183)
- [x] **Phase J regression** — ✅ 2026-06-04 落地 n=3 s2 學生卷;**1 次 pre-flight mismatch**(user 第 1 次上傳是 paper-38 學生卷,AI 在 `phase_1_alignment.self_check_notes` 主動 surface「圖片 ≠ pos_list」抽出 v0.2 G8 候選;TWD 3.06)+ **3 次 s2 success**(stu-1 43/100 / stu-2 23/100 / stu-3 33/100 baseline;TWD 5.97);**Pre-flight 雙閘門對齊**(發現 Pass1 v0.7 + Pass2 v05-final 對 Q1 拆題 2 vs 3 sub_q,user 拍板 A2 hybrid remap `Q1-2-a/b → Q1-3-a/b` 建 `v07-hybrid.json` 0 cost);**4 個第一級指標 final**(post-user 人工核 ground truth 2026-06-04 晚補正):**轉錄準確度 68/72=94.44%** / **批改準確度 baseline 59/72=81.94%**(初版 §1 寫的 27/72=37.5% 是算錯 metric,人工核後修)/ **post-Finding-A-fix 70/72=97.22%** / needs_human 率 0%(spec §0.3 預期偏高;AI 不夠保守)/ cost NT$1.99/張(預估 NT$3-6 在底);**累計 TWD 53.53 / 26.77% gate**(預估 27-32% 在底)
- [x] **Phase K-L** — ✅ 2026-06-04 落地;`docs/SPRINT_B_B1_GRADE_RESULTS.md`(4 finding + 1 取消 + 1 G8 候選 + 1 AI 保守度;v0.2 backlog 5 條)+ 本檔 §10 §14 更新;commit on `sprint-b/day5-end`,不 push origin/main
- **Finding 紀錄**(對齊 spec §7.3 第一輪看 baseline):
  - **A**(HIGH): `compareCheckbox` 沒處理 ○/×(`server/lib/pass4-grader.js:82-99`);11/24 Q3 false negative 跨 stu(45.8%);+20.8% 批改準確度修法 — normalize layer 加 `○→checked / ×→unchecked`,不改 Pass 2 acceptable
  - **B**(LOW): checkbox incorrect `points_awarded=null` 而非 0(G4 不一致;不影響 sum)
  - **C/D 取消**: stu-3 寫 14 證 Pass2 expected=14 對 + paper 不印固定值;stu-1/2 寫 15 是真學生算錯
  - **G8 候選**(MEDIUM): `phase_1_alignment.self_check_notes` mismatch 偵測 validator;從 paper-38 mismatch 抽
  - **AI 保守度**(MEDIUM): Pass 4 prompt 模糊字 → needs_human 紀律 review
  - **Pass 2 v0.5 → v0.7 自動 remap helper**(MEDIUM): 避免下次手動建 hybrid
  - **E**(NEW HIGH from ground truth 2026-06-04 晚): **False positive verdict** 從 transcription 對調漏進 grading;stu-3 Q4-1-c/d AI 把 `3`/`2` 對調讀成 `2`/`3` 剛好 match expected → code 灌水 +10 pts;比 Finding A false negative 更危險(沒人 audit 違 spec §0.3 非對稱保守深層);修法:Pass 4 prompt 模糊優先 needs_human / Q4 sorting 連填特別提示 / G9 hedge 詞 validator
- [x] **v0.3 spec review** — ✅ 2026-06-05 web Claude review 拍 7 forks + 1 lock-point 修;Code Claude integrate 寫入 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 → v0.3(同檔, 不開新)。Forks:F1=1c(最小 ○/× alias + ambiguous fallthrough → needs_human)/ F2=主修排序題結構性 needs_human(3b)+ 3a(prompt 紀律)+ 3c(G9 hedge keyword)輔助 / F3=G8 tight keyword + exit-not-retry + exit 帶解釋 / F4=只做 4a 不引 confidence score / F5=5b semi-auto + 兩 guard(Guard 1 語意 1:1 配對 / Guard 2 hybrid 縫好仍要過人工核 expected;明確不做相似度自動套用)/ F6=set-builder formula 重定義四指標 / F7=先 v0.3 code → 擴 sample;s3 等 blueprint 穩。Lock-point=§7.1 caveat 改「同一份 blueprint 過雙閘 + 承認 s2 hybrid」。v0.3 spec edit 路徑:header / §0.3(深層精神)/ §2.2(保守度紀律)/ §2.3(Step 1.5 G9 + Step 1.6 sorting cascade)/ §3.2(checkbox pts 修 + reason 集擴)/ §4.1(G8 + G9)/ §4.2(2 set 擴)/ §4.3(G8 kind)/ §5.1(checkbox ○/× + ambiguous fallthrough)/ §6.3(NEW `pass2-remap-helper.js`)/ §7.1(雙閘門「同一份 blueprint」)/ §7.2(set-builder formula)/ §7.4(G8 mismatch case)/ §8.6(NEW v0.2→v0.3 拍板紀錄)/ §9.2 v0.3 Phase plan(B-K)/ footer
- [ ] **v0.3 Phase B-K 落地** — ⏳ 進度:
  - **Phase H ✅ 2026-06-05 完成**:s2 v07-hybrid Guard 2 round 2 finalized 補完(24/24 expected 全 o);**s2 v07-hybrid 雙閘門正式完成**
  - **Phase B-D ✅ 2026-06-05 完成**:B(`pass4-grading-prompt.js` v0.1 → v0.2,加 v0.3 保守度紀律段 + sorting 題型特別提示 + 反例 stu-1 Q2-3-c)、C(`pass4-grading-validate.js` 加 G8 student_paper_mismatch_suspected validator + `PASS4_MISMATCH_KEYWORDS`(6 詞)+ `PASS4_HEDGE_KEYWORDS`(7 詞)+ `findKeywordHit` helper + reason 集擴 5→6 / 7→9)、D(`pass4-grader.js` compareCheckbox 加 ○/× alias + ambiguous fallthrough → needs_human + gradePos 路 + Step 1.5 G9 hedge detection + Step 1.6 sorting cascade + `isSorting` 純結構偵測不綁 per_unit_type + grader_version v0.1 → v0.2);**驗證**:`node --check` 3 file syntax OK + smoke `scripts/diagnostics/smoke_sprint_b_b1.mjs` **183/183 全綠**(size assertion 5→6 / 7→9 同步改)+ **`isSorting(s2 Q4-1) === true`**(user 拍板「務必驗 isSorting 對 s2 Q4 真的會觸發」,純結構偵測跨 per_unit_type='格' 成功)— **Finding E 緩解(prompt + 條件式 cascade),非「關閉」**;confident-misread 殘缝為已知、待資料,無條件 cascade fallback 已記錄於 §10 backlog
  - **Phase E-G ✅ 2026-06-05 完成**:E(NEW `server/lib/pass2-remap-helper.js`,F5 = 5b semi-auto + 兩 guard:`buildHybridPass2Candidate(p1, p2)` 用 label similarity 找候選 + Guard 1 語意 1:1 配對失敗 → blockers + 拒絕 remap + `applyRemaps(p2, approvedRemaps, audit)` 寫 hybrid w/ Guard 2 reminder audit;明確不做相似度自動套用)、F(server/index.js `runWithRetry` 加 G8 `student_paper_mismatch_suspected` 進 no-retry list 避免浪費 retry cost + driver `run_sprint_b_b1_day3.mjs` `runGrade` 偵測 G8 → exit 1 帶解釋 banner + NEW gitignored `scripts/diagnostics/build_hybrid_pass2.mjs` CLI 一次性 hybrid 建構流程 + Guard 2 reminder)、G(smoke v0.3 cases:keyword sets sanity + G8 validator 6+2+edge + compareCheckbox v0.3 ○/〇/×/╳ + ambiguous fallthrough + G9 hedge detection 中英混合 case-insensitive + isSorting 純結構偵測 6 cases + sorting cascade 條件式 3 cases + pass2-remap-helper 5 cases + applyRemaps audit 6 cases + labelSimilarity/normalizeLabel 5 cases);**驗證**:`node --check` server/index.js + pass2-remap-helper.js + run_sprint_b_b1_day3.mjs + build_hybrid_pass2.mjs syntax 全 OK + smoke 從 183 → **239/239 全綠**(超過 215 目標)+ `build_hybrid_pass2.mjs` 跑 s2 case auto-approve 全綠(0 blockers,2 cross-subq remaps Q1-2-a/b → Q1-3-a/b sim=1.0)
  - **Phase I ✅ 2026-06-05 完成**(re-regression s2 3 stu w/ v0.3 code):總分 stu-1=60(v0.2: 43, +17)/ stu-2=40(v0.2: 23, +17)/ stu-3=28(v0.2: 33, -5)/ 平均 42.7(v0.2: 33.0,但 v0.2 平均含 stu-3 灌水 +10 false positive);**三層改善 confirm**:(1) F1=1c ○/× normalize 救 11 false negative(對齊 GRADE_RESULTS.md §8.2 預測 1:1);(2) F4 prompt 紀律 4 次 hit(Q2-3-c cross-stu 3 次 + Q2-3-b stu-3 1 次,AI 自報 illegible「視覺難確定不以 context 推理」);(3) Step 1.6 sorting cascade 1 次 hit(stu-3 Q4 因 Q4-1-c AI illegible 觸發 → 整 sub_q 4 nh);**needs_human 率**從 0% → **11.1%**(8/72;spec 預期 15-20% 在底);**cost** TWD 6.57 / 3 張 = NT$2.19/張(預估 NT$3-6 在底);**累計 TWD 60.10 / 30.05% gate**(對齊 spec §7.1 預估 27-32% 完美收尾)。**⚠️ Finding E 殘縫未測到 ≠ 殘縫關閉**(對齊 §2.3 caveat + user 2026-06-05 拍板):stu-3 Q4 cascade 觸發是因「**AI 守紀律標 illegible**」不是「cascade 解決了 confident-misread」;stu-2 Q1-3-a 直接證據 — AI 仍自信讀 `15`(real=13)沒寫 hedge 沒 illegible,prompt 紀律對「自信錯」有天花板;**單次「讀對」不算殘縫關閉**
  - **Phase J ✅ 2026-06-05 完成**:`docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` 寫完(對齊 GRADE_RESULTS.md pattern + v0.3 vs v0.2 對比 + §2.3 caveat 誠實版「Finding E 緩解非關閉」+ 4 個第一級指標 + needs_human 細節 + 退路 + 重評時機)
  - **Phase J amend ✅ 2026-06-06**:user transcription ground truth review 完成 → 真實 **轉錄準確度 70/72=97.22%**(+2.78% vs v0.2)/ **批改準確度 64/72=88.89%**(+6.95% vs v0.2,8 mismatch 全是過度保守 trade);**user 拍板 2026-06-06 維持 strict 紀律不放寬**「目前的紀律嚴謹是好的應該保留;AI 找出來再次確認接近人類辨識度」;NEW product feature surface:「illegible → 學生重寫 workflow」把警覺度變教學工具(B2 上線時做,§9.1 backlog)
  - **Phase K**:本檔 §10 §14 同步(即此次 commit)
  - 預估完成: **v0.3 全 phase A-K 全綠** ✅
- [ ] **留 v0.3+ 不鎖**(對齊 spec §8.3 待 baseline 資料):`per_unit_type='小題'` partial credit / checkbox 細節 / prompt cache / DB schema `gradings` table / v0.7.1-style caller fallback / partial credit
- [ ] **Sorting cascade 退路**(2026-06-05 user 拍板紀錄,對齊 spec §2.3 Step 1.6 caveat):v0.3 Step 1.6 採**條件式 cascade**(該 sub_q 內任一 pos 已 needs_human 才觸發),**理由保留自動化**;**已知殘縫**:對「AI 自信誤讀且 transcription_notes 完全沒標不確定」case 無效(Phase J Finding E 原始情境)。**現成退路 2 個**(資料證實殘缝成真時可隨時部署):
  - **(a) 無條件 cascade**:排序題 sub_q 一律 needs_human(最簡 / 最安全 / 殺自動化)
  - **(b) 攔 "看起來對" 的**:排序題任一格判 correct → 整 sub_q needs_human(較聰明 — 只攔自信誤讀的高風險組,放行明顯錯的)
  - **更遠期**:二次獨立讀取 cross-validation(同題用 2 個獨立 prompt / 模型分別讀,raw 不一致就 needs_human)讓部分排序題安全自動化
- [ ] **Sorting cascade 重新評估觸發**(2026-06-05 user 拍板):
  - (1) **Sprint C 擴 sample 時**:特別觀察有沒有「排序題被 AI 自信誤讀、卻沒任何 flag」case
  - (2) **任何時候只要再現 1 次 confident-misread 假性正確**(code 算 correct + ground truth = incorrect + 0 hedge)→ 直接觸發改無條件 cascade(無需累積樣本)
  - (3) **Phase I 單次重跑「讀對」不算證據**:Finding E 是 3 人中 1 次,API 非決定性(同 input 跑兩次可能不同 output);需要持續多輪觀察才能說殘縫「沒有發生」

### 🆕 優先 9:軌道一藍圖萃取 prompt v2 候選 backlog(2026-06-18 mid-batch surface;等軌道一 closure 時評估)

對齊 2026-06-12 §14 雙軌決策軌道一(拆格+填答+配分+人工複核 30-50 份目標)。本機 R01-R13 / 31% sample mid-batch review 抽出 3 條 prompt 系統性缺陷(非隨機,note 重複出現 ≥3 rounds),記成 v2 候選不立即動(對齊「不要因『想升 vN』就動 spec」紀律 + 方法論一致原則)。

- [ ] **TR1-v2-A:Pass 2 視覺計數 + 非文字答案題型**(高影響;Pass 2 = 67/115 = 58% errors)
  - 失效範圍:圈選方格(R02)/ 塗黑方塊(R10)/ 連連看(R13)— 純 OCR + Pass 2「填答」prompt 無法處理視覺 counting + 路徑辨識
  - Evidence:R02 / R10 / R13 整題連續 4 pos 全錯(systemic);4x「AI應該要想辦法去計算學生圈選的方塊數量」+ 4x「連連看的答案應該用數字標示要對應到哪個圖片」
  - 候選方向:Pass 2 prompt 分支處理「視覺計數題」(用 count + expected_count 比對 而非 expected_value)+ 連連看「對應數字標示」邏輯;可能需 vision-tier model 升級
  - 觸發條件:軌道一 closure 時 R01-R42 review 完整 evidence 彙整,user / web Claude 拍

- [x] ✅ **TR1-v2-B:Pass 3 配分推算公式**(高影響;Pass 3 = 30/115 = 26% errors)— **2026-06-26 / 27 落地 PR #3**
  - 失效範圍:Pass 3 對「每格幾分」推算不正確 — 目前似乎只取小題總分,沒除以小題 answer_position count
  - Evidence:R03 / R05 / R07 / R12 整大題的 p3_Q* 全紅(systemic);4x「這裡有4格,應該是12分」+ 6x「這一題有一格,一格五分」+ 3x「這邊應該是每格8分」
  - **落地內容**:`reconcilePointSums` catch-only 對帳閘(`server/lib/pass3-validate.js`;Layer 1/2/3 + epsilon=0.05)+ `derive-pos-points.mjs` 真正寫 `pos.points`(invariant 1 整數 + invariant 2 每格等值 + R14 all-or-nothing 例外)+ `derive-subq-points.mjs` invariant cleanup(不再 round 出非整數)
  - **本機驗證**:Layer 1 (pos→sub) 0 mismatch;Layer 2 (sub→big) 5 真實 mismatch(R11/R21/R29/R30/R32);Layer 3 (big→page) 0 mismatch;648 pos.points 寫入

- [x] ✅ **TR1-v2-C:Pass 1 示意方格排除**(中影響;Pass 1 = 18/115 = 16% errors)— **2026-06-26 落地 PR #4 + 2026-06-27 驗證 PR #6**
  - 失效範圍:Pass 1 數 answer_positions 把「題目示意圖內的方塊」誤算為作答方格
  - Evidence:R04 Q1-1~Q1-4 整大題 4 個 pos 都被 user 標 4x「共三格」(原應 3 pos 算 4 pos)+ R03 Q3-1/Q3-2 2x「這題作答應該只有兩格,有一個是題目中的示意方格不應該被計算」
  - **落地內容**:Pass 1 prompt v0.7 → v0.8(`server/lib/pass1-prompt.js` PROMPT_TEXT 末段【嚴格規則】後加【負面範例:哪些不是作答 pos】section);最高總則「不確定就收進來 + 標 needs_human」反向設計(避 v0.6 過保守 regression);4 條負面範例(示意/裝飾格、印好範例算式格限縮、重複確認格、純展示性子題)
  - **本機驗證(PR #6)**:17 卷 sample / NT$46.82 / 信噪比 9:1(27 修對 + 3 regression);R06/R14 對照組嚴格通過;3 regression non-systemic 留待 cherry-pick 評估(Option C 不立即修)
  - **詳細報告**:`docs/V08_VALIDATION_REPORT.md`

**監控 metric**(軌道一審完後決策):
- 每 v2 候選對應的 error_count 占比演進(目前 Pass 2 = 58% / Pass 3 = 26% / Pass 1 = 16%;後段 R14-R42 持續觀察)
- 若 R14-R42 持續出現相同 pattern → 確認系統性,優先 v2 落地
- 若 pattern 弱化(例如後段卷少這類題型)→ 重新評估優先順序

**不寫獨立 backlog doc 直到軌道一 closure**(對齊 `docs/SPRINT_C_V04_BACKLOG.md`「closure 時才彙整候選」模式)。對應 milestone:本檔 §14 2026-06-18 entry。

### 🆕 優先 10:matching 題型管線(連連看,§10 全段落地,2026-06-27 PR #9 merge)

對應 `docs/SPEC_matching_pipeline.md` §1-§11(user 2026-06-27 拍板)+ `docs/MATCHING_PIPELINE_REPORT.md`(四指標報告)。解 R13 audit 暴露的「matching 題從一開始就無 schema / prompt 支援 → blueprint 全標 unknown → 無法批改」缺口。

- [x] **§10 第 1-9 步全完成** — ✅ 2026-06-27 PR #9 merge(commit `ff1eb9f`,7 個 sub-commit `140f903 → afa475e`)
  - 第 3 步:Pass 1 prompt v0.8 → **v0.9** + validator additive(`PASS1_KIND_SET` ➕ `match_from` / `PASS1_TYPE_SET` ➕ `matching`)
  - 第 4 步:Pass 2 prompt v0.5 → **v0.6** + validator additive(`PASS2_EXPECTED_MODE_SET` ➕ `matching` / `PASS2_FLAG_REASON_SET` ➕ `matching_ambiguous` / C4 加 matching payload 檢查 + matching↔match_from 強對應 sanity)
  - 第 5 步:Pass 4 prompt v0.2 → **v0.3** + grader v0.2 → **v0.3**(新 `compareMatching` 一對一 target / 多對 targets → needs_human + gradePos 旁路 3 對 match_from null 升級 reason 成 `matching_line_ambiguous`)+ validator additive(`PASS4_COMPARATOR_FLAG_REASON_SET` ➕ `matching_line_ambiguous`)
  - 第 6 步:合成 fixture **277 PASS / 0 FAIL**(testV04Matching 6 區段 A-F ~37 cases;同步修 5 個 stale set 計數期望;零 API)
  - 第 7 步:**R13 dry-run NT$2.52**(實測在預估 NT$3 內)— Q1 4 pos 完美 collapse 成 1 sub_q matching + ABCD right_options + left_item;Q4/Q5 collateral 結構優化(over-split 6 → 2-3 sub_qs,新結構對齊 (1)(2)(3) 題面,總 pos 不變)
  - 第 8 步(code-only Layer 1):42 R*.json 跑新 validator → **0 matching-affectable failures**(type_invalid / kind_invalid / expected_mode_invalid / expected_payload_inconsistent / flagged_reason_invalid 全 0);48 個 baseline failures 屬 v0.8 既有 C1/C7 範疇,跟 matching 無關
  - 第 9 步:`docs/MATCHING_PIPELINE_REPORT.md` 四指標報告(轉錄/批改/needs_human 本期 N/A 誠實標 + cost NT$2.52 + 5 個風險殘縫 + 6 條建議)

- [x] **SPEC §0.1 學生作答法 deferred 拍板** — 2026-06-27 user 拍板:「寫代號」作答法(學生在左項旁寫 right label 取代畫線)**暫緩,不採用**;理由:全年段標序執行困難 + 卷面印「連起來」與新指示衝突 + 學生自標噪音帶回 case-4;**讀線為主路徑**(SPEC §5 (B));寫代號路徑(原 §5 (A))整段 deferred 保留 SPEC 供未來復活,本期不啟用

- [x] **設計紀律全程維持**:
  - **非對稱保守**(SPEC §5):line ambiguous / 多對 / mode-kind mismatch → needs_human;絕不猜
  - **Finding E 類比防護**:防 AI 從 ABCD 充數 — prompt 嚴禁充數 + null 升級 + 多對 needs_human;**殘縫:confident-misread-無-hedge 已知**(同 v0.3 Step 1.6 caveat),等 sample 量出來再評無條件 cascade
  - **感知/判斷分離**:Pass 4 AI 只看 right_options 結構不看 expected;code 端 deterministic string equality(label 不過 normalize 避免動到)
  - **CLAUDE.md §11 禁區零碰**:`grading-prompt.js` v1(含舊 matching 邏輯)/ Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys` / `homework_status`
  - **零 DB migration**(blueprints.structure / gradings jsonb 自由欄;`PASS*_*_SET` 純 in-memory)

- [ ] **留 v0.5+ 不鎖**(對齊 user 2026-06-27 拍 A 收尾 merge + cost gate 紀律,後續加跑等資料 / 評估觸發):
  - **(B)** R13 Pass 2 重跑驗 expected.target ABCD(~NT$1-3)
  - **(C)** Pass 4 學生卷整管線驗(~NT$2-3)
  - **(D)** Full Layer 1 R01-R28 真實重跑 + diff vs baseline(R06/R14 零變動硬性條件;~NT$80-100)
  - **(E)** Layer 3 通用 canary 翰林 / 南一卷(~NT$5-10 + 需教材)
  - **無條件 cascade** for matching(若 sample 出現 confident-misread label 充數 case → 觸發部署)

- [ ] **R13 Q4/Q5 collateral 結構變動 review**(2026-06-27 surface):新 v0.9 把 Q4 6 sub_qs → 2 + Q5 6 sub_qs → 3,label 對齊「(1)(2)(3)」題面看起來更合理;**不是** matching 改動引起(Phase 2 (a)(b)(c)(d)(e) 拆題沒動);可能是 VLM 隨機性 + (f) section context 弱影響;**留 user review 決定**:接受 / 標 known acceptable change / 退回深查

---

## 11. 已知不要動的東西

- `TeacherPage` 的轉生審核 / 批改面板 / 週五活動 / 統計
- `StudentContext.jsx`
- `src/lib/games.config.js`
- TTS 發音功能
- 點數規則(§6.1)
- 現役批改 prompt(`grading-prompt.js`)— Sprint 0 就是要測這個 v1,不能改
- Make.com 場景 2 — 不要改 prompt,否則跟 server 副本不同步
- 正式系統 API:`/api/upload`, `/api/students`, `/api/answer-keys`
- ⭐ ~~`server/lib/baseline-ground-truth-prompt.js`~~ — **v4 起 deprecated**。檔案保留但不再 import。如果你看到有人想「修好它」,**請阻止**——已經整套被人類複核機制取代

---

## 12. 開發者個人資訊與工作偏好

- **技術背景**:0 技術背景,所有技術執行交給 Claude Code / Cowork 完成
- **驗收方式**:只驗收結果,不寫程式
- **電腦**:有兩台,要小心進度同步(GitHub 為準)
- **無法穩定上傳截圖**(部分對話視窗有此問題)
- **作業系統**:Windows,server 在 Railway(Linux)跑
- **目標規模**:每天下午 2:00-7:00 尖峰處理上萬份作業照片
- **學生可接受延遲**:5-20 分鐘,可分時段分流上傳

---

## 13. 接續開發的標準作業流程

當開新對話、新 AI Agent 接手時:

1. **先讀完這份 `PROJECT_HISTORY.md` v4**
2. **接著讀 `SPRINT_0_HANDOFF.md` v2**(專門講 Commit B 縮減版與路線 C)
3. **不要重新發明已鎖定的決策**(§8)
4. **不要動 §11 的東西**
5. **特別注意**:`baseline-ground-truth-prompt.js` 已 deprecated,不要試圖修復或重新啟用
6. **動工前先盤點 git 狀態**:
   ```
   git log --oneline -15
   git tag --list
   git status
   ls src/pages/ server/lib/ migrations/
   ```
7. **修改前先 grep 確認**,不要假設檔案存在
8. **每個階段結束打 tag**:`v1-sprint{N}-done`

---

## 14. 歷史里程碑

### 2026-05-17:換電腦 + Sprint 0 階段 2b 後端完成
- 5/16:電腦 A 完成 Sprint 0 階段 2a + 2b 後端
- 5/17 中:電腦 A 完成 bug 修復、第一份樣本驗證
- 5/17 晚:切換到電腦 B,git pull 同步

### 2026-05-18:藍圖系統設計凍結
- 確認「即使 baseline 結果好也會做藍圖系統」
- 寫定 `BLUEPRINT_SYSTEM_DESIGN.md` 與 `ANSWER_FLOW_REDESIGN.md`
- Sprint 路徑改為:Sprint 0 → Sprint A(設計) → Sprint B(帳號) → Sprint C(藍圖 MVP) → Sprint D(開放合作)

### ⭐ 2026-05-20:Ground Truth 機制重大轉向(路線 C)
- 第 2 份樣本後發現:AI 批對,紅筆解析錯
- 廢止 `baseline-ground-truth-prompt.js`,改採人類逐題複核(方案 B)
- baseline 樣本目標從 30 份縮減為 7-12 份(路線 C:只驗證假設,不追求統計顯著性)
- 新樣本只拍 1 張原版作業照片
- Sprint 0 進入 Commit B 縮減版實作
## ⬇️ 複製從這裡開始

### 2026-05-21 — Sprint 0 中期收尾,baseline 設計大翻盤

完成 13 份歷史樣本人類複核,完全相符率 7.7%(1/13),遠低於預期 70-85%。
深度剖析 3 份 Top 5 嚴重錯誤後,從 6 個 failure mode 擴增到 **20 個**,
並發現「**紅筆污染**」造成 baseline 數據無法反映 production 真實表現。

**今日完成**:
- 13 份歷史樣本人類複核(含 2 份舊紅筆樣本重做覆蓋)
- 3 份 Top 5 樣本深度剖析(bonnie-27-b、bonnie-28、bonnie-29)
- bonnie-29 逐題剖析(21 題)抽出 8 個全新 failure mode
- failure mode 知識庫 v1 建立(20 個 + 1 排除標籤)
- 三層分類框架建立(題目結構層 / 作答區辨識層 / 視覺辨識層)
- cross-machine-sync-protocol skill v2 更新(6 個 pain points)

**關鍵發現**:
1. 舊 13 份樣本因帶老師紅筆訂正,AI 抽取時把紅筆字誤判為學生答案,造成系統性高估
2. 對開雙頁拍攝、相鄰頁殘片、滿分認定錯誤,共同放大了表面誤判率
3. 真實 AI 抽取能力推估約 28.6%(從 bonnie-29 的 21 題剖析得出),仍嚴重不足
4. 20 個 failure mode 裡,藍圖系統可解 9 個(第 1+2 層),3 個是 vision model 本身能力上限

**戰略決策**:
- 舊 13 份 baseline 數據作廢,7.7% 數字保留作歷史證據但不再用於決策
- 重拍 5-8 份**未批改版乾淨樣本**(2026-05-22 開始,用戶手邊已準備)
- Sprint A 藍圖系統優先級從「該做」**升級為「必須做」**
- Sprint A 必須伴隨 prompt v2(主攻第 3 層視覺辨識)

**待辦事項**:
- 釐清 grading_mode 為何 13 份只有 1 份標 with_questions(疑似 UI 寫入 bug)
- 驗證 amber32s2 是否真為 score_calculation_error(需貼照片補驗證)
- 在 list 頁加「標記污染樣本」按鈕,從統計排除
- 更新 baseline-sample-collection skill:加入「一次拍一頁」「未批改版」規範

**鎖定區更新**(下個 Claude 不要動):
- 不要嘗試「修正」7.7% 這個數字 — 它就是錯的,但要保留作為歷史證據
- 不要嘗試「用 prompt 一次性修掉所有 20 個 mode」— 第 3 層 mode prompt 改不掉

詳細剖析見 `docs/SPRINT_0_MID_CLOSURE.md`(同日新增)

## ⬆️ 複製到這裡結束

---

### ⭐ 2026-05-21 對話 B:Sprint 0 正式收尾,baseline 評估典範轉移

對話 B 完成 Sprint 0 收尾工作,確認 v1 prompt 結構性失效,啟動 Sprint A 路線 3.5。

**今日完成**:
- 撰寫 `SPRINT_0_FINAL_PIVOT.md`(801 行,記錄 baseline 評估典範轉移完整內容)
- 重拍 + 上傳 2 份對抗式選樣樣本(全對 1 份 + 故意錯答 1 份)
- 第 1 份(全對)smoke test 結果:逐題一致率 77.8% / 抽取完整率 47.4%(虛假好消息象限)
- 第 2 份(錯答)smoke test 結果:逐題一致率 22.2% / 故意錯答漏抓 5/6(83.3%)
- 新增 5 個 failure mode(#21-#25)+ 1 個候選(#26)
- 撰寫 `SPRINT_A_KICKOFF.md`(187 行),確定 Sprint A 範圍為「路線 3.5」
- 確認 Claude Code 過去看不到 Project Knowledge → 在 repo 新建 `docs/` 資料夾統一存放

**關鍵發現**:
1. **Mode #24 `judgment_without_reference`** — v1 prompt 結構上沒在做「學生答案 vs 標準答案」比對,只憑啟發式判定
2. **Mode #25 `extraction_count_drift`** — 同一份卷子兩次跑出 8 題 / 11 題,拆題行為不穩定
3. **Mode #22 `intra_question_structure_loss`** — AI 拆題拍平,失去大題 → 小題的階層結構
4. **Mode #23 `silent_skip`** — AI 連某些題的存在都沒辨識(隱形漏題)
5. **Mode #21 `incomplete_answer_extraction`** — AI 抽到一半就判對,「虛假好消息」象限的本質

**戰略決策**:
- Sprint 0 正式收尾,不再追加樣本(2 份對抗式選樣已足以定罪)
- Sprint A 範圍鎖定為「路線 3.5:藍圖 MVP + prompt v2 並行,focus 修 #24 #25」
- 1.5-2 週時程,收尾條件:逐題一致率 > 60%、錯答 6 題抓到 ≥ 4 題
- 不做完整藍圖編輯介面 / 題型特化(留 Sprint B)
- 在 repo 新建 `docs/` 資料夾,所有 Sprint 文件一律放這裡(以前只存 Project Knowledge,Claude Code 看不到 → 影響 Sprint 0 期間多次 UI 規格落差)

**對話 B 元教訓累積**(6 次「使用者比 AI 早一步」):
1. 「逐題一致率」會被 AI 抽到一半就判對騙過 → 需要 adversarial sampling
2. failure_mode_tags 不該由學生勾,而是藍圖階段標
3. 「AI 出產的這八題並不對標實際作業的題目」— AI 拆題與真實題目脫鉤
4. v1 prompt 沒有標準答案輸入 → 結構上不可能對照判定
5. 「先建藍圖 + 放標準答案、用 v1 跑看結果」→ 雖細節不可行,但「藍圖先行」順序對(衍生路線 3.5)
6. 「Claude Code 是貼這裡還是新對話?」→ 戳破過去 Sprint 文件只存 Project Knowledge 而 Claude Code 看不到的盲點

**鎖定區更新**(下個 Claude / Cowork / Claude Code 不要動):
- 不要重新評估 Sprint 0 結論(2 份對抗式樣本已定罪)
- 不要建議「再多跑幾份 baseline」— Sprint 0 已收尾
- 不要試圖「順便修」mode #1, #4, #21, #22, #23(留 Sprint B)
- 不要動 grading-prompt.js v1 直到讀完 `docs/SPRINT_A_KICKOFF.md`

詳細紀錄見 `docs/SPRINT_0_FINAL_PIVOT.md`(801 行,含完整指標、mode 定義、Sprint A 啟動條件)
Sprint A 啟動文件:`docs/SPRINT_A_KICKOFF.md`

### 2026-05-28:Sprint A 收尾達標

批改正確性驗證完成,逐題二元一致率 **98.96%(95/96)**、錯答抓取 **96.4%(27/28)**、Mode #24 / #25 不再觸發。新增鎖定 #20(逐題一致率 = 二元判定一致率)。本地 validator 已修(`server/lib/grading-prompt-v2.js` condition 5 → `binary_judgment_invalid`)未 commit/push。Sprint B 接手清單見 `docs/SPRINT_A_CLOSURE.md` §5 / §7。詳見 `docs/SPRINT_A_CLOSURE.md`(含 Sprint A 完整 8 章 retrospective)+ `docs/sprint_a_happy_path_results/HAPPY_PATH_RESULTS.md`(本次驗證 raw data + 數字)。

### 2026-06-02:Sprint B Day 3 — B1 第 38 回真跑收尾

Pass 1 + Pass 2 真實 Anthropic API 跑通(Sonnet 4.6,prompt v0.5 完整忠實照 spec)。修正後**結構準確度 + expected 準確度各 100%(29/29 內)**;raw 結構 87.88%(漏抓 ②(1) 4 個月曆圈,屬「圖標記」題型本質要 Sprint C 解決)。**單份藍圖經驗值基準**:NT$6.95 / 4 mins 人工複核 / 0.12 min per pos。詳 `docs/SPRINT_B_DAY3_RESULTS.md`(4 個第一級指標 + cost + 5 findings)。**Sprint B 後續 4 個待辦**已記入 §10 優先 7(C1b validator / 圖標記題能力 / 經驗值樣本不足 / B2 掃描工作流)。

### 2026-06-03:Sprint B Day 4 — v0.6 落地 + Phase G regression + v0.6.1 部分 revert

依 web Claude 寫的 v0.6 spec draft 落地 3 件:**C1b validator(✅ 保留)+ C7b validator(✅ 保留)+ Pass 1 prompt 強化「括號識別 + 拆題保守」(❌ revert)**。Phase G regression 跑 s3 Pass 1 v0.6 重跑(1 attempt success / cost TWD 3.00)— **C1b 自動觸發 canonicalize 成功**(救 audit 軌跡);**AI 主動用 `ambiguous_pos_count` flag +4 次**(方向對);但 **Pass 1 prompt 改動矯枉過正**:Q1-2 從 round 1 過拆(7)變過保守(1),round 2 人工修正版 = 2 才對;Q1-5 phantom 仍未救;Q2 拆 7 sub_q vs round 2 1 sub_q。整體 v0.6 prompt 比 round 2 人工修正版**更差** → revert。**🔑 新洞見**(優先 7 ⭐ NEW):試卷上每大題後印的「每格 X 分,共 XX 分」是 ground truth 級信號(`XX/X = pos 數`),優於主觀拆題;**跟 Sprint A 已設計但未實作的 `BLUEPRINT_PASS3_PROMPT.md`(Pass 3 抽配分)直接連動,一石二鳥**;留 v0.7 / Day 5+ 主題。Phase G + Day 3 累計 cost TWD 24.75(NT$200 gate 12.4%)。詳 `docs/SPRINT_B_B1_PROMPT_DRAFT.md` §8.12-§8.15。

### 2026-06-04:Sprint B Day 5/6 — v0.7 C1c 落地 + Phase 7 regression

依 web Claude 寫的 v0.7 spec draft 落地 3 件:(1) Pass 1 prompt §1.3 加 Phase 2 (e) scoring extraction(extraction-only,4 欄;**嚴守 v0.6.1 教訓不碰拆題**);(2) `validateC1c` + `applyC1cFlags`(`pass1-validate.js`)— 用 scoring 反推 pos / sub_q 數比對 leaf,3 case + 3 防呆;**FLAG 不 BLOCK 不 canonicalize**;(3) `PASS1_FLAG_REASON_SET` 擴 9 種(加 5 個 C1c system reasons)。Phase 7 重跑 3 paper Pass 1(cost TWD 13.41,累計 TWD 38.16 / NT$200 gate 19%)。**C1c 機制驗證成功**:scoring 12/12 抽對 + 第 38 回 Q2 月曆圈漏抓被自動 surface(超出 spec 預期 audit 價值)+ s2 完全乾淨無誤報。**🚨 重大意外**:s3 v0.7 raw 結構意外對齊 round 2 真實(Q1=13/Q2=17/Q3=11,Q1-5 phantom 消失,過拆消失)— **scoring extraction 讓 AI 重視 ground truth,降低過拆 / phantom 傾向**;ground truth 信號比 v0.6 指令 prompt 更有效。但 driver C1 retry fail block 機制與 C1c 不協調 → s3 v0.7 雖結構最對但 driver 報 fail → 留 v0.7.1 處理(driver fail handling)。詳 `docs/SPRINT_B_B1_PROMPT_DRAFT.md` §8.16-§8.17。

### 2026-06-04:Sprint B Day 6 — v0.7.1 driver/route caller fallback 落地

依 web Claude 寫的 v0.7.1 spec draft 落地 6 件:(1) `pass1-validate.js` 加 `hasFullC1cEndorsement(aiResult): boolean` helper(嚴於 `validateC1c().ok` — 要求每個 big_q 都被 scoring **主動覆蓋驗證** + 加總=100;沒被驗的 big_q 視為「沒人替它背書」→ 不放行);(2) `PASS1_FLAG_REASON_SET` 加 `driver_fallback_self_check`(9→10 種,scope=structure);(3) `server/index.js` Pass 1 route `if (!result.success)` 內加 fallback path(4 條 precondition 全中才觸發);(4) driver `runPass1` 對稱 fallback;(5) `run-logger.js` JSDoc enum 加 `fallback_success`(4→5 種,caller 在 fallback 觸發後手動 log 一筆;前面 attempt records 維持 `validator_fail` 保留 audit 軌跡);(6) **Pass 2 不對稱實作**(YAGNI + Pass 2 缺對等 ground truth 背書)。**驗收**:smoke 126/126(+18 case 含 8 endorsement 直接測 + 7 fallback precondition 模擬)+ Phase G dry sim 6/6(用 §12 既有 s3 v0.7 Phase 7 raw 餵 fallback path,canonicalize 把 totals/detected 從 {3,15,42}/{3,15,62} → leaf {3,12,41} + flag 推入 + 再 validate PASS)+ API regression(s3 Pass 1 重跑 TWD 6.32,累計 ~TWD 44.5 / NT$200 gate 22.2%)— **這次 attempt 2 retry_success → 走 success path,fallback path 沒被觸發**(API 非決定性,結構 sq=18/pos=43 跟 v0.7 Phase 7 raw 的 sq=12/pos=41 不同;對齊 §8.17 「v0.7 prompt 副作用是隨機浮動」);**user 拍 Accept**(fallback path 邏輯已被 dry sim + smoke 充分覆蓋,真跑 API 賭 fallback case 不可靠,留下次自然 fail case 再驗 end-to-end)。詳 `docs/SPRINT_B_B1_PROMPT_DRAFT.md` §8.18 + `docs/SPRINT_B_DAY3_RESULTS.md` §13。commit `60e6cc3`。

### 2026-06-04:Sprint B1-Grade Day 0 — Pass 4 Grading 共用 module 落地(Phase A-I,Phase J 待 user 提供學生卷)

新 sub-sprint **B1-Grade**(B1 blueprint 下游消費者,獨立 spec doc `docs/SPRINT_B_B1_GRADE_DRAFT.md`,**不**動 SPRINT_B_B1_PROMPT_DRAFT.md)。平行新批改路徑,完全不碰 §11 禁區既有 `grading-prompt.js` v1 / Make.com 場景 2。核心設計:**感知/判斷分離**(AI 只轉錄拿不到 expected 防偏誤;code 比對+給分 deterministic)+ **非對稱保守**(模糊→needs_human 絕不猜 incorrect)。

**spec 兩階段**:v0.1 由 Code Claude 對照既有 code 把 web Claude 高層意圖 spec 的 placeholder 填實 + user 拍 4 條(B1-Grade 命名 / 同 blueprint 兩頁 / 先 spec 後實作 / 3 張學生卷);v0.2 由 web Claude review 拍 5 條(A throw / B 2 set / C driver-only+共用 module / D 混合才 needs_human / E 獨立 grading-flags schema)+ 4 lock-point 修(#3 加 v0.1 caveat / #4 改獨立 schema / #5 帶原 reason / #6 revert 均分)。spec doc 684 行,commit `aed61d9` → `f1d9434`。

**Phase B-I code 落地**(commit `e27d64c`,5 新檔 +1360 行):
- `server/lib/pass4-grading-prompt.js`(PROMPT_VERSION='pass4-v0.1', sonnet-4-6 / max_tokens 8192 / temp 0;`buildPosListFromPass1` 抽 pos_list 剝 expected 防偏誤;`callPass4API`)
- `server/lib/pass4-grading-validate.js`(`validatePass4Transcription` G1/G2/G3/G6a + `PASS4_TRANSCRIPTION_FLAG_REASON_SET` 5 種 + `PASS4_COMPARATOR_FLAG_REASON_SET` 7 種含 `sub_q_mixed_verdict`)
- `server/lib/pass4-grader.js` **共用 module 核心**(`gradeWithBlueprint(transcription, pass1, pass2)` 純函式 + `normalizeRaw` 3 條 baseline trim/全形→半形/leading zero + 3 comparator exact/acceptable/checkbox + Step 1 per-pos verdict + Step 2 per-sub_q aggregate `per_unit_type='小題'` 混合→needs_human 對齊 v0.2 lock-point #6 非對稱保守 + per-pos points 設定 + aggregate per-big_q + total max=100 checksum + G4/G5/G6b code-side sanity throw 錯=bug 不 retry + precondition `hasFullC1cEndorsement` 對齊 v0.7.1)
- `server/lib/grading-flag-store.js` **獨立 schema**(不擴 `flag-store.js` 既有 11 keys;15 keys 含 `grading_flag_id` / `student_id` / `upstream_pass2_reason` 等 grading-specific 欄;`transformGradingFlags` + `gradingFlagFilePath(blueprint_id, student_id)` + `appendGradingFlagsToFile`;`source` 推斷 transcription vs comparator)
- `server/lib/run-logger.js` JSDoc enum 加 `'pass_4_grading_transcription'`(passName enum 3 種)

gitignored 改(本機 only,不入 commit):
- driver `scripts/diagnostics/run_sprint_b_b1_day3.mjs`:加 `grade` cmd + `runGrade()` thin wrapper(核心呼共用 module;包 precondition check + 讀 Pass1/Pass2 JSON + stitch 學生兩頁 + `runWithRetry` + `gradeWithBlueprint` + `transformGradingFlags` + 摘要報)
- smoke `scripts/diagnostics/smoke_sprint_b_b1.mjs`:加 4 個 test fn(`testV4Normalize` 3 條 baseline + 串聯 / `testV4Validator` G1/G2/G3/G6a happy + 6 negative + ai_error + alignment_count_mismatch / `testV4Grader` 3 comparator + 4 旁路 + 4 sub_q aggregate case 含混合 needs_human + `transformGradingFlags` 15 keys schema / `testV4Constants` 3 set sanity)

**驗收**:smoke **183/183 全綠**(126→183, +57 new Pass 4 cases);`node --check` 全部 syntax OK;s2 blueprint 雙閘門已過(`hasFullC1cEndorsement=true` + Pass 2 v05-final 人工核可);**Phase J regression 待 user 提供 3 張 s2 學生卷照片**(cost ~NT$9-18,累計 ~TWD 54-63 / NT$200 gate 27-32%)。**Phase G route 不實作**(對齊 v0.2 lock-point C driver-only baseline,留 v0.2+ / UI 階段)。

### 2026-06-04:Sprint B1-Grade Day 0(下午)— Phase J n=3 regression(s2)+ Phase K-L doc 完成

Phase J 落地:**1 次 pre-flight mismatch(TWD 3.06)**+ **3 次 s2 success(TWD 5.97)**,Phase J 全段 TWD 9.03;**累計 TWD 53.53 / NT$200 = 26.77% gate**(預估 27-32% 在底)。

**Pre-flight mismatch**:User 第 1 次上傳 6 張(`20260601_*`)為 `paper-38` 學生卷不是 s2。**AI 在 `phase_1_alignment.self_check_notes` 主動 surface 「圖片 ≠ pos_list 描述」**(超出 spec G1-G7 預期 audit 行為;G1-G6a 全過因 AI 強行 fit 24 pos 到實際圖片 → pos_id 對齊條件滿足但語意全錯)。Code Claude 立即停 stu-2/3,user 重拍 s2(`20260604_1332*` 6 張)。stu-1 paper-38 mismatch 3 個 logs 文件保留作 v0.2 G8 spec evidence。

**Pre-flight 雙閘門 fail**:跑 hybrid 前發現 spec §7.1 caveat 標的「雙閘門已過」實際是兩條不同 Pass 1 結構各自過一閘 — Pass 1 v0.7 過 `hasFullC1cEndorsement` 但 Q1 拆 3 sub_q(明天 = `Q1-3-a/b`);Pass 1 v0.5 人工核可但 Q1 拆 2 sub_q(明天 = `Q1-2-a/b`)。直接配對 2 pos `expected_missing`。**A2 hybrid 解決**(user 拍板):code-only remap v05-final Pass 2 的 `Q1-2-a/b → Q1-3-a/b`(語意同 = 明天 panel),產出 `logs/sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v07-hybrid.json`(gitignored,one-off audit;0 API cost)。

**3 次 s2 success**(driver `grade` cmd + `runWithRetry` 框架,attempts=1 全 1 次過 no retry):
- stu-1: 43/100 baseline(Q1=12/Q2=21/**Q3=0**/Q4=10;TWD 2.00)
- stu-2: 23/100 baseline(Q1=8/Q2=15/**Q3=0**/Q4=0;TWD 1.97)
- stu-3: 33/100 baseline(Q1=4/Q2=9/**Q3=0**/Q4=20;TWD 2.00)
- 跨 stu 真 correct = 27/72 = **37.5% 批改準確度 baseline**;post-Finding-A-fix counterfactual = 38/72 = **52.8%**

**4 個第一級指標**(對齊 spec §7.2):**轉錄準確度**待 user 人工核(AI 0/72 needs_human + 0 flag);**批改準確度** baseline 37.5% / post-fix 52.8%;**needs_human 率** 0%(spec §0.3 預期偏高 → AI 不夠保守);**cost** NT$1.99/張(預估 NT$3-6 在底)。

**4 主 + 1 取消 + 1 G8 + 1 AI 保守度 finding**:
- **A**(HIGH): `compareCheckbox` 沒處理 ○/×(`server/lib/pass4-grader.js:82-99`)— mapping 只認 `checked/✓/v/yes/y/已勾` 跟 `unchecked/✗/x/no/n/未勾`,**`○` 和全形 `×` 都不在**;3 stu × 8 Q3 = 24 個 checkbox 判定 → **11/24 (45.8%) false negative**(誤殺學生分數)。修法:格式層 normalize 加 `○→checked / ×→unchecked`,不改 Pass 2 acceptable
- **B**(LOW): `compareCheckbox` incorrect 時 `points_awarded=null` 而非 0(違反 spec §4.1 G4;不影響 sum 但 G4 strict 會炸)
- **C/D 取消**: stu-3 Q1-3-a 寫 `14`(對)證實 Pass 2 expected=14 正確 + paper 不印固定值;stu-1/2 寫 `15` 是真實學生算錯
- **G8 候選**(MEDIUM): `phase_1_alignment.self_check_notes` mismatch 偵測 validator(自 paper-38 mismatch 抽);關鍵詞「不符 / 不一致 / mismatch」→ kind `student_paper_mismatch_suspected` → exit 1 不 retry(對齊 spec §0.3 非對稱保守 + §7.4)
- **AI 保守度**(MEDIUM): Pass 4 prompt 模糊字 → needs_human 紀律 review(本輪 needs_human 率 0% 偏低)
- **Pass 2 v0.5 → v0.7 自動 remap helper**(MEDIUM): `buildHybridPass2(p1v07, p2v05)` 避免下次手動

**v0.2 backlog 5 條 + Phase K-L doc 落地**:`docs/SPRINT_B_B1_GRADE_RESULTS.md`(4 finding + 跨 student verdict 表 + v0.2 backlog;對齊 `SPRINT_B_DAY3_RESULTS.md` pattern)+ 本檔 §10 §14 更新。**本輪不改 `grader.js`**(留 v0.2 spec review 後動)。commit on `sprint-b/day5-end`,**不** push origin/main(Railway production)。

### 2026-06-04:Sprint B1-Grade Day 0(晚)— Ground truth 人工核 + Finding E 浮出 + GRADE_RESULTS.md §1/§6/§8 update

User 對 6 張原圖 + 72 grade decisions 人工核 transcription ground truth(對齊 spec §7.2 G7;落地 `logs/sprint-b-b1-grade-ground-truth-review.filled.md` gitignored 約 7 KB)。Code Claude 對照 Pass 2 hybrid expected 自動 derive verdict ground truth(checkbox 套 ○/× → checked/unchecked post-fix normalize)。

**4 個第一級指標 final**:
- **轉錄準確度: 68/72 = 94.44%**(4 個 AI 讀錯;stu-2 Q1-3-a `15` vs 真實 `13` / stu-3 Q1-1-b `二` vs 真實 `三` / stu-3 Q4-1-c `2` vs 真實 `3` / stu-3 Q4-1-d `3` vs 真實 `2`)— Sonnet 4.6 vision 對相近字形(5/3、二/三、2/3)有 systematic confusion,Q4 sorting 連填易對調
- **批改準確度 baseline: 59/72 = 81.94%**(前 §1 寫的 27/72=37.5% 算錯 metric — 那是「code 判 correct 比率」非 spec §7.2「code 跟 ground truth 一致率」;已修正)— 13 mismatch = 11 Finding A false negative + 2 Finding E false positive
- **批改準確度 post-Finding-A-fix: 70/72 = 97.22%**(修 ○/× normalize 後;剩 2 個 false positive 排不掉)
- needs_human 率: 0/72 = 0%
- cost: NT$1.99/張

**Finding E 新增**(HIGH,從 ground truth 抽出):**False positive verdict** — stu-3 Q4 排序題 AI 把 `3` `2` 對調讀成 `2` `3`,**剛好** match expected `2` `3`,code 算 correct +10 pts,但學生實際寫錯。為何比 Finding A 更危險(spec §0.3 非對稱保守**深層**精神):**false negative** 學生會抱怨 → 暴露 / **false positive** 沒人發現 → 灌水永遠不被 audit。修法候選:Pass 4 prompt 對 ambiguous 字形優先 `student_raw=null` + flag `illegible` / Q4 sorting 特別提示 / G9 `transcription_notes` hedge 詞 validator。

**真實 baseline score**(vs code 自報):
- stu-1: 43 (=code 報) / stu-2: 23 (=code 報) / stu-3: **23**(code 報 33;**灌水 +10 pts** due to Finding E)
- 平均 baseline: **真實 29.7 vs code 自報 33.0** = **code 自欺 3.3 pts/學生**(對齊 SPRINT_B_B1_PROMPT_DRAFT.md §3.5 「防自欺」紀律 — 人工複核 sample 不是 nice-to-have 是必要)

**Doc update**:`docs/SPRINT_B_B1_GRADE_RESULTS.md` §1 metric 表修正 + §6 backlog 加 Finding E + §8 Ground Truth Findings 新節(8.1 4 個轉錄錯 / 8.2 13 mismatch 分類 / 8.3 Finding E 危險度 / 8.4 真實 baseline 對照);本檔 §10 §14 同步。Filled review markdown 落地 `logs/sprint-b-b1-grade-ground-truth-review.filled.md`(gitignored;72-row audit table + 統計表 + 4 個 AI 讀錯 detail)。

### 2026-06-04:Sprint B1-Grade Day 0(晚 2nd)— v0.3 spec review handoff doc 落地

對齊 v0.7.1 `SPRINT_B_DAY6_STATUS_REPORT.md` handoff pattern,寫 `docs/SPRINT_B_B1_GRADE_V0_3_HANDOFF.md` 488 行給 web Claude 用,內含:

- **§0 TL;DR**:Phase J 4 個指標 final + 6 finding + 7 forks 概覽
- **§1 Day 0 timeline**:v0.1 早 → v0.2 早 → Phase B-I 中 → Phase J 下午(含 pre-flight mismatch + hybrid + 3 success)→ ground truth 晚
- **§2 Code 架構**:5 server/lib + driver/smoke(gitignored)+ logs/ files
- **§3 Pass 4 schema 三套**:transcription / grading_result / flag store(15 keys)
- **§4 Phase J finding 完整**:4 個第一級指標 + 4 個 AI 轉錄錯 detail + 13 mismatch + 真實 vs 自報 baseline 對照表
- **§5 v0.3 候選改動 + 7 forks**(核心 web Claude 該拍):
  1. **§5.1 Finding A normalize**:(1a) 只加 ○/× / (1b) 大涵蓋 / (1c) 加上 ambiguous fallthrough 改 needs_human(Code Claude 建議)
  2. **§5.3 Finding E 修法**:(3a) prompt 整體紀律 / (3b) Q4 sorting 專屬 / (3c) G9 hedge keyword / 組合
  3. **§5.4 Finding G8 keyword 集 + retry/exit 1**
  4. **§5.5 AI 保守度**:prompt 紀律寬鬆度 + 是否加 confidence score
  5. **§5.6 Pass 2 remap helper**:(5a) auto / (5b) semi-auto(Code Claude 建議)/ (5c) manual
  6. **§5.7 metric formula wording** 修不歧義(對齊 教訓 4)
  7. **§5.8 Sprint C 樣本擴充順序**:先 v0.3 code → 擴 sample / 反過來
- **§6 其他 priority 待辦**(B2 / 5xx / 圖標記 / Sprint C 樣本不足)
- **§7 累積教訓 7 條**(從 v0.2 → v0.3 拉):人工核必要 / false positive > false negative / AI vision 字形混淆 / spec wording 歧義易誤算 / 雙閘門紀錄≠對齊 / gitignored 文件不入 commit 但 audit trail 必要 / cost 預估上限非下限
- **§8 不該做的邊界**(同 v0.2)
- **§9 給 web Claude 寫 v0.3 spec 的具體建議**(spec edit map / 該回答關鍵問題 / 寫作 pattern)
- **§10 引用**

User 拿這份貼給 web Claude → web Claude 拍 7 forks(+可能 lock-point 修)→ Code Claude integrate 改 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 → v0.3(對齊 v0.1 → v0.2 流程,不開新檔)。本檔 §10 同步加待辦。

### 2026-06-05:Sprint B1-Grade Day 1 — v0.3 spec 落地(web Claude 拍 7 forks + 1 lock-point 修)

web Claude 對 handoff doc review,拍 7 forks + 1 lock-point;Code Claude integrate 寫入 `docs/SPRINT_B_B1_GRADE_DRAFT.md` v0.2 → v0.3(同檔,~835 → ~1100 行)。

**7 forks 落地概覽**:

| Fork | 拍板 | spec 落地段 |
|---|---|---|
| F1 (Finding A normalize) | **1c**(最小 ○/× alias + ambiguous fallthrough 改 needs_human 不判 incorrect)| §5.1 #4 + compareCheckbox 改寫示意 |
| F2 (Finding E false positive) | **主修排序題結構性 needs_human(3b)** + 3a (prompt 整體紀律) + 3c (G9 hedge keyword validator) 三管齊下 | §0.3 v0.3 深層精神(false positive > false negative)+ §2.2 v0.3 保守度紀律(對 ambiguous 字形 → null + illegible 不 context disambiguate)+ §2.3 Step 1.5 G9 + Step 1.6 sorting sub_q 偵測 + cascade |
| F3 (Finding G8 偵測) | **tight keyword 集 + exit-not-retry + exit 帶解釋**(user 拍板原則「不要收『不是 / 版本』泛詞」— `不是` 拿掉(正常 AI 筆記也常出現「學生不是全部寫完」會誤觸),`版本` 收緊成 `不同版本`)| §4.1 G8 + §4.3 G8 kind + §4.2 `student_paper_mismatch_suspected` + §7.4 v0.3 mismatch case + tight `PASS4_MISMATCH_KEYWORDS` 集(6 詞:不符 / 不一致 / mismatch / 與 pos_list 描述 / 不同版本 / 不同回次)|
| F4 (AI 保守度) | **只做 4a(prompt 紀律)**,不引 confidence score | §2.2 v0.3 保守度紀律段 |
| F5 (Pass 2 remap helper) | **5b semi-auto + 兩 guard**:5b 機制 = code 用相似度找候選 → user 逐筆 CLI yes/no(不是 guard);Guard 1 = 語意 1:1 配對失敗 → 拒絕 remap(任一 sub_q/pos 對不上、配對 sub_q 內 pos 數不同、跨 big_q → fail);Guard 2 = hybrid 縫好仍要過人工核可 expected(per-remap CLI 確認結構 + Guard 2 核 expected 是兩件不同的核可);明確不做:相似度自動套用(只當「找候選」幫手不當權威) | §6.3 NEW `pass2-remap-helper.js` 設計 + 兩 guard + Guard 2 流程 |
| F6 (metric formula wording) | **set-builder formula 重定義四指標**:1. 轉錄準確度 = \|{pos: AI.student_raw == GT.real_raw}\| / \|Pos\|;2. 批改準確度 = \|{pos: code.verdict == GT.verdict}\| / \|Pos\|;3. needs_human 率 = \|{pos: code.verdict == 'needs_human'}\| / \|Pos\|;4. cost = Σ cost_TWD / \|Papers\| | §7.2 set-builder formula 四條 + 註(分母不扣 needs_human / FP + FN 分開報)|
| F7 (Sprint C 樣本順序) | **先 v0.3 code → 擴 sample**;s3 等 blueprint 穩 | §7.1 v0.3 caveat「其他樣本」段 + §9.3 Sprint C 擴充計畫 |

**Lock-point 修**:**§7.1 caveat 改「同一份 blueprint 文件過雙閘 + 承認 s2 是 hybrid」** — v0.1 caveat 沒明文要求兩閘門鎖在同一份 blueprint,實際 s2 是兩條不同 Pass 1 結構各自過一閘(v0.7 過 C1c / v0.5 過人工核),pos_id 對不上 → A2 hybrid 解決。v0.3 明文「同一份 blueprint 過兩閘」+ 承認 s2 v07-hybrid 還沒過 Guard 2 round 2 finalized(v05-final 是針對 v0.5 結構核可的,搬到 v0.7 結構雖 pos_id 對齊 + label 語意同,但 user 沒對「縫好的 hybrid expected 每個對嗎」第二次人工核)→ v0.3 Phase H 補上。

**v0.3 Phase plan §9.2 列 11 phase**(B-K):code 改(B-D)/ 共用 module(E)/ driver + helper script(F)/ smoke ≥ 215(G)/ s2 Guard 2 補(H)/ re-regression(I ~NT$6-9)/ doc(J-K)。預估累計 ~TWD 60-63 / 30-32% gate。

**v0.3 spec edit 範圍**:header / §0.3 / §2.2 / §2.3 / §3.2 / §4.1 / §4.2 / §4.3 / §5.1 / §6.3 / §7.1 / §7.2 / §7.4 / §8.6(NEW)/ §9.2 v0.3 Phase plan(NEW)/ §9.3 Sprint C 擴(NEW)/ footer。**不開新 spec doc**(對齊 v0.1 → v0.2 同檔精神)。等 user 拍進 Phase B 落地 code。

### 2026-06-05:Sprint B1-Grade Day 1 — v0.3 Phase H 完成(s2 v07-hybrid Guard 2 round 2 finalized)

對齊 v0.3 spec §7.1 caveat lock-point 修「同一份 blueprint 過雙閘 + 承認 s2 hybrid」+ §9.2 Phase H 排程,**user 對 s2 v07-hybrid Pass 2 24 個 expected 做 round 2 finalized 人工核可**(對齊 SPRINT_B_DAY3_RESULTS.md §10.2 Pass 2 v05-final round 1 finalized 流程)。

**Phase H 流程**:
1. Code Claude 用 `scripts/diagnostics/build_s2_guard2_review.mjs`(gitignored)生 `logs/sprint-b-b1-grade-s2-guard2-expected-review.md`(91 行,24 pos 分 4 大題 + 位置 notes + expected mode/value + Approve 欄)
2. User 對照 paper 問題 + 2025-11 月曆 facts(Q3 ○×)+ 排序 facts(Q4)逐 pos 確認 — 報告 **24/24 全核對正確**
3. Code Claude 用 `scripts/diagnostics/finalize_s2_guard2.mjs`(gitignored)做兩件事:
   - 寫 audit fields 到 `logs/sprint-b-b1-day3-pass2-output-paper-s2-blueprint.v07-hybrid.json` 的 `extraction_notes`:`guard2_review_finalized_at='2026-06-05'` / `guard2_review_summary={approved:24, rejected:0, unsure:0, status:'PASS'}` / `guard2_reviewer` / `guard2_evidence_files[]` / `guard2_method` / `double_gated_at='2026-06-05'` / `double_gated_evidence` / `double_gated_note`
   - 生 filled review markdown `logs/sprint-b-b1-grade-s2-guard2-expected-review.filled.md`(24 row 全 `o` + Summary 24/0/0 + Status ✅ PASS)

**24 expected 摘要**(填到 hybrid JSON 的 expected,user 全核可):
- Q1(昨天/明天日曆):Q1-1-a `6` / Q1-1-b `四` / Q1-3-a `14` / Q1-3-b `六`
- Q2(7月月曆):Q2-1-a `六` / Q2-1-b `4` / Q2-1-c `五` / Q2-2-a `31` / Q2-2-b `四` / Q2-3-a `6` / Q2-3-b `13` / Q2-3-c `20`
- Q3(11月○×):Q3-1 `checked` / Q3-2 `unchecked` / Q3-3 `checked` / Q3-4 `checked` / Q3-5 `unchecked` / Q3-6 `unchecked` / Q3-7 `unchecked` / Q3-8 `checked`
- Q4(生日排序):Q4-1-a `1` / Q4-1-b `4` / Q4-1-c `2` / Q4-1-d `3`

**s2 v07-hybrid 雙閘門正式完成**:
- **Gate 1 程式化**:`hasFullC1cEndorsement(Pass1 v0.7) = true`(Phase J pre-flight 已驗 2026-06-04)
- **Gate 2 人工**:Guard 2 round 2 finalized(本次 2026-06-05 user 24/24 核可)
- **進場 ready**:s2 正式進 v0.3 Phase I(re-regression w/ v0.3 code)— 不再需要 v0.1 caveat 的「approx 雙閘」說法

**Spec edit**:`docs/SPRINT_B_B1_GRADE_DRAFT.md` §7.1 「承認 s2 是 hybrid」段改寫 — 從「v0.3 Phase B+ 補 Guard 2」+「在 Guard 2 補完前 approx 雙閘」改為「✅ 2026-06-05 Phase H 補完」+「s2 v07-hybrid 雙閘門正式完成」+「任何 hybrid blueprint 進 Grading 前必須走 Guard 2 流程(s2 為先例)」。本檔 §10 Phase H ⏳ → ✅ 同步。

**v0.3 Phase B-G/I-K 進度狀態**:Phase H done;Phase B-G(code 改 + smoke)offline 可隨時跑;Phase I(re-regression)等 Phase B-G 完才進。

### 2026-06-05:Sprint B1-Grade Day 1 — v0.3 Phase B-D code 連改 + spec §2.3 isSorting 改純結構偵測

User 拍板「進 B-D 連改, 但 D 裡務必驗 isSorting 對 s2 Q4 真的會觸發, 建議改成不綁 per_unit_type 的純結構偵測; Phase I 跑完優先確認 Q4 假性正確已消除」。

**Spec edit**(`SPRINT_B_B1_GRADE_DRAFT.md` §2.3 Step 1.6 + §9.2 Phase I + §3.2 Finding B 重估):
- **§2.3 Step 1.6 改純結構 `isSorting`**:**不綁 `per_unit_type=='小題'`** — 因 Phase J Finding E 主威脅 s2 Q4 是 `per_unit_type='格'` 卻是 sorting 連填,若綁 '小題' s2 Q4 漏網,整個 Finding E 防護就空。改純結構:`type=='fill_blank' AND ≥3 pos AND every pos.kind=='number' AND every expected.mode=='exact' AND every expected.value is single-digit 1-9 AND { expected.value } as int set == { 1, 2, ..., N }`
- **§9.2 Phase I 加 3 條優先驗證項**:(1) `isSorting(s2 Q4-1)===true`(純結構偵測跨 `per_unit_type='格'`)/ (2) stu-3 Q4-1 報 `needs_human=4`(非 v0.2 `correct=4` 灌水 +10 pts)/ (3) Finding E 跨 stu false positive=0
- **§3.2 Finding B 重新評估為非 bug**:checkbox `points_awarded` 跟 `per_unit_type` 綁(`'格'` incorrect → 0;`'小題'` incorrect → null);Q3 checkbox 是 '小題' 故 null 正確,非 checkbox 特性;Phase J 觀察「checkbox null vs exact 0」是 per_unit_type 差異,非 mode 差異 — code 無需修

**Phase B**(`server/lib/pass4-grading-prompt.js`):
- bump `PASS4_PROMPT_VERSION` v0.1 → v0.2(v0.3 spec)
- 加【v0.3 保守度加強紀律】段:對視覺相近字形(數字 2/3、5/3 等;中文 二/三 等)優先 `student_raw=null + illegible` / 禁用 context disambiguate 推理(反例 stu-1 Q2-3-c「結合月曆判讀為 20」是違規)/ sorting 題型(整 sub_q 連填 1-9)特別提示「絕對不可以靠『另外幾格已經是 1/2/3 所以這格剩 4』的連填規律推理」/ G8/G9 預告(若 self_check_notes 含 mismatch 用詞或 transcription_notes 含 hedge,code 端會擋下)

**Phase C**(`server/lib/pass4-grading-validate.js`):
- 加 G8 student_paper_mismatch_suspected validator(在 G1 之前,過 alignment count 後跑):`findKeywordHit(self_check_notes, PASS4_MISMATCH_KEYWORDS)` 命中 → return `kind='student_paper_mismatch_suspected'` + message 帶觸發 keyword + self_check_notes 前 200 chars + 提示 driver exit 1 不 retry
- 加 `PASS4_MISMATCH_KEYWORDS`(6 詞,對齊 user 拍板「不要泛詞」):不符 / 不一致 / mismatch / 與 pos_list 描述 / 不同版本 / 不同回次
- 加 `PASS4_HEDGE_KEYWORDS`(7 詞):字跡 / 像 / 看起來 / 接近 / unclear / 不確定 / 推測
- 加 `findKeywordHit(text, keywordSet)` helper(case-insensitive,handle 中英混合)
- 擴 `PASS4_TRANSCRIPTION_FLAG_REASON_SET` 5→6(加 `student_paper_mismatch_suspected`)
- 擴 `PASS4_COMPARATOR_FLAG_REASON_SET` 7→9(加 `sorting_high_risk_swap` + `transcription_uncertain`)
- JSDoc kind 列舉加 `student_paper_mismatch_suspected`

**Phase D**(`server/lib/pass4-grader.js`):
- 加 `CHECKED_ALIASES`(8 個含 ○ / 〇)+ `UNCHECKED_ALIASES`(8 個含 × / ╳)
- `compareCheckbox` 改:ambiguous fallthrough 從 `matched='incorrect'` 改 `matched='needs_human' + reason='ambiguous_match'`(F1=1c)
- `gradePos` 加 v0.3 路徑:result.matched === 'needs_human' → 直接 return needs_human + flag(comparator_path='ambiguous_match')
- 新加 `isSorting(sub_q, expectedMap)` 純結構偵測函式(export 給 smoke + 用)
- 新加 `applyG9HedgeDetection(gradingPos, transcription)`(Step 1.5,Phase D F2 輔助 = G9)
- 新加 `applySortingCascade(gradingPos, blueprintMaps, expectedMap)`(Step 1.6,Phase D F2 主修)
- `gradeWithBlueprint` 改:Step 1 後插 Step 1.5 + Step 1.6 (Step 2 之前)
- bump `grader_version` v0.1 → v0.2

**驗證**:
- `node --check` 3 file syntax 全 OK
- `node scripts/diagnostics/smoke_sprint_b_b1.mjs` → **183/183 全綠**(testV4Constants size assertion 5→6 + 7→9 同步改 gitignored smoke)
- **isSorting verification per s2 sub_q**:Q1-1/Q1-3(2 pos,expected 含「六」「14」中文/多位數 → false ✓)/ Q2-1/Q2-2/Q2-3(3 pos 但 expected 含「六」「31」「13」「20」非 single-digit 1-9 → false ✓)/ Q3-*(type=circle_choice → false ✓)/ **`Q4-1 (per_unit_type='格', 4 pos, kind=number, expected=[1,4,2,3]) → true ✓`**(對齊 user 拍板,純結構偵測跨 `per_unit_type='格'` 觸發,Finding E 防護到位)

**v0.3 Phase 進度**:A(spec)✅ / B(prompt)✅ / C(validate)✅ / D(grader)✅ / H(s2 Guard 2)✅;⏳ E(helper)/ F(driver)/ G(smoke 補 v0.3 cases)/ I(re-regression)/ J-K(doc)

#### 2026-06-05 user 拍板紀錄:Step 1.6 sorting cascade 採條件式 vs 無條件

**決定**:v0.3 Step 1.6 採**條件式 cascade**(該 sub_q 內任一 pos 已 needs_human 才觸發),**不採無條件 cascade**(任何 sorting sub_q 一律 needs_human)。

**理由**:**保留自動化** — 全乾淨無 hedge 的 sorting 題仍可自動判;若一律 needs_human,sorting 題自動化死光。

**已知殘縫**(Finding E 真正威脅 case 還沒關):條件式 cascade 對「**AI 自信誤讀且 transcription_notes 完全沒標不確定**」case **無效** — 這正是 Phase J Finding E 的原始情境(stu-3 Q4-1-c/d AI 把 `3` `2` 對調讀成 `2` `3`,信心十足、沒寫任何 hedge keyword)。**目前緩解靠 §2.2 Phase B prompt 紀律**:誘發 AI 對相近字形主動 `student_raw=null + illegible`(觸發 Step 1.5 G9 / Step 1.6 cascade),**但 prompt 對「自信的錯」有天花板** — 若 AI 認為自己讀對,根本不會寫 hedge keyword,prompt 就攔不到。

**因此**:Finding E v0.3 狀態 = **「緩解」**(prompt 紀律 + 條件式 cascade)**而非「關閉」**;confident-misread-無-flag 殘缝為已知,fallback 退路記在 §10 backlog 「Sorting cascade 退路」項。

**退路**(資料證實殘縫成真時可隨時部署,詳 §10):
- (a) 排序題 sub_q 一律 needs_human(最簡 / 最安全 / 殺自動化)
- (b) 排序題任一格判 correct → 整 sub_q needs_human(較聰明 — 只攔自信誤讀的高風險組,放行明顯錯的)
- 更遠期:二次獨立讀取交叉比對讓部分排序題安全自動化

**重新評估時機**(詳 §10):(1) Sprint C 擴 sample 觀察 / (2) 任何時候再現 1 次 confident-misread 假性正確 → 直接無條件 cascade / (3) Phase I 單次重跑「讀對」不算證據(API 非決定性)。

### 2026-06-05:Sprint B1-Grade Day 1 — v0.3 Phase E-G 連改(helper + driver + smoke +56 cases)

User 拍板「進 Phase E-G 連改」(B-D 完成後 offline 0 cost 可一起做)。

**Phase E**(`server/lib/pass2-remap-helper.js` NEW):F5 = 5b semi-auto + 兩 guard 落地。
- `buildHybridPass2Candidate(p1, p2)`:用 label similarity 找候選(中文標點/空白去除後 Jaccard 字元集相似度)+ Guard 1 語意 1:1 配對失敗 → blockers(類型:`missing_big_q` / `pos_count_mismatch` / `unpaired_sub_q`)+ 跨 big_q 配對被 Guard 1 涵蓋禁止;**只回 candidates,絕不 auto apply**
- `applyRemaps(p2, approvedRemaps, audit)`:deep clone p2 + 套 approved pos_id 改名 + 寫 audit note 含 `guard1_status: 'PASSED'` + `guard2_required: 'YES — hybrid 縫好仍需 user 對每個 expected 人工核可'`;原 p2 不被修改
- 對 s2 真實數據驗證:p1 v0.7 + p2 v05-final → 24/24 對齊 + 0 blockers + 2 cross_subq remaps(Q1-2-a/b → Q1-3-a/b 明天 panel,similarity=1.00)

**Phase F**(driver G8 exit-with-context + `build_hybrid_pass2.mjs` NEW):
- `server/index.js` `runWithRetry` (line 1481-1482):加 G8 `student_paper_mismatch_suspected` 進 no-retry list(避免 retry 浪費 NT$3-6;對齊 spec v0.3 §4.3 + §7.4)
- `scripts/diagnostics/run_sprint_b_b1_day3.mjs` `runGrade`(gitignored):偵測 `result.attempts[].validation.kind === 'student_paper_mismatch_suspected'` → 印 banner 含 self_check_notes 摘錄 + 觸發 keyword + 4 條 user action hint(對齊 Phase J pre-flight mismatch 故事 paper-38 浪費 TWD 3.06 為先例)+ 寫 `*-G8-MISMATCH.json` audit + exit 1
- `scripts/diagnostics/build_hybrid_pass2.mjs` NEW gitignored:一次性 CLI,用 helper + `readline.question` 對每個 proposed remap 逐筆 y/N 確認 + `--auto-approve-all` 給 CI 用 + 結尾 Guard 2 reminder + 指向 s2 為 evidence 先例;Guard 1 blocker → exit 1 列 blocker 內容;Guard 2 不可繞過

**Phase G**(`scripts/diagnostics/smoke_sprint_b_b1.mjs` 加 `testV03` +56 cases):
- v0.3 keyword sets sanity(6 詞 MISMATCH + 7 詞 HEDGE + `findKeywordHit` Chinese/English/case-insensitive/edge)
- G8 validator(6 個 mismatch keyword positive + 2 negative + edge,**特別驗「不是」被拍板拿掉**)
- compareCheckbox v0.3(○ / 〇 → checked / × / ╳ → unchecked,ambiguous fallthrough → needs_human comparator_path=ambiguous_match)
- G9 hedge detection 中英混合 case-insensitive(positive 中英 + negative + null edge)
- isSorting positive(4 pos 連填 1-4 / 3 pos 連填 1-3)+ negative(2 pos 太少 / expected 非連續 1,3,5 / type=circle_choice / kind=string)
- sorting cascade 條件式驗證(positive G9 → 整 sub_q cascade + comparator_path=sorting_high_risk_swap 覆蓋 G9 transcription_uncertain / **negative 全清晰無 hedge → 不 cascade(條件式精神)**⚠️ 並 inline 註明殘縫對齊 §2.3 caveat / 非 sorting + G9 → 只該 pos needs_human 其他不動)
- pass2-remap-helper buildHybridPass2Candidate(happy 完全對齊 / s2-mock cross-subq / 3 個 blocker case:pos_count_mismatch / missing_big_q / unpaired_sub_q)+ applyRemaps audit + Guard 2 reminder
- labelSimilarity / normalizeLabel helper sanity

**驗證**:`node --check` 4 file syntax 全 OK(server/index.js + pass2-remap-helper.js + run_sprint_b_b1_day3.mjs + build_hybrid_pass2.mjs)+ smoke 從 183 → **239/239 全綠**(超過 215 目標,Phase G 加 +56)+ `build_hybrid_pass2.mjs` 跑 s2 case auto-approve 全綠(0 blockers,2 cross-subq remaps Q1-2-a/b → Q1-3-a/b sim=1.0,Guard 2 reminder 印出)。

**v0.3 Phase 進度更新**:A(spec)/B(prompt)/C(validate)/D(grader)/E(helper)/F(driver)/G(smoke)/H(s2 Guard 2)全部 ✅;⏳ I(re-regression 觀察 Q4 行為不宣稱關閉,~NT$6-9)/ J(GRADE_RESULTS_V03.md)/ K(本檔 同步)

### 2026-06-05:Sprint B1-Grade Day 1 — v0.3 Phase I 跑 + Phase J doc + Phase K 完成 (v0.3 全 phase A-K ✅)

Phase I 跑 s2 paper × 3 stu w/ v0.3 code(用新 student_id `s2-stu-N-v03` 避免覆蓋 Phase J audit);Phase J 寫 `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md`;Phase K 同步本檔。

**4 個第一級指標(預估;轉錄 / 批改準確度待 user 人工核 ground truth)**:
- **轉錄準確度**:待人工核(v0.3 多了 AI 主動 illegible case,分子計算邏輯需 user 拍板)
- **批改準確度 baseline**:待人工核(需重算 ground truth verdict 因 needs_human 增加)
- **needs_human 率**:**8/72 = 11.1%**(v0.2 0% → v0.3 11.1%,spec 預期 15-20% 在底;觸發來源:F4 illegible × 4 + sorting cascade × 4)
- **Cost**:**NT$2.19/張**(stu-1=2.15 + stu-2=2.11 + stu-3=2.31 = NT$6.57 / 3;v0.3 input_tokens 從 7441 → 8621 多 16% 因 prompt 加 F4 保守度紀律段;預估 NT$3-6 在底)
- **累計**:TWD 53.53(v0.2) + 6.57(v0.3 Phase I) = **TWD 60.10 / NT$200 = 30.05% gate**(對齊 spec §7.1 預估 27-32% 完美收尾在底)

**v0.3 vs v0.2 跨學生 baseline 對比**:
- stu-1:43 → 60(+17);Q3 +20 (F1=1c 救 4 false neg) + Q2-3-c -3 (F4 illegible)
- stu-2:23 → 40(+17);同 stu-1 模式
- stu-3:33 → 28(-5);Q3 +15 + Q2-3-b/c -6 (F4) + **Q4 -20(sorting cascade!)**
- 平均:33.0 → 42.7;**v0.2 平均含 stu-3 Finding E 灌水 +10 false positive**(GRADE_RESULTS.md §8.4),v0.3 平均不再含此灌水

**三層改善實證(對齊 GRADE_RESULTS.md §8.2 預測 1:1)**:
1. **F1=1c**:Q3 跨 3 stu 救 11 false negative(stu-1 Q3-3/4/5/6 + stu-2 Q3-2/3/4/6 + stu-3 Q3-1/6/8)— deterministic 修法,**徹底解決 ○/× checkbox normalize gap**
2. **F4 prompt 紀律(對視覺相近字形 → null + illegible 不 context disambiguate)**:Q2-3-c cross-stu 3 次穩定 hit + stu-3 Q2-3-b 新 hit;**AI 行為改變**從 v0.2「字跡看起來像 70 但結合月曆判讀為 20」(違反 §0.3 context 推理)→ v0.3「字跡疑似 19/20 視覺上無法 100% 確定,不以 context 推理,標 illegible」
3. **Step 1.6 sorting cascade(條件式)**:stu-3 Q4 因 Q4-1-c AI 自報 illegible 旁路 3 → cascade 觸發 → 整 Q4 sub_q 4 needs_human;Q4 從 v0.2 (4c × 5 = 20 含 Finding E 2 false positive 灌水 +10) → v0.3 (0c + 4nh = 0)

**⚠️ Finding E 殘縫**(對齊 spec §2.3 caveat + user 2026-06-05 拍板「不宣稱關閉」):
- **stu-3 Q4 cascade 觸發 ≠ 殘縫關閉**:這次 AI 守紀律標 illegible(可能 prompt 紀律 + 隨機性 + API 非決定性多重因素);**不是 cascade 解決了 confident-misread**;若下次 AI 自信對調讀「2/3」沒寫 illegible(原 Phase J case),cascade 仍不會觸發,灌水仍會發生
- **stu-2 Q1-3-a 顯露殘縫**:AI v0.2 + v0.3 都自信讀 `15`(ground truth 真實 = `13`),沒寫 hedge 沒 illegible flag;v0.3 prompt 紀律對「自信錯」有天花板;偶然沒造成 false positive(expected=14, AI=15 / real=13 都不是 14 → verdict 都是 incorrect)— 但 transcription 錯仍在,是 confident-misread 殘縫的直接證據
- **API 非決定性 ≠ 確定性修法**:單次「讀對」不算殘縫關閉;對齊 user 2026-06-05 拍板(3)「Phase I 單次重跑「讀對」不算證據」

**結論**:Finding E v0.3 狀態 = **「緩解」**(prompt 紀律 + 條件式 cascade)**非「關閉」**;**F1=1c 是徹底修了**(deterministic;false negative 全消);F4 + cascade 是 layered defense 但對「自信錯」有天花板。**退路(無條件 cascade)+ 重評時機(再現 1 次 confident-misread 假性正確即觸發)**已記 §10「Sorting cascade 退路」項。

**Phase J doc**:`docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` 落地(11 sections,~260 行)— 對齊 GRADE_RESULTS.md pattern + 加 v0.3 vs v0.2 對比 + §2.3 caveat 誠實版 + 退路 + 重評時機 + v0.4 backlog(無條件 cascade fallback / 二次獨立讀取 / Pass 4 prompt explicit hint / G9 keyword 集擴 / Pass 2 helper Guard 2 SOP for Sprint C)。

**v0.3 全 phase A-K 全綠** ✅:A(spec)/B(prompt v0.2)/C(validate G8)/D(grader Step 1.5/1.6 + isSorting)/E(pass2-remap-helper)/F(driver G8 banner + build_hybrid_pass2.mjs)/G(smoke 239/239)/H(s2 Guard 2)/I(re-regression n=3)/J(results doc)/K(本檔同步)。v0.4 留 user 觀察 ground truth 真實率 + 殘缝再現次數後拍板。

**下一步候選**(v0.3 spec scope 已關):
- **User transcription / verdict ground truth review**(Phase J pattern)→ 真實 4 個第一級指標
- **Sprint C 樣本擴充**(spec §9.3):先 paper-38 / s3 跑 `build_hybrid_pass2.mjs` + Guard 2 → 再 Phase I-style regression
- **Web Claude v0.4 spec review**:等 user 觀察殘缝再現次數後拍板無條件 cascade fallback 觸發

### 2026-06-06:Sprint B1-Grade Day 2 — v0.3 transcription ground truth review + user 拍板紀律維持 + NEW product feature surface

User 對 v0.3 Phase I 72 pos transcription 人工核(對齊 Phase J pattern)。Code Claude 生 `logs/sprint-b-b1-grade-ground-truth-review-v03.md`(9.3 KB,72 row + AI flag 欄)6 個 AI 主動 null+illegible case 待 user 判紀律對不對。

**User 拍板 2026-06-06**:6 個 illegible 全 `o`(AI 守紀律對),原文:
> 「我可以理解 AI 判 illegible 因為書寫確實對人類來說都是潦草的,人類通常會默默接受這書寫不標準的數字繼續判斷。AI 能夠自動找出來再次確認是好的狀態,已經接近人類的辨識度。這次判讀的猜測都接近實際狀態。」

+ 補拍:**「我覺得目前的紀律嚴謹是好的,應該保留」**(明文不放寬 F4 / G9 / sorting cascade)

**4 個第一級指標 final**(對齊 spec §7.2 set-builder formula):
- **轉錄準確度**:**70/72 = 97.22%**(+2.78% vs v0.2 final 94.44%)— 6 illegible 全 o + 22 stu-2 + 19 stu-3 + 24 stu-1 非 illegible matches Phase J v0.2 ground truth;**2 個 x** 仍是 stu-2 Q1-3-a(AI=15 real=13 confident-misread 殘縫直接證據)+ stu-3 Q1-1-b(AI=二 real=三)— 對齊 §2.3 caveat「prompt 對自信錯有天花板」
- **批改準確度 baseline**:**64/72 = 88.89%**(+6.95% vs v0.2 final 81.94%);8 個 mismatch 全是「code=needs_human, GT=correct/incorrect」(過度保守 trade,**0 false positive, 0 false negative, 8 over-conservative**)— 完全對齊 spec §0.3 v0.3 「false positive > false negative > over-conservative 危險度順序」深層精神;v0.3 用 8 過度保守 trade 掉 v0.2 的 2 灌水 + 11 誤殺
- **needs_human 率**:**8/72 = 11.1%**(v0.2 0% → v0.3 11.1%,spec 預期 15-20% 在底)
- **Cost**:NT$2.19/張 / 累計 TWD 60.10 / **30.05% gate**(spec §7.1 預估 27-32% 完美收尾)

**🆕 NEW Product feature 候選 surface**(2026-06-06 user):**「illegible → 學生重寫 workflow」** — 把 v0.3 F4 + Step 1.5/1.6 警覺度從「批改副作用」轉成「教學工具」:
- 學生寫不工整 → AI flag illegible → 系統發通知「字跡不清楚,請重寫第 X 題」
- **安親班 / 家長受益**:強迫學生養成工整書寫(教學價值)
- **系統受益**:減少人工複核 needs_human 負擔
- **比 v0.4 「放寬 F4」優越**:保留 strict + 加 UX layer(對齊 user 拍板「紀律嚴謹應保留」)
- B2 上線時做(v0.4 backlog §9.1)

**Doc update**:
- `docs/SPRINT_B_B1_GRADE_RESULTS_V03.md` §1 metric 表填 final 數字 + 加 user 拍板 box;§9.1 NEW product feature 段;§9.2「維持 v0.3 strict」紀律明文(對齊 user 2026-06-06);§10 Next Steps transcription review ✅;footer amend
- 本檔 §10 優先 8 v0.3 Phase J 加 amend 條目 + §14 本條目

**v0.3 結論**:phase A-K 全綠 + user 認可紀律嚴謹維持 + NEW workflow 候選;**Finding E 緩解狀態維持「緩解非關閉」**(對齊 §2.3 caveat);殘縫嚴重時才動退路(對齊本檔 §10 「Sorting cascade 退路」+ 「Sorting cascade 重新評估觸發」項)。

**下一步**(等 user 拍):
- Sprint C 樣本擴充(paper-38 / s3 hybrid + Guard 2 + regression)
- Web Claude v0.4 spec review(等再現 1 次 confident-misread 假性正確後 — **不預設拍板**)
- B2 工作流落地時加 NEW「illegible → 學生重寫」feature

### 2026-06-08~09:Sprint C Day 1+ — paper-38 雙閘門 round 2 finalized(v07-hybrid 0 API cost 完成)

Sprint B 收尾後接 Sprint C C1-a 主線:paper-38 blueprint 雙閘門完成(對齊 SPRINT_C_KICKOFF.md §3.1 第 1 條)。

**Day 1 pre-flight 回報**(2026-06-08):git 28 commit 未 push origin/main(backup branch 同步,tag v1-sprintb-done 在 23301e2)/ PROJECT_HISTORY 本機含 §10 §14 / production validator v1 未變(技術債 #1)/ migration 009 已 apply 不重跑 / paper-38 Pass 1 v0.7 在 logs 33 pos / Pass 2 不存在 → 進 C1-a 第一步 / s3 標答仍未尋獲(只擋 C1-b)/ smoke 239/239 全綠。

**paper-38 hand-remap chain**(0 API cost,對齊 SPRINT_B_DAY3_RESULTS §4「人工修正落地 JSON 不重跑 API」pattern):
1. **Pass 1 v0.7 Q1-2-d phantom 刪**:label 4 括號(月/日/星期/星期符號)AI 過度拆 4 pos,實際標答只 3 答案(3月12日三)→ user 對標答 jpg 拍板刪;30→29 pos
2. **Q2-1-circle 兩邊補**:Q2 月曆「圈 4 個星期四」AI silent drop(註「圈選不另設 pos」)→ user 拍板補,Pass 1 + Pass 2 各加 1 sub_q (Q2-1-circle) × 4 pos (3/10/17/24),type=`unknown`(對齊 spec §1.2 image_marking_out_of_scope,Pass 4 grader 旁路標 `verdict=needs_human`,但 expected 仍核可 audit 用);29→33 pos
3. **Q4 v0.5 → v0.7 remap**:Pass 1 v0.7 拆 5 sub_q × 1 pos / Pass 2 v0.5 全掛 Q4-1 × 5 pos → `build_hybrid_pass2.mjs` helper Guard 1 拒(`pos_count_mismatch` + `unpaired_sub_q`,語意 1:1 配對失敗)→ user 拍板手動 remap 保留 1:1 人對排名(筱珊=2 / 佳佳=4 / 文中=5 / 宇泰=1 / 玉琳=3)
4. **`pass2-remap-helper.js` re-run**:hand-remap 後 0 blockers + 2 cross-subq remap auto-approve → 寫 v07-hybrid + Guard 2 reminder

**雙閘門完成**(對齊 spec v0.3 §7.1 caveat):
- **Gate 1 程式化**:`hasFullC1cEndorsement` 從 false(30 pos)→ false(29 pos)→ **true**(33 pos);scoring Q1:6×3=18 / Q2:13×3=39 / Q3:9×2=18 / Q4:5×5=25 / 合計 100 ✓ 每 big_q 主動 scoring 覆蓋 + 加總=100
- **Gate 2 人工核可**:33/33 全 `o` round 2 finalized(2026-06-09T14:44:38+08:00 by user bbhsunbox@gmail.com),`extraction_notes.guard2_*` 4 audit 欄寫到 v07-hybrid + default-name `pass2-output.json` 兩檔(audit chain 完整性)

**Audit chain 4 backup 全在 logs/**(gitignored):`pre-q12d-fix.json`(Pass 1 raw 30 pos)/ `pre-q21-circle-fix.json`(Pass 1 後 29 pos / Pass 2 raw 29 pos)/ `pre-q4-remap-fix.json`(Pass 2 後 Q2-1-circle 補完 / 33 pos)

**檔案**(logs/ 全 gitignored;`scripts/diagnostics/build_paper38_guard2_review.mjs` 為 NEW builder gitignored):
- `logs/sprint-b-b1-day3-pass1-output-paper-38-blueprint.json`(Pass 1 v0.7 修正後 33 pos)
- `logs/sprint-b-b1-day3-pass2-output-paper-38-blueprint.v07-hybrid.json`(Pass 2 v07-hybrid + 9 extraction_notes keys)
- `logs/sprint-b-b1-day3-pass2-output.json`(default-name + 8 extraction_notes keys)
- `logs/sprint-b-b1-grade-paper-38-guard2-expected-review-finalized.md`(33 row + FINALIZED 戳)

**下一步**:Phase J grade paper-38 4 學生卷(Pass 4 + Pass 5,~NT$8-12 + ~10-15 分鐘人工 ground truth),等 user 拍。

**0 push origin/main**(對齊 SPRINT_C_KICKOFF §1.3 + Sprint B closure §9.2);本輪 commit 在 backup branch。

### 2026-06-09:Sprint C Day 1+ — paper-38 4 學生 Phase J + GT review + 4 指標彙整(C1-a partial pass)

接 2026-06-08~09 paper-38 雙閘門 finalize,跑 Phase J 4 學生 + user GT review + Sprint C C1-a 收尾條件對齊度評估。

**Phase J grade 4 卷**(TWD 10.27 累計 TWD 70.37 / 35.2% gate,對齊 KICKOFF §4 預估):
- stu-1 79/100 / stu-2 35/100 / stu-3 58/100 / stu-4 48/100;avg 55.0
- 全 4 卷 single attempt 通過 transcription validate + Q2-1-circle 全 image_marking 旁路 ✓ + cascade 觸發如預期
- driver `run_sprint_b_b1_day3.mjs` 已內建 paper-38 mode 不需 code 改

**user GT review process**(2026-06-09):第一輪 markdown 132 row 太累 → user 要求 UI → 起 `scripts/diagnostics/serve_paper38_gt_review.mjs` localhost:3001 + 圖片 serve;v2 改「不填 = AI 對齊」effective rule(85 → 4 pending row);user 重填 pending 0,FE 3 / 塗改 1(loose)/ noise 3 / stu_err 33 / clean 76 / img_bypass 16。

**FE 嚴格定義對齊**(2026-06-09 user 提問):FE = AI 讀錯 + 沒 flag + 三層 defense 失守。strict 屬 FE 3 次(stu-1 Q1-2-a/b + stu-4 Q2-3-a),全 false negative。

**🆕 NEW failure mode「塗改殘跡 → AI illegible」**:user surface「未來常見」。strict 3 次(stu-2 Q2-2-b + stu-3/4 Q2-3-c)。stu-4 Q2-3-c AI 自己「無法排除擦改可能」超出 spec audit 預期。落地併入既有 v0.4 illegible→重寫 feature(memory `project_b1grade_v04_workflow_feature.md`),B2 上線時做。

**4 指標 final strict**(對齊 spec §7.2):轉錄 97.35%(s2 97.22%,+0.13)/ 批改 baseline 90.52%(s2 88.89%,+1.63)/ needs_human 18.18%(含 img_bypass 16,扣後 5.17%)/ cost TWD 2.57/卷(s2 NT$2.19,+17%)。

**KICKOFF §3.1 對齊度**:4/6 ✅ + 2/6 partial + 1/6 不嚴格觸發。批改 90.52% < 98% 目標 → **C1-a partial pass**。§3.4 失敗 trigger **不**啟動(miss 集中在已知 + 已 surface mode)。

**FE 累計 evidence 5 次**:v0.2 1 嚴格觸發(s2 stu-3 假性正確)+ v0.3 Phase J 1 間接 + Sprint C 3 次再現(全 false negative,**不嚴格觸發** §10 #19-2)。

**Doc**:`docs/SPRINT_C_DAY1_RESULTS.md` 288 行 11 sections;本檔 §14;SPRINT_C_KICKOFF §0.3。

**0 push origin/main**;本輪 commit 在 backup branch。

### 2026-06-09(後續):Sprint C v0.4 Backlog 起草 — 5 候選整理 + NEW workflow sketch

接 Sprint C Day 1+ Results commit 97a3c52,user 拍 iv → A 寫 v0.4 backlog doc 整理候選。

**`docs/SPRINT_C_V04_BACKLOG.md`(143 行)內容**:
- 5 候選彙整表 + 嚴格觸發條件 + Sprint C 累計 evidence
- 候選 1/2/3/5 全 **不寫**(觸發條件未滿足 / 違 user 2026-06-06 紀律維持原則)
- **候選 4 NEW workflow feature「illegible → 學生重寫」+ 塗改殘跡 設計 sketch**:概念定位 + AI side 觸發條件 + 系統流程 + 5 落地組件(通知 / 重拍 / dashboard / re-grade API / DB schema)+ 不在 sketch 範圍清單 + 跟 Sprint C 5 個 failure mode 對齊度(4/5 cover,FE 是盲點)
- N 值待定清單(候選 2 / 3 待 SPRINT_C_CLOSURE 前 user 拍)
- 觸發條件監控清單(s3 / 第 5 paper 樣本擴充時觀察)

**關鍵 insight**:workflow feature 覆蓋 5 個 failure mode 中 4 個,**FE confident-misread 是盲點**(AI 沒 flag 就不會觸發 workflow)→ 候選 1/2 仍需保留 backlog,**不是 workflow 完全取代**。

**動 v0.4 spec 主文檔的條件**(不滿足前不開):
- 候選 1:再現 1 次嚴格「假性正確」
- 候選 2:累計 N 次 FE(N 待 SPRINT_C_CLOSURE 拍)
- 候選 3:累計 N 次 noise cluster(N 待拍)
- 候選 4:B2 工作流啟動時
- 候選 5:跟候選 3 連動

**0 push origin/main**;本檔加 1 條 reference。

### 2026-06-11:Sprint C C1-a 收尾(partial pass,§3.1 4/6;里程碑 2026-06-09)— paper-38 × 4 學生規模化驗證(轉錄 97.35% / 批改 90.52% / nh 18.18% / TWD 2.57/卷);NEW failure mode 塗改殘跡 surface;case-4 假性正確經人工對圖這 4 卷關閉(不可規模化,scale 靠 v0.4/B2);±20% 待 5th paper。詳 docs/SPRINT_C_CLOSURE.md。cost 累計 35.2% gate。

### 2026-06-12:Sprint C C1-b s3 (第40回) — paper-s3 雙閘門 round 2 finalized(v071-fallback + Pass 2 + Guard 1/2 全完成)

接 Sprint C v0.4 backlog,Phase J 之後接 C1-b s3。前置:s3 SA 原 §0.1 標未尋獲,user 2026-06-12 拍 = `Downloads/20260601_095205.jpg`(第40回 SA)。

**5 個 step**:
1. SA verify:Q1 13 pos + Q2 17 pos(含 column header (三)(六) 2 + body 15)+ Q3 11 pos = 41 ✓ 跟 Pass 1 結構 match
2. v0.7.1 fallback 落地(0 cost from v0.7-phase7 raw):**端到端第一次自然 fail case 驗證落地**(對齊 §10 優先 7);C1b canonicalize 觸發(AI 自報 totals 3/15/42 vs leaf 3/12/41)
3. Pass 2(SA=095205.jpg):TWD 3.41,1 attempt success,covered=41 missing=0 matches=true,C7b canonicalize 觸發
4. build_hybrid Guard 1 **PASS**(blocker=0,41↔41 1:1 對齊不需 remap,因 Pass 2 用 v071-fallback Pass 1 結構直接跑)
5. Guard 2 41/41 全 `o` round 2 finalized(2026-06-12T10:07:14+08:00 by user)

**雙閘門完成**:Gate 1 `hasFullC1cEndorsement=true`(41 pos / Q1:39+Q2:17+Q3:44=100)+ Gate 2 manual approval pass;`extraction_notes.guard2_*` 4 audit 欄寫到 v07-hybrid + default-name pass2.json 兩檔(audit chain 完整性)。

**檔案**(全 gitignored):`logs/sprint-b-b1-day3-pass1-output-paper-s3-blueprint.v071-fallback.json` / `logs/sprint-b-b1-day3-pass2-output-paper-s3-blueprint.json` / `logs/sprint-b-b1-day3-pass2-output-paper-s3-blueprint.v07-hybrid.json` / `logs/sprint-b-b1-grade-paper-s3-guard2-expected-review-finalized.md` / `scripts/diagnostics/apply_s3_pass1_v071_fallback.mjs` / `scripts/diagnostics/build_s3_guard2_review.mjs`。

**cost**:s3 Pass 2 TWD 3.41 → Sprint C 累計 **TWD 73.78 / 36.9% gate**(預估 32-38% 完美收尾)。

**Sample 進展**:s2 + paper-38 = 2 份 → **s2 + paper-38 + s3 (第40回) = 3 份**(對齊 SPRINT_C_DAY1_RESULTS §8 限制 1 N 從 2→3;學生 sample 仍 7 卷未變)。本輪是 KICKOFF §1.1 C1-b 設計第一段「blueprint 雙閘門完成」;第二段(grading)等 s3 學生卷才接。

**🆕 NEW naming convention surface**(user 2026-06-12):「未來代號跟實際物件對齊」(`sa40` / `es40` / `stu1-p40`);既有 s2/s3/paper-38 不回頭改(rename 風險);memory `feedback_naming_convention_physical_object.md`。

**0 push origin/main**;本輪 commit 在 backup/sprint-c-c1b-s3-2026-06-12 branch。

### 2026-06-12:雙軌決策 ＋ NT$600 週閘門核准 ＋ 配分(Pass 3)落地開工

**使用者拍板**：

1. **術語標準化**：建立 `docs/GLOSSARY.md`，定義 Pass 1=拆格 / Pass 2=填答 / Pass 3=配分，澄清「一份藍圖三趟疊加」非兩份物件。
2. **參數修正**：每科每學期回數更新為 **48-50 回**（取代 SCALING_NOTES §1.1 的 20-30 回），115上 採購總量因此更新為 **864-900 份藍圖**；「48-50 回是否含測驗卷」為待確認假設。
3. **雙軌決策**：
   - **軌道一（本週）**：拆格＋填答＋配分（Pass 3）＋人工複核，目標 30-50 份，材料用手邊既有 114下 評量卷
   - **軌道二（延後至七月，延後非取消）**：學生樣本擴量、批改準確度收斂（現況 90.5%）、case-4 圍堵、第五份 paper、C1-b s3
4. **NT$600 週閘門**：週總額 NT$600，每消耗 NT$100 回報，單筆 > NT$50 先報再跑，觸頂硬停，週末回落 NT$200/session。
5. **配分（Pass 3）落地開工**：`server/lib/pass3-prompt.js`（prompt 落地）＋ `server/lib/pass3-validate.js`（sum_check 後處理 ＋ pos_count_vs_points_mismatch 驗證）新建完成，smoke 4 case 全綠。
6. **藍圖資產盤點**：完整藍圖 2 份（s2、paper-38；Pass 1+2 雙閘門通過，Pass 3 待跑）；s3 卡填答（標答未尋獲）。

**指向文件**：`docs/GLOSSARY.md`（術語）、`docs/TEMPLATE_SPRINT_PLAN.md`（雙軌決策 ＋ 閘門 ＋ 時序 ＋ 115上到貨 ＋ 藍圖盤點附錄）

### 2026-06-15：grading-prompt.js 禁區檔回溯例外

另一台於 6be786c 改了 server/lib/grading-prompt.js 的 parseGradingResponse（新增 13 行：括號計數抓 JSON 結尾、忽略後面多餘文字），純 parser 容錯，未動 prompt/schema/批改邊輯，批改準確率不受影響。經審視後保留、回溯認可；禁區紀律於多人開發期（CLAUDE.md 生效後）需嚴格執行。

### 2026-06-18:軌道一 R01-R13 mid-batch review pattern 分析(31% sample;Pass 1/2/3 prompt v2 三方向 surface)

接 2026-06-12 §14 雙軌決策軌道一(拆格+填答+配分+人工複核 30-50 份目標),user 完成 R01-R13 人工審核(13/42 = 31% sample),Code Claude 跑 mid-batch 輕量 pattern 分析(read-only,0 API cost,不動 prompt)。

**現況**(本機):
- R01-R13 共 115 errors(平均 8.8/回;R06 全乾淨 / R11=24 峰值 / R05=19 次峰 / R01=1 baseline)
- Pass 分布:Pass 1 = 18 / **Pass 2 = 67(58% 主戰場)**/ Pass 3 = 30
- 42 回 batch + 審核 UI 已完整在本機 + origin/main(commit `334d4eb` 含 timer + Pass1/2/3 顯示框 + `config.json` fallback)
- 13 個 `_review.json` 仍 untracked(等審完 42 或分批 push,user 拍)

**三條 Prompt v2 候選**(對齊本檔 §10 新增優先 9):
1. **TR1-v2-A Pass 2 視覺計數 + 非文字答案題型**(R02/R10/R13 evidence):圈選方格 / 塗黑方塊 / 連連看 — 純 OCR 抓不到。4x「AI應該要想辦法去計算學生圈選的方塊數量」+ 4x「連連看的答案應該用數字標示」
2. **TR1-v2-B Pass 3 配分推算公式**(R03/R05/R07/R12 evidence):目前只取小題總分,沒用「`points_per_unit × answer_position_count`」推算每格分數。4x「這裡有4格,應該是12分」+ 6x「這一題有一格,一格五分」+ 3x「這邊應該是每格8分」
3. **TR1-v2-C Pass 1 示意方格排除**(R03/R04 evidence):Pass 1 把題目示意圖內方塊誤算為作答方格。4x「共三格」(R04)+ 2x「這題作答應該只有兩格,有一個是題目中的示意方格不應該被計算」(R03)

**重複出現的 user note 確認 pattern 是系統性而非隨機**(samples ≥ 3 rounds):6x「不應該存在」/ 6x「這一題有一格一格五分」/ 4x「連連看」/ 4x「圈選數量」/ 4x「共三格」/ 4x「每格 X 分」。

**決策**(對齊 user 2026-06-06 紀律維持精神「目前的紀律嚴謹是好的應該保留」+「方法論一致 > 早期修正」):
- **不打斷現有 batch 改 prompt**(避免 R01-R13 / R14-R42 規格不一致 → 統計糟)
- 繼續審完 42 回 → 軌道一 closure 時統一彙整 evidence 後拍 v2 落地
- v2 spec 不立即寫,寫獨立 backlog doc 也留 closure 時做(對齊 `docs/SPRINT_C_V04_BACKLOG.md`「closure 時才彙整候選」模式)

**0 push origin/main**;13 review JSON + 10 本機 path 改動(`114KH→114` env-specific,因兩台機資料夾命名不同)留 working tree。

**Cost 影響**:本次只人工審核 + 分析,**0 API cost**;軌道一 closure 時 v2 落地的 API regression 成本另估(對齊 2026-06-12 §14 NT$600 週閘門)。

### 2026-06-26 / 27:TR1 全段落地 — Phase 1a §1 + 1b §2 + 1c §3 + v0.8 驗證(4 PR 全 merge,§10 優先 9 TR1-v2-B/C ✅ 完成)

接 2026-06-18 §14 「軌道一藍圖萃取 prompt v2 候選 backlog」(§10 優先 9 三條候選),本機 2 天內落地 TR1 修復全段 + 額外 README 重寫 / timer pause 兩個 PR,共 **5 個 PR 全 merge 進 origin/main**(對齊 CLAUDE.md §3 分支 + PR 紀律)。

#### 4 PR 摘要

| PR | 範圍 | Merge 時間 |
|---|---|---|
| #1 | `feat(review-ui)`: BlueprintReviewPage timer 暫停/恢復(三狀態 UI)| 2026-06-26 17:00:53 |
| #3 | `feat(pass3)`: TR1 Phase 1a §1 + Phase 1b §2 — 配分對帳閘 `reconcilePointSums` (catch-only, 零回歸) + `derive-pos-points.mjs` (fix, 寫 pos.points) + `derive-subq-points.mjs` invariant cleanup + SPEC §2.1 amendment + epsilon=0.05 | 2026-06-26 17:03:07 |
| #4 | `feat(pass1)`: TR1 Phase 1c §3 — Pass 1 prompt v0.7 → v0.8;末段【嚴格規則】後加【負面範例:哪些不是作答 pos】section;`SPRINT_B_B1_PROMPT_DRAFT §8.19` 拍板紀錄 | 2026-06-26 17:03:19 |
| #5 | `docs(readme)`: 頂層 README.md 覆寫(新成員 5 分鐘導覽 + 文件導覽 + 動工 SOP)| 2026-06-26 16:47:34 |
| #6 | `docs(tr1)`: V08_VALIDATION_REPORT — Phase A+B+C 17 卷驗證(27 修對 + 3 regression)| 2026-06-27 |

#### SPEC §2.1 amendment 拍板(2026-06-26 user invariant + R14 case)

- **invariant 1**:分數必整數(出版社規則)
- **invariant 2**:同 sub_q 內每格分數必相等(出版社規則)
- **合法例外**:R14 case「all-or-nothing 綁定組」(P=5 N=2,兩格全對才給 5 分;非 Pass 1 拆格錯)
- flag 從 `pos_count_mismatch_with_points`(歸罪 Pass 1)→ **`pos_points_indivisible`**(中性 framing)

#### v0.8 驗證最終結論(2026-06-27)

- ✅ **17 卷 sample(40% of R01-R42)/ Cost NT$46.82**(< NT$50 single gate;7.8% 週 NT$600 budget)
- ✅ **信噪比 9:1**(27 修對 vs 3 regression)
- ✅ R06/R14 對照組嚴格通過(SPEC §4 line 111「真實 pos 消失」0 命中)
- ✅ 老師 review 留 62 次「示意格 / 該幾格」phantom note 在 sample 內幾乎全部修對(R04 / R05 / R07 / R26 / R28 大宗)
- ⚠️ **3 真實 regression**(R02 Q4-2 + R24 Q4-1 + R24 Q2-4),non-systemic,集中在「分類填空 / 雨傘類」+「干擾選項圈選」題型
- 🟢 **保留 v0.8**;**Option C 不 cherry-pick**(`output/R*.json` 本來就是 v0.7,無需立即修;留作未來評估)

#### §10 優先 9 結算

| 候選 | 狀態 |
|---|---|
| TR1-v2-A(Pass 2 視覺計數)| ⏸️ 視覺硬極限,留 v0.9 / vision-tier model 升級評估 |
| TR1-v2-B(Pass 3 配分推算)| ✅ **PR #3 落地**(catch + fix 雙路) |
| TR1-v2-C(Pass 1 示意方格)| ✅ **PR #4 落地 + PR #6 驗證**(信噪比 9:1) |

#### Cost 累計

- TR1 全段(本機 2026-06-26 + 27):**NT$46.82**(只 v0.8 驗證跑 Pass 1;§1 §2 §3 落地 0 API cost)
- 累計週 budget ~**7.8%**(NT$600 硬頂內)

#### 後續(留 next task)

1. **R29-R42 重跑 v0.8 baseline 給老師審**(~NT$30,軌道一推進);重跑時肉眼複查雨傘分類 / 干擾選項題型(對齊 V08_VALIDATION_REPORT.md §5.1-5.3 regression pattern)
2. **v0.9 prompt backlog**:(a) pos label「相對方位」描述改進;(b) 雙重 acceptable 答案 case 不該過拆
3. **Pass 4 grader all-or-nothing 綁定組 contract**(R14 case 後續落地;影響 grader 計分邏輯)
4. **R02/R24 cherry-pick 評估**(若決定執行,走 Option B `output/corrected/` 流程;留 R29-R42 closure 後評估)

#### 紀律對齊

- ✅ 5 PR 全走 CLAUDE.md §3 分支 + PR 流程(0 直推 main)
- ✅ SPEC tr1 §4 Layer 1 階梯驗證 + §5 成本閘 + §6 禁區紀律全到位
- ✅ User 2026-06-06「strict 紀律維持」+ 2026-06-27 invariant + Option C 拍板
- ✅ §11 禁區未碰(只動 `pass1-prompt.js` / `pass3-validate.js` / `derive-*.mjs` 等 Pass 1/3 範圍,**非** `grading-prompt.js` v1)

#### gitignored 工具不入 commit(本機 only)

- `scripts/diagnostics/rerun-pass1-v08-validation.mjs`(Pass 1 driver,寫到 logs/v08-validation/)
- `scripts/diagnostics/serve-v08-validation.mjs`(web UI mini-server,port 3001)
- `logs/v08-validation/marks.json`(user web UI 後驗 raw marks)
- `logs/v08-validation/R*.pass1.json`(v0.8 Pass 1 outputs)

### 2026-06-27:matching 題型管線 §10 全段落地(PR #9 merge,Pass 1 v0.9 + Pass 2 v0.6 + Pass 4 v0.3)

同日接 TR1 全段收尾後,user 「一路做到底」拍板把 matching pipeline §10 從第 3 步推到第 9 步全段交付,**單一 PR 7 commits + NT$2.52 總成本**(僅 R13 dry-run Pass 1 重跑,其餘 0 API)。

對應 `docs/SPEC_matching_pipeline.md`(R13 audit 起源,Jason 2026-06-27 拍板「依靠 VLM 直讀連線,先排除已知結構問題;CV 只在 VLM 證明讀不出交叉線時才當後備」)+ `docs/MATCHING_PIPELINE_REPORT.md`(四指標報告)。**解決 R13 audit 暴露的「matching 題從一開始就無 schema / prompt 支援 → blueprint 全標 unknown → 無法批改」缺口**。

#### 7 commits 摘要

| Commit | 內容 | Step |
|---|---|---|
| `140f903` | `feat(matching)`: §10 第 3 步 — Pass 1 prompt + validate matching 辨識(v0.8 → v0.9)| 3 |
| `cd02e77` | `docs`: sync SPEC §0.1 作答法 deferred 版(寫代號路徑暫緩,讀線為主路徑)| SPEC 校正 |
| `5e2f491` | `feat(matching)`: §10 第 4 步 — Pass 2 prompt + validate matching mode(v0.5 → v0.6)| 4 |
| `4a35699` | `feat(matching)`: §10 第 5 步 — Pass 4 grader + prompt + validate matching 分支(v0.2 → v0.3)| 5 |
| `3c88efe` | `docs(matching)`: §10 第 6 步完成 — 合成 fixture 277 PASS / 0 FAIL(零 API)| 6 |
| `3b9a08c` | `docs(matching)`: §10 第 8 步(code-only Layer 1)— 42 R*.json 零 matching 回歸 | 8 |
| `afa475e` | `docs(matching)`: §10 第 7+9 步收尾 — R13 dry-run + 四指標報告 | 7+9 |
| `ff1eb9f` | Merge PR #9 → main(`--merge` 保留 7-commit history)| merge |

#### SPEC §0.1 學生作答法 deferred(2026-06-27 user 拍板)

曾考慮在 Jason 自有安親班讓學生「寫代號」(右欄編標籤、左項旁寫對應代號)取代畫線,把讀線降為單字 OCR。**經評估執行困難**(全年段標序、卷面印「連起來」與新指示衝突、學生自標噪音 case-4),**Jason 決定暫緩、留待未來想清楚再議**。

- **學生輸入假設回到「畫線」**;Pass 4 以「讀線」為主路徑(SPEC §5 (B))
- **寫代號路徑(原 §5 (A))整段 deferred** 保留 SPEC 供未來復活,本期不啟用
- `right_options` 標籤仍保留但**純內部用**(讓 Pass 2 記「左① → 右項 X」、Pass 4 表達線連到哪項);學生看不到不寫
- **未來復活前置條件**:先把畫線路徑的 needs_human 率量出來,若可接受可能根本不需要改作答法

#### Pipeline 變更(全 additive,SPEC §8 紀律維持)

- **Pass 1** v0.8 → **v0.9**:Phase 2 (b) kind ➕ `match_from`、(d) type ➕ `matching`、新 (f) section 辨識信號(主信號=結構/輔信號=指令文字)+ 排除誤判 4 條(連續/連加/相連/連同/人名連)+ 輸出結構(`right_options[]` 由上而下 A,B,C,D... + `pos.left_item`);validator additive Set extends
- **Pass 2** v0.5 → **v0.6**:Phase 2 (c) 加 `kind="match_from"` 分支(一對一 target / 多對 targets + flag / 比對 desc 找 label / 無法判定 → null + matching_ambiguous);嚴禁幻覺第 5 條;嚴格規則 mode 4 種 + matching ↔ match_from 強對應;validator additive Set extends + C4 matching payload 檢查(target/targets 二擇一 + 強對應 sanity)
- **Pass 4** v0.2 → **v0.3**:`buildPosListFromPass1()` 對 matching pos 附 `left_item` + `right_options`;PROMPT Phase 2 新加 (i) match_from 轉錄規則(SPEC §5 (B) 讀線主路徑;(A)(C) deferred);grader v0.2 → **v0.3**(新 `compareMatching` 一對一 / 多對 → needs_human + gradePos 旁路 3 對 match_from null 升級 reason 成 `matching_line_ambiguous`)+ validator additive

#### R13 dry-run 結果(§10 第 7 步,NT$2.52 / 預估 NT$3 內)

✅ **Q1 matching 辨識完全成功**:
- `type='matching'`(舊 baseline 是 4 sub_qs × unknown)
- `right_options[]`:A=六角星形大 / B=長方形 / C=小圓點 / D=六角星形小
- 4 pos `kind='match_from'` + `left_item`(大圓點 / 五角形 / 梯形 / 小菱形)
- 結構從「4 sub_qs × 1 pos」collapse 成「1 sub_q × 4 pos」(對齊 SPEC §1「pos 數 = 左欄項目數」)

⚠ **Q4/Q5 collateral 結構優化**:over-split 6 sub_qs → 2-3 sub_qs(label 對齊「(1)(2)(3)」題面);總 pos 數 30→30 沒漏抓;**不是** matching 改動引起(Phase 2 (a)(b)(c)(d)(e) 拆題行為沒動),可能是 VLM 隨機性 + (f) section context 弱影響;**留 user review** 決定:接受 / 標 known acceptable change / 退回深查

❌ **未發生硬性失敗**:沒有 Q2/Q3/Q4/Q5 被改判 matching(R13 唯一 matching 是 Q1);沒有真實 pos 消失

#### 合成 fixture 結果(§10 第 6 步,零 API)

`scripts/diagnostics/smoke_sprint_b_b1.mjs` `testV04Matching()` ~37 cases / 6 區段 A-F:
- **A**(Pass 2 validate matching mode):6/6 過
- **B**(compareMatching 一對一 / 多對 / trim):8/8 過
- **C**(gradePos null upgrade):6/6 過,illegible→matching_line_ambiguous、blank→維持 blank、非 match_from→不升級
- **D**(buildPosListFromPass1 附 left_item + right_options):7/7 過
- **E**(混合 matching + non-matching 整合 end-to-end):8/8 過
- **F**(mode-kind sanity):2/2 過
- **smoke 全套 PASS 277 / FAIL 0**;順手修 5 個 stale set 計數期望

#### Code-only Layer 1 regression 結果(§10 第 8 步,零 API)

`scripts/diagnostics/regress_v04_validators.mjs` 跑 42 個 R*.json:
- R01-R42 全是非 matching 樣本(seen sets 全在 v0.8 既有集合內)
- **0 個 matching-affectable failures**(type_invalid / kind_invalid / expected_mode_invalid / expected_payload_inconsistent / flagged_reason_invalid 全 0)
- 48 個 baseline failures(self_check_inconsistent + alignment_count_inconsistent)屬 v0.8 既有 C1/C7 範疇,原 runtime 走 canonicalize/retry 處理,跟 matching 完全無關
- **證明 additive Set extends 對非 matching 樣本零回歸**(by construction)

#### SPEC §11 驗收狀態

| # | 條件 | 狀態 |
|---|---|---|
| 1 | R13 Q1 4 pos 正確標 matching | ✅ Pass 1 部分(target 留 Pass 2 重跑驗) |
| 2 | R01-28 非 matching pos 零變動 | ⚠ 真實重跑留 cost gate;code-only proxy 證明 additive 性質 |
| 3 | 合成 fixture 通過 | ✅ 277 PASS / 0 FAIL |
| 4 | 四指標一起報 | ✅ `MATCHING_PIPELINE_REPORT.md` §1(誠實標 N/A) |
| 5 | 零 §11 禁區 + 零 push origin/main 未授權 | ✅(user 拍 "merge it" 視為對齊 SPEC §8 「需 Jason 另外授權」明示) |
| 6 | matching 樣本不足明寫 | ✅「僅 R13 1 卷 4 pos,基數極小不夠統計顯著」 |

#### Cost 累計(對齊 SPEC §7 + 2026-06-12 §14 NT$600 週閘門)

- 本批 matching pipeline:**NT$2.52**(R13 Pass 1 only)
- 本週累計:**NT$49.34**(TR1 NT$46.82 + matching NT$2.52)
- 週 NT$600 硬頂使用率:**~8.2%**

#### 紀律對齊

- ✅ 7 commits 全走 CLAUDE.md §3 分支 + PR 流程(0 直推 main;PR #9 走 `--merge` 保留 history)
- ✅ SPEC §7 成本閘:R13 dry-run cost gate 先 surface 報數 → user 拍板「只跑 §10 第 7 步」→ 跑 → 報實測
- ✅ SPEC §8 禁區紀律全到位(零 §11 禁區、零 DB migration、零 main 直推未授權)
- ✅ user 2026-06-27 拍板序列:「進第 5 步」→「進第 6 步」→「不要停下來,就一路做到底」→「只跑 §10 第 7 步」→「push branch」→「open the PR」→「merge it」→「delete the branch」
- ✅ Finding E 教訓 carry-over 到 matching(prompt 紀律 + null 升級 + 多對 needs_human;殘縫已知不假裝關閉)

#### gitignored 工具不入 commit(本機 only)

- `scripts/diagnostics/smoke_sprint_b_b1.mjs`(已存在;v0.4 加 `testV04Matching()` ~37 cases + `mkMatchingBlueprint()` helper)
- `scripts/diagnostics/regress_v04_validators.mjs`(新建,~120 行;讀 R*.json 跑新 validator + 按 kind 分組分析)
- `scripts/diagnostics/rerun-pass1-v08-validation.mjs`(沿用 TR1 既有 driver,加 R13)
- `logs/v08-validation/KH_G1S2_MA_PL_R13.pass1.json`(R13 dry-run output)

#### 後續(本檔 §10 優先 10 backlog)

留 5 個選項給 user 評估觸發時機(對齊 MATCHING_PIPELINE_REPORT.md §6):
- B. R13 Pass 2 重跑(~NT$1-3)
- C. Pass 4 學生卷驗整管線(~NT$2-3)
- D. Full Layer 1 R01-R28 真實重跑(~NT$80-100)
- E. Layer 3 通用 canary 翰林/南一卷(~NT$5-10 + 需教材)
- 無條件 cascade for matching:等 sample 出現 confident-misread label 充數 case → 觸發

---

## 15. 跨 Sprint AI 協作失誤記錄(Sprint A 期間累積,#8 起)

> **Layer 1 註記**:本表暫存 Sprint A 期間發現的 4 條失誤(#8-#11)。歷史失誤 #1-#7 散佈在先前對話紀錄,未集中入庫,留 **Sprint B handoff walkthrough** 時集中補進(對齊 SPRINT_A_CLOSURE §6.3 紀律候選 4)。

| # | 失誤 | 突破點 / 修正 |
|---|---|---|
| 8 | Day 1-5 配分歸屬 debug 偏移核心 | 使用者:「批改不正確的話算分數沒意義」→ Happy Path 跳過配分驗收(詳見 SPRINT_A_CLOSURE §6.1)|
| 9 | Web Claude 估算 Happy Path 5-6 天 | Claude Code 查 DB 真實 5-8h(詳見 SPRINT_A_CLOSURE §6.1)|
| 10 | Cost 估 NT$0.19/張 | 真實 NT$4.2/張,高 22 倍(詳見 SPRINT_A_CLOSURE §6.1)|
| 11 | 假設 seed expected 正確、漏寫人類複核工序 | 使用者提醒,Sprint A KICKOFF 該寫沒寫(詳見 SPRINT_A_CLOSURE §6.1)|

**共通模式**:Web Claude 容易「在現有框架內推論」,使用者「跳出框架重新定義問題」。

**對策候選**(留 Sprint B 實證):見 `docs/SPRINT_A_CLOSURE.md` §6.3 4 條紀律候選。
