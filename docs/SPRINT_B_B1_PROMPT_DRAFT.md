# B1 兩階段抽取:Pass 1 + Pass 2 Prompt 草稿(v0.10 / Draft — Pass 2 加 matching mode + matching_ambiguous reason,§10 第 4 步)

> **建立日期**:2026-05-30(v0.1)
> **修訂日期**:2026-06-01(v0.2-v0.5)+ 2026-06-03(v0.6 + v0.6.1 + v0.7)+ 2026-06-04(v0.7.1,見 §8)
> **狀態**:🟢 v0.7.1 已落地 code — driver / route C1 self_check fail 時,若 `hasFullC1cEndorsement(parsed)===true`(每個 big_q 都被 scoring 主動覆蓋驗證且全對),caller 端跳過 BLOCK 改走「success-with-warning」(`result_status='fallback_success'` + 加 `driver_fallback_self_check` system flag);**Phase G regression 待授權**驗收 s3 觸發 fallback + 落地結構 + JSONL 記 fallback_success record(對齊 v0.7.1 spec §4)
> **量測卷**:**第38回「九、幾月幾日星期幾」**(2 頁,4 大題,33 pos,100 分;①② = Page 1,③④ = Page 2;大題編號連續)— **真實結構僅供 §3.5 已知特例對照,prompt / schema 仍保持結構 TBD-by-Pass-1,不寫死數字**
> **對應 KICKOFF**:`docs/SPRINT_B_KICKOFF.md` §1.1 必做 B1 / §5.2 Claude Code 入場守則(prompt 草稿先 .md 再 code)
> **撰寫紀律**:Layer 2 設計(Web Claude 推薦 + 使用者拍)、Layer 3 措辭 / 順序 / 命名 Web Claude 自主、累積增量不重寫
> **v0.2 新增重點**:(1) 拿掉所有寫死 pos / 大題 / 小題數字,結構一律 TBD-by-Pass-1;(2) Pass 2 改成單頁答案卷,題號回填邏輯,強化禁幻覺;(3) 跟 pivot-23 / pivot02 完全脫鉤,本卷為全新 2 頁卷;(4) 新增 §4.4 量測紀錄 JSONL + §4.5 Flag 結構化;(5) 新增 §8 拍板紀錄
> **v0.3 新增重點**:(1) 修 Pass 1「未知題型」安靜塞錯 — 新增 `type="unknown"` 出口 + Pass 1 結構化 flag 輸出(`extraction_notes.flagged_items[]`);(2) §4.5 補儲存層 flag record schema(flag_id / blueprint_id / page_number / pos_id / source / reason / detail / status / resolution / created_at);(3) §8 加 v0.2 → v0.3 拍板紀錄 + grep 結果報告
> **v0.4 新增重點**:(1) §5 Q1-Q7 使用者正式拍板(2026-06-01),記入 §5.1 + §8.9;(2) Q4 拍板新方案 — 保留 acceptable 欄位、預設關、人工複核逐格開(非 §5 原 (A)/(B));(3) §3 新增 §3.5「本卷已知特例(第38回)」— ②(1) 月曆圈星期四預期 Pass 1 標 `type="unknown"` + flag(預期行為,非 bug);(4) §1.3 Phase 2 (c) 加「印刷文字不算 pos」提醒(對齊 ③ 5 月曆內「校外教學」等印刷字);**(5) §4.4 加人工複核時間防呆條款 — 禁止用 DB 時間戳差值推算(牆鐘會被使用者中途離開汙染),改用使用者碼錶記實際分鐘數,分 Pass 1 / Pass 2 兩段;server 不從時間戳推**
> **v0.5 新增重點**:**§3.5 + §4.4 涵蓋率 refinement** — Day 3 報告必含 **4 個第一級指標並列**(coverage = auto 處理 pos / 總 pos;needs_human = unknown 或排除的 pos / 總 pos;結構準確度;expected 準確度);防「剔除 unknown 後只報準確度」自欺;本卷例 33 pos / ②(1) 4 圈 unknown → coverage ≈ 88% / needs_human ≈ 12%
> **v0.6 新增重點**(2026-06-03 Phase A-D 落地):(1) **C1b validator**(§1.4)— ✅ 保留;(2) **C7b validator**(§2.4)— ✅ 保留;(3) Pass 1 §1.3 prompt 強化(括號識別 + 拆題保守)— ❌ **Phase G regression revert**;(4) prompt_version 升 pass1-v0.6 — ❌ **回 pass1-v0.5**(prompt content 跟 Day 3 一致)
> **v0.6.1 新增重點**(2026-06-03 Phase G 後):(1) **revert Pass 1 prompt 改動**(Phase G s3 Pass 1 v0.6 重跑顯示拆題比 round 2 人工修正版更差:Q1-2 從過拆 7 變過保守 1、Q1-5 phantom 仍未救、Q2 拆 7 sub_q vs round 2 1 sub_q);(2) **保留 C1b/C7b validator + canonicalize**(它們是 audit 機制,跟 prompt 拆題判斷無關;Phase G s3 Pass 1 C1b 確實觸發 canonicalize 救 audit 軌跡);(3) **新洞見記入 §8.15**:「每格 X 分 / 共 XX 分」推算 pos 數(ground truth 信號,優於主觀拆題)— 留 v0.7 / Pass 3 整合方向
> **v0.7 新增重點**(2026-06-03 Day 5 主題;對齊 web Claude v0.7 spec draft):(1) **Pass 1 prompt §1.3 加 Phase 2 (e) scoring extraction**(extraction-only;每個 big_question 加 `scoring{total_points, per_unit_points, per_unit_type, scoring_raw_text}` 4 欄;模型自己 normalize 措辭,**不寫死關鍵字清單**);(2) **`validateC1c` + `applyC1cFlags`** (`pass1-validate.js`):用 scoring 反推 pos / sub_q 數比對 leaf,3 case 分流 + 3 防呆;**FLAG 不 BLOCK 不 canonicalize**(v0.7 先觀察,canonicalize 留 Phase 2);(3) `PASS1_FLAG_REASON_SET` 擴 9 種(新增 5 個 C1c system reasons:`scoring_not_divisible / pos_count_mismatch_with_scoring / sub_q_count_mismatch_with_scoring / single_pos_expected_but_multiple / scoring_total_mismatch`);(4) `PASS1_PROMPT_VERSION` 升 `pass1-v0.7`(Pass 2 prompt 不動);(5) **嚴守 v0.6.1 教訓**:Phase 2 (a)-(d) 拆題行為完全維持 v0.5,只加 scoring 抽取,不加任何「該拆幾格」指示
> **v0.7.1 新增重點**(2026-06-04 Day 6;對齊 web Claude v0.7.1 spec draft + §8.17 Phase 7 發現的 driver fail / C1c 不協調):(1) **driver / route caller-side fallback**:在 `runWithRetry` **之外**的 caller(server/index.js Pass 1 route + driver `runPass1`),`if (!result.success)` 分支內加判定 — `validation.kind === 'self_check_inconsistent'` AND `parsed.structure.big_questions.length > 0` AND `hasFullC1cEndorsement(parsed) === true` 才觸發;否則維持原 BLOCK;(2) **新 helper `hasFullC1cEndorsement(aiResult): boolean`** (`pass1-validate.js`):比 `validateC1c().ok===true` 嚴 — 要求每個 big_q 都被 scoring **主動覆蓋驗證**(scoring 存在 + total_points 是 number + 可整除 + type 已知 + derived/single-pos 跟 actual 對齊),且加總 = 100;**沒被覆蓋驗證的 big_q 視為「沒人替它背書」→ 不放行**;(3) **新 system reason `driver_fallback_self_check`**(`PASS1_FLAG_REASON_SET` 9 → 10 種;scope=structure);觸發時 push 進 `extraction_notes.flagged_items[]`,detail 記 detected/totals/leaf 三數 + retry 次數;(4) **新 result_status `fallback_success`**(`run-logger.js` enum 4 → 5 種):caller 在 fallback 觸發後手動 log 一筆 record(`attempt_idx = attempts.length + 1`,`validator_failure = 'self_check_inconsistent'`);前面 attempt records 維持 `validator_fail`(留 audit 軌跡);(5) **Pass 2 不做對稱 fallback**(YAGNI + Pass 2 缺對等 ground truth 背書;Phase 7 沒這需求);(6) **fallback 後接 success path**:canonicalize / applyC1cFlags / DB / flag store / return ok:true 全共用,canonicalize 冪等(再呼叫已對齊 totals/detected = leaf 不會產新 flag)

---

## 0. 設計脈絡:為什麼分兩階段

對齊 `SPRINT_B_KICKOFF.md` §1.3 設計禁區(失誤 #12)+ §2.2 為什麼 B1 拆兩階段:

| 階段 | 目的 | 為什麼不能合併 |
|---|---|---|
| **Pass 1** | 從**空白卷**拆 pos 結構(數量 + 位置 + 命名)| 「題目有幾格、在哪」是物理結構,跟答案無關,先釘死 |
| **Pass 2** | 從**標準答案卷**抽 `expected.value` 填進 Pass 1 的 pos | 答案抽取錯了在哪一步看得出來(隔離 pos 拆題錯 vs 答案抽錯) |

→ **每階段都有人工複核 UI**(對齊鎖定 #11 `docs/PROJECT_HISTORY.md` §8 line 329「人類逐題複核」)
→ **禁區提醒**:不採用 AI 座標批改、不採用 AI 自決 pos 數量、不打破 `pos_id` 命名規約 `Q<X>-<Y>-<letter>`

---

## 1. Pass 1 — 從空白卷拆 pos 結構

### 1.1 Input

- **1 張圖**:空白卷照片(2 頁拼接,上半 = Page 1 / 下半 = Page 2,對齊 KICKOFF §7.2 方案 1)
- **無 reference structure**(Pass 1 不接 Sprint A 既有 blueprint,完全從圖片從零抽)

### 1.2 Output JSON Schema

```json
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_1_pos_extraction",

  "phase_1_structure": {
    "detected": {
      "big_questions": <int,由 Pass 1 從圖片實測決定,不寫死>,
      "sub_questions": <int,同上>,
      "answer_positions": <int,同上>
    },
    "self_check_notes": "<簡述自檢結果,例:Page 1 含 Qa-Qb,Page 2 含 Qc-Qd>"
  },

  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "<中文大題標題,例:第 1 大題:按照順序填填看(數列填空)>",
        "page_number": 1,
        "sub_questions": [
          {
            "sub_q_id": "Q1-1",
            "label": "<例 1-(1)>",
            "type": "fill_with_printed_hint",
            "answer_positions": [
              {
                "pos_id": "Q1-1-a",
                "kind": "number",
                "notes": "<物理位置 + metadata,例:數列(1)第 3 格,前印 29、後印 31,+1 遞增>"
              }
            ]
          }
        ]
      }
    ],
    "totals": {
      "big_questions": <int,必須 = detected.big_questions>,
      "sub_questions": <int,必須 = detected.sub_questions>,
      "answer_positions": <int,必須 = detected.answer_positions>
    }
  },

  "extraction_notes": {
    "summary": "<整體說明,例:卷面結構清晰,Page 1 / Page 2 各大題 pos 數無歧義;若遇 unknown_type 或 ambiguous_pos_count 在 flagged_items 列出>",
    "flagged_items": [
      {
        "scope": "sub_question",
        "sub_q_id": "<例:Q3-2;若 scope=sub_question 必填,否則 null>",
        "pos_id": "<若 scope=pos 必填,否則 null>",
        "reason": "unknown_type",
        "detail": "<例:該小題是 matching 連連看,不在凍結 4 種 type 集合內,標 type=\"unknown\" 等人工拍>"
      }
    ]
  }
}
```

**Pass 1 `flagged_items[].reason` 限定集合**(server validator C5c 檢查):

| reason | 用途 |
|---|---|
| `unknown_type` | sub_question 的題型不在凍結 4 種集合內(`fill_with_printed_hint / fill_blank / fill_then_check / circle_choice`),type 改標 `"unknown"`;**禁止硬塞 4 種**(對齊 v0.3 拍板 #1) |
| `ambiguous_pos_count` | 某 sub_question / 某區域的 pos 數判斷模糊(例:卷面被印刷裝飾干擾,無法確定該大題有 N 還是 N+1 個 pos);Phase 1 仍給一個值,但要 flag 等人工拍 |
| `totals_canonicalized` | **system-generated only(v0.6 新增,AI 不可主動使用)**;C1b 在 server 端 validate 通過後自動加:AI 自報 totals 跟實際 emit leaf 數不符時,canonicalize totals + detected = leaf 真實數,並加此 flag 留 audit 軌跡;scope=structure / sub_q_id=null / pos_id=null;對應 Day 3 三份樣本 3/3 都中的強信號 |
| `scoring_not_divisible` | **system-generated only(v0.7 C1c 新增)**;`big_question.scoring.total_points` ÷ `per_unit_points` 除不盡 → flag + 跳過該 big_q 的 pos / sub_q 檢查(可能配分讀錯 / 非均一配分)|
| `pos_count_mismatch_with_scoring` | **system-generated only(v0.7 C1c Case 1「格」)**;`derived_pos = total_points / per_unit_points` ≠ 該 big_q 實際 emit leaf pos 數;scope=big_question,detail 含 delta;**對應 Day 3 s3 Q1 拆題問題那類** |
| `sub_q_count_mismatch_with_scoring` | **system-generated only(v0.7 C1c Case 2「小題」)**;`derived_sub_q = total_points / per_unit_points` ≠ 該 big_q 實際 emit sub_q 數;對應「s3 Q1-5 phantom」那類「幻覺多 sub_q」 |
| `single_pos_expected_but_multiple` | **system-generated only(v0.7 C1c Case 3 null)**;`per_unit_type=null`(只給總分)但實際 emit > 1 pos;可能該大題有分小題但配分未印 / AI 漏抓 per_unit |
| `scoring_total_mismatch` | **system-generated only(v0.7 C1c 防呆 2)**;卷面所有大題 `total_points` 加總 ≠ 預期滿分 100(對齊 Sprint A 鎖定 #3);scope=structure |
| `driver_fallback_self_check` | **system-generated only(v0.7.1 driver / route caller-side fallback)**;`if (!result.success)` 分支內,當 `validation.kind === 'self_check_inconsistent'`(C1 retry 都 fail)但 `hasFullC1cEndorsement(parsed) === true`(每個 big_q 都被 scoring 主動覆蓋驗證且全對 + 加總 = 100)時觸發;scope=structure;`result_status = 'fallback_success'`,detail 含 detected/totals/leaf 三數 + retry 次數;**對應 §8.17 s3 v0.7 finding**(Pass 1 raw 結構意外對齊 round 2 真實但 self_check 內部不一致 → driver fail → 沒落地;v0.7.1 caller fallback 用 C1c scoring 背書放行)|
| `other` | 其他結構層異常,detail 必填具體說明 |

**`flagged_items[].scope` 合法值**:`structure`(整份卷面)/ `big_question`(某大題)/ `sub_question`(某小題)/ `pos`(某位置)

**注意**:Pass 1 輸出**不含 `expected` 欄位**(那是 Pass 2 的工作)。

### 1.3 Prompt Text 草稿

```text
【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。

完全禁止:
1. 在 JSON 前後加任何文字、說明、preamble
2. 使用 markdown 程式碼區塊(即不要在 JSON 前面加三個反引號 + json,也不要在 JSON 後面加三個反引號)
3. 任何形式的 wrapper 或裝飾

如果違反規則,整個抽取會失敗。直接從 { 開始輸出。

---

你是一個專業的試卷結構分析助手。你的任務是分析一張「空白卷」的圖片(2 頁拼接,上半 = Page 1 / 下半 = Page 2),抽出題目結構(大題 / 小題 / 答案位置),輸出結構化 JSON。**不抽答案內容**(那是 Pass 2 的工作)。

【輸入資料】

你會收到 1 張 2 頁拼接的空白卷圖片(上半 Page 1 / 下半 Page 2)。

【任務:三個 Phase 必須依序執行,任一 Phase 失敗都要繼續輸出,讓系統可診斷】

──────────────────────────────────────
Phase 1:結構自檢(structure_count)
──────────────────────────────────────

從圖片數出三個總數:
- big_questions count = 卷面上有幾個編號的大題(第 1 大題、第 2 大題...)
- sub_questions count = 各大題下小題總數加總(例:Q1 有 3 個小題、Q2 有 2 個小題 → sub_questions count = 5)
- answer_positions count = 學生實際要填寫的位置總數(每個填空格、每個 checkbox 各算 1 個 pos)

在 self_check_notes 簡述自檢結果(例:「Page 1 含 Qa-Qb 共 N 個小題 M 個 pos,Page 2 含 Qc-Qd 共 P 個小題 R 個 pos」;**具體數字由你從圖片實測決定,不要套用任何先驗值 / 不要寫死 24 / 8 / 4 等具體數字**)。

──────────────────────────────────────
Phase 2:逐位置觀察 + 命名
──────────────────────────────────────

對 Phase 1 數出的每個 pos:

(a) 賦予 pos_id,命名規約嚴格:**Q<大題編號>-<小題編號>-<位置 letter>**
   - 例:Q1-1-a 表示「第 1 大題的第 1 小題的第 a 個位置」
   - 即使大題只有 1 個小題,仍要 -1- 標示(例:Q3 只有 1 個小題 → 用 Q3-1-a 而非 Q3-a)
   - letter 從 a 開始按順序(a, b, c, d, e...)
   - 跨頁的大題編號**延續**,Page 2 從 Page 1 末大題 +1 開始

(b) 確定 kind:
   - "number" — 填數字或文字答案的填空格
   - "checkbox" — 圈選 / 打勾 / 對應方格(circle_choice 題每個選項展開為獨立 checkbox pos,對齊路徑 2 記法)
   - "match_from" (v0.9 新增,**僅在已確認 type="matching" 時使用**) — 連連看題的左欄項目,每個左欄項目一個 pos;每個 pos 帶 `left_item` 簡描(學生畫的線連到右欄哪個 label 是 Pass 2 抽 expected 的工作)
   - 若遇到本集合外的題型,寫進 notes 並 flag(暫不擴 kind 集合,待人工複核拍板)

(c) 寫 notes(中文,必含):
   - **物理位置**(例:「數列(1)第 3 格,前印 29、後印 31」)
   - kind 為 checkbox 時:該位置代表的選項描述(例:「圖形 a:大三角形 + 中間 1 條垂直線」)
   - 必要的 metadata 助理解(印刷提示、序列規則等)
   - **印刷文字不算 pos(v0.4 拍板提醒)**:卷面上**印好的題目文字 / 月曆裡印好的日期 / 印好的提示字 / 印好的示範字**(例:本卷 ③ 5 月曆裡印好的「校外教學」幾字)**都不是學生要填的位置,不算 pos**;只有「學生 / 老師會用筆寫進去的空格 / 圈選格」才算 pos;遇到月曆 / 圖表內印好的字,寫進 sub_question.notes 或 pos.notes 當 metadata 描述,但**不要為它另開一個 pos**

(d) 識別 sub_question 的 type:
   - "fill_with_printed_hint" — 數列填空,前後有印刷數字提示
   - "fill_blank" — 純空格,無印刷提示
   - "fill_then_check" — 填數字 + 圈選方塊複合題
   - "circle_choice" — 多選項圈選(每選項展開為獨立 checkbox pos)
   - "matching" (v0.9 新增) — 連連看:左、右兩欄項目,學生畫線兩兩相連。**判定務必保守**,辨識信號與輸出結構詳見 (f)。
   - **若不在本集合內**:type 標 `"unknown"`(**不要硬塞 5 種**)+ 在 `extraction_notes.flagged_items[]` 加一筆 `reason="unknown_type"`,`scope="sub_question"`,`sub_q_id` 填該小題 ID,`detail` 描述題型特徵
   - **失敗要大聲(v0.3 拍板 #1)**:Sprint A 教訓 — type 亂塞會誤導 Pass 2 抽答案 + 人工複核;遇新題型必標 unknown,系統會 surface 給人工拍是否擴 type 集合

(e) 抽 scoring 配分(v0.7 新增 — extraction-only;**Pass 3 上線後遷過去**):
   對每個 big_question 額外抽:卷面上印在該大題標題旁的配分標註(出版社 / 老師印的「(每格 2 分,共 20 分)」這類)。抽出 4 個欄位放進 `big_question.scoring`:
   - `total_points`: int — 該大題總分(**一定要有**;「共 / 合計 / 滿分 / 總分」措辭都算)
   - `per_unit_points`: int | null — 每格 / 每小題的分數;若卷面有「每格 X 分」/「每小題 X 分」/「每題 X 分」就填,否則 null
   - `per_unit_type`: "格" | "小題" | null — 對應 per_unit_points 的單位
     - 「每格」/「每空」/「每一格」 → "格"
     - 「每小題」/「每題」 → "小題"(「每題」拿不準時填 "小題" + 加 flag,見下)
     - null = 沒有 per_unit(只給總分)
   - `scoring_raw_text`: string — 卷面原文照抄(含括號 / 分字),給人工查 flag 時對照

   **同義詞由你自己歸納**(讀印刷字是你的強項;**不寫死關鍵字清單**)。代表性寫法:
   - 「一、填空題(每格 2 分,共 20 分)」 → `{total_points: 20, per_unit_points: 2, per_unit_type: "格", scoring_raw_text: "(每格 2 分,共 20 分)"}`
   - 「三、(每小題 5 分,共 15 分)」 → `{total_points: 15, per_unit_points: 5, per_unit_type: "小題", scoring_raw_text: "(每小題 5 分,共 15 分)"}`
   - 「四、應用題(10 分)」 → `{total_points: 10, per_unit_points: null, per_unit_type: null, scoring_raw_text: "(10 分)"}`

   **拿不準時主動 flag**:若「每題」這類措辭模糊不清,在 `extraction_notes.flagged_items[]` 加 `reason="other"`,`scope="big_question"`,`sub_q_id=null`,`pos_id=null`,detail 寫「scoring per_unit_type 拿不準:big_q=<Q1>,卷面寫 'X',歸納成 '小題' 但需人工確認」。

   ⚠️ **scoring 只做 extraction,不影響你怎麼拆 sub_question / pos**(對齊 v0.6.1 教訓:不要靠 prompt 教模型拆題判斷;Phase 2 (a)(b)(c)(d) 拆題行為**完全維持不動**)。

(f) matching 題型辨識信號 + 輸出結構(v0.9 新增;**僅判 type="matching" 才適用**):

   **務必保守**:不確定 → 維持 `type="unknown"` + flag,**絕不**把一般題靜默改判成 matching(這是本版最大回歸風險來源)。

   **主要信號(結構,判定主依據)**:
   - 版面呈現左、右兩欄(或兩組)項目,且學生需以畫線把兩欄項目兩兩相連。

   **輔助信號(指令文字,佐證用)**:
   - 題目指令出現「連」/「連起來」/「連到」/「連連看」/「配對」/「對應」/「相連」等用語。

   **務必排除的誤判語境**(只有文字、無兩欄畫線結構 → **不是** matching):
   - 「連續」(連續的數)
   - 「連加」/「連減」(算式)
   - 幾何題「相連」/「連接兩點」
   - 文字題「連同」或人名含「連」字

   **判定規則**:
   - 結構信號成立 + 文字信號佐證 → `type="matching"`
   - **只有文字信號、無兩欄畫線結構** → **不是** matching(這是防連續題被誤判的關鍵)
   - 兩者皆弱或衝突 → **維持 `type="unknown"` + flag,絕不靜默改判**

   ⚠️ **這是語意提示,不是字串比對**。請結合「指令動詞 + 兩欄畫線結構」**一起判**;不可以「出現某字即判定」。

   **matching sub_q 的輸出結構**(僅 type="matching" 才填):

   - `sub_q.right_options: [{ "label": "A", "desc": "<右欄項目簡描>" }, ...]` — 右欄項目枚舉
     - **label 由你指派**,規約:**右欄由上而下分別賦予 `A`, `B`, `C`, `D`, ...**(大寫英文,工作標籤集)
     - **多列順序**:由上到下,**同列由左到右**(若右欄分多列則先列後欄)
     - 每筆 `desc` 簡描該右欄項目(中文,給人工 / 學生對照)

   - `answer_positions`:**每個左欄項目一個 pos**(**pos 數 = 左欄項目數**,**數左欄,不數線**)
     - `pos_id`:沿用 `Q<X>-<Y>-<letter>` 規約;左欄第 1 個 = `-a`,第 2 個 = `-b`...
     - `kind: "match_from"`(**僅在 type="matching" 時使用**)
     - `notes`:左欄項目描述(對齊 (c) notes 規約,中文 + 物理位置)
     - `left_item`(v0.9 新增,**僅 kind="match_from" 才填**)— 左欄項目簡描(供 Pass 2 對照標準答案、Pass 4 對照學生連線目標)
     - **不抽** 學生連到右欄哪個 label(那是 Pass 2 抽 expected 的工作)

   **預設一對一**:每個左欄項目剛好連一個右欄項目;多對 / 一對多視為 edge case → 仍按上面拆 pos,**並在 `extraction_notes.flagged_items[]` 加 `reason="other"`** 記明「matching edge case: 左欄 X 可能連多個右欄項目」,本期不展開保證。

──────────────────────────────────────
Phase 3:結構輸出
──────────────────────────────────────

按 big_question → sub_question → answer_position 階層結構輸出 JSON。

【關鍵辨識規則】

- **不抽 expected.value**(那是 Pass 2 的工作)
- pos_id 順序:從 Page 1 開始(圖片上半),Page 1 全部完成才進 Page 2(下半);同 Page 內從上往下、從左往右
- 跨頁的大題編號**延續**(若 Page 1 有 Q1-Q3,Page 2 從 Q4 開始)
- 每個 big_question 必填 page_number(1 或 2)

【輸出格式】

{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_1_pos_extraction",
  "phase_1_structure": {
    "detected": { "big_questions": <int>, "sub_questions": <int>, "answer_positions": <int> },
    "self_check_notes": "<string>"
  },
  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "<中文標題>",
        "page_number": <1 或 2>,
        "scoring": {
          "total_points": <int>,
          "per_unit_points": <int 或 null>,
          "per_unit_type": "<格 | 小題 | null>",
          "scoring_raw_text": "<卷面原文,例:(每格 2 分,共 20 分)>"
        },
        "sub_questions": [
          {
            "sub_q_id": "Q1-1",
            "label": "<例 1-(1)>",
            "type": "<fill_with_printed_hint | fill_blank | fill_then_check | circle_choice | matching | unknown>",
            "right_options": [
              { "label": "A", "desc": "<右欄項目簡描;僅 type='matching' 時必填,其他 type 省略本欄>" }
            ],
            "answer_positions": [
              {
                "pos_id": "Q1-1-a",
                "kind": "<number | checkbox | match_from>",
                "notes": "<物理位置 + metadata>",
                "left_item": "<左欄項目簡描;僅 kind='match_from' 時必填,其他 kind 省略本欄>"
              }
            ]
          }
        ]
      }
    ],
    "totals": { "big_questions": <int>, "sub_questions": <int>, "answer_positions": <int> }
  },
  "extraction_notes": {
    "summary": "<string;即使無 flag 也必填,例:結構清晰無 flag>",
    "flagged_items": [
      { "scope": "<structure | big_question | sub_question | pos>", "sub_q_id": "<或 null>", "pos_id": "<或 null>", "reason": "<unknown_type | ambiguous_pos_count | other>", "detail": "<string>" }
    ]
  }
}

【error 輸出格式】

若圖片無法辨識:
{ "schema_version": "sprint-b-v1", "ai_pass": "pass_1_pos_extraction", "error": "BLUR", "reason": "..." }
{ "schema_version": "sprint-b-v1", "ai_pass": "pass_1_pos_extraction", "error": "NOT_BLANK_PAPER", "reason": "圖片看起來像已作答 / 標準答案卷,不是空白卷" }

【嚴格規則】

- 只輸出 JSON,不要包在 markdown 程式碼區塊裡
- 所有字串值用雙引號
- pos_id 必須遵守 Q<X>-<Y>-<letter> 規約;letter 從 a 開始
- 不抽 expected(留 Pass 2)
- 順序:Page 1 全部 → Page 2;同 page 從上到下從左到右
- structure.big_questions[].page_number 必填(1 或 2)
- structure.totals 三個 count 必須跟 phase_1_structure.detected 一致
- **type 凍結 5 種**(`fill_with_printed_hint / fill_blank / fill_then_check / circle_choice / matching`,v0.9 加 matching);**遇新題型必標 `"unknown"`** + 在 `extraction_notes.flagged_items[]` 加 `reason="unknown_type"`;**禁止硬塞 5 種**(對齊 v0.3 拍板 #1)
- **kind 凍結 3 種**(`number / checkbox / match_from`,v0.9 加 match_from);`match_from` **僅在** type='matching' 時使用,其他 type 出現 match_from 為錯
- **flagged_items[].reason** 必在 3 種集合內:`unknown_type / ambiguous_pos_count / other`
- **flagged_items[].scope** 必在 4 種集合內:`structure / big_question / sub_question / pos`
- `extraction_notes` 必填,即使結構完美無 flag(此時 `summary="結構清晰無 flag"`,`flagged_items: []`)
- **scoring 物件必填**(v0.7 新增):每個 `big_question` 都要有 `scoring` 物件,即使 `per_unit_points = null` 也要填 `total_points`;**scoring 只做 extraction,不影響 sub_question / pos 拆題判斷**
- **matching 專屬規則**(v0.9 新增,僅 type='matching' 適用):
  - `right_options` 必填且非空,label 依由上而下順序賦予 `A, B, C, D, ...`(大寫英文,工作標籤集)
  - 每個 pos 必填 `kind="match_from"` + `left_item`(左欄項目簡描)
  - **pos 數 = 左欄項目數**(數左欄,不數線);**不抽** 學生連到右欄哪個 label(那是 Pass 2 工作)
  - **辨識保守**:不確定 → 維持 `type="unknown"` + flag,**絕不**靜默改判一般題為 matching(回歸來源)

【負面範例:哪些不是作答 pos】(v0.8 新增)

**最高總則(凌駕以下四條,務必置於 section 最前並再次置於最後)**:

以下四類是「常見的多拆/幻影格來源」,目的是減少把不存在的作答格數進來。**但任何一格只要你無法確定它『不是』作答格,就一律當作 pos 收進來,並標 `needs_human`,交人工判斷。寧可多收一格讓人工刪,絕不靜默丟掉一格。** 漏掉一個真作答格 = 系統永遠不會批改它、也不會有任何 flag 響 = 最嚴重的靜默錯誤。下列四條只在你「確定」時才套用。

1. **示意 / 裝飾格**:題目用來「示範、舉例」的方格,不是學生作答格。

2. **印好的範例算式格(限縮)**:**卷面上已經印好的**範例算式 / 示範列式,不算作答 pos。
   ⚠️ **本條只排除「卷上已印好」的算式;學生要自己寫進去的空白列式空間一律算 pos**(部分評量列式本身計分,不可丟)。不確定是印好的還是要寫的 → 套用最高總則(收進來 + `needs_human`)。

3. **重複確認格**:同一答案在卷面重複出現的純確認格,只算一格。

4. **純展示性子題**:完全無作答需求、純說明/展示的子題,不要拆出 pos。

**規則收束句(再次提醒)**:只有確定「學生／老師會用筆寫進去的空格 / 圈選格」才算 pos;確定「不是」才套用上面四條剔除;**只要不確定,一律收進來 + 標 `needs_human`,絕不靜默丟。**
```

### 1.4 Validation Rules(server 端,Layer 3 由 Claude Code 落地)

| 條件 | 規則 | retry? |
|---|---|---|
| C1 self_check_consistent | `phase_1_structure.detected` 三個 count 跟 `structure.totals` 一致 | retry 1 |
| C2 pos_id_regex | 所有 `pos_id` 符合 `^Q\d+-\d+-[a-z]$` 規約 | retry 1 |
| C3 page_number_valid | 每個 big_question 的 `page_number` 是 1 或 2 | retry 1 |
| C4 kind_valid | 每個 pos 的 `kind` 在 **3 種集合內**(`number / checkbox / match_from`,v0.9 加 `match_from`) | retry 1 |
| C5 type_valid | 每個 sub_question 的 `type` 在 **6 種集合內**(`fill_with_printed_hint / fill_blank / fill_then_check / circle_choice / matching / unknown`,v0.9 加 `matching`);**不可硬塞**,遇新題型必標 unknown(對齊 v0.3 拍板 #1) | retry 1 |
| C5b unknown_type_has_flag | `type="unknown"` 的 sub_question 必須在 `extraction_notes.flagged_items[]` 出現對應紀錄(`reason="unknown_type"`,`scope="sub_question"`,`sub_q_id` 對齊) | retry 1 |
| C5c flagged_reason_valid | 每筆 `flagged_items[].reason` 必在 3 種集合內(`unknown_type / ambiguous_pos_count / other`);`scope` 必在 4 種集合內(`structure / big_question / sub_question / pos`) | retry 1 |
| C6 no_expected_field | pos 沒有 `expected` 欄位(防 Pass 1 越權抽答案)| retry 1 |
| **C1b totals_canonical**(v0.6 新增) | AI 自報 totals(`big_questions / sub_questions / answer_positions`)必須等於實際 emit leaf 數;不等時**不 BLOCK**,server 端自動 canonicalize `phase_1_structure.detected` + `structure.totals` = leaf 真實數,並在 `extraction_notes.flagged_items[]` 加 system flag(`scope="structure"`、`reason="totals_canonicalized"`、detail 含 reported/actual/delta);對應 Day 3 三份樣本 3/3 都中 — 強信號 | **FLAG 不 retry**(BLOCK 會卡死每份卷;canonicalize 後保留 audit 軌跡)|
| **C1c scoring_pos_check**(v0.7 新增 Case 1「格」)| 對每個 `big_question`,若 `scoring.per_unit_type == "格"` 且 `per_unit_points` 為 int:`derived_pos = total_points / per_unit_points`;若**除不盡** → flag `reason="scoring_not_divisible"`(跳過 pos 檢查);若 `derived_pos ≠ 實際 emit leaf pos 數` → flag `reason="pos_count_mismatch_with_scoring"`(detail 含 derived/actual/delta);scope=`big_question` | **FLAG 不 retry / 不 canonicalize**(v0.7 先觀察可靠度,Phase 2 留未來) |
| **C1c scoring_sub_q_check**(v0.7 新增 Case 2「小題」)| 對每個 `big_question`,若 `scoring.per_unit_type == "小題"`:`derived_sub_q = total / per_unit`;除不盡 → `scoring_not_divisible`;不符 → `sub_q_count_mismatch_with_scoring`(對應「s3 Q1-5 phantom 多 sub_q」那類)| **FLAG 不 retry / 不 canonicalize** |
| **C1c scoring_single_pos**(v0.7 新增 Case 3 null)| 若 `per_unit_type == null`(只給總分,代表沒分小題):預期該大題只有單一 pos;若實際 emit > 1 → flag `reason="single_pos_expected_but_multiple"` | **FLAG 不 retry / 不 canonicalize** |
| **C1c scoring_total_check**(v0.7 新增 防呆 2)| 卷面所有 `big_question.scoring.total_points` 加總應 = 預期滿分 100(對齊 Sprint A 鎖定 #3);不等 → flag `reason="scoring_total_mismatch"`(scope=structure);**雙用途**:既驗算術也驗「抽配分」這件事本身有沒有漏抓 | **FLAG 不 retry** |
| **driver_fallback_self_check**(v0.7.1 新增 — caller-side,**非 validator 規則**)| **位置**:不在 `validatePass1Output()` 內,而在 `runWithRetry` **之外**的 caller(server/index.js Pass 1 route + driver `runPass1`)`if (!result.success)` 分支內。**precondition 4 條全中才觸發**:(1) `!result.success` (2) `result.validation?.kind === 'self_check_inconsistent'`(C1 兩次 retry 都 self_check fail)(3) `result.parsed?.structure?.big_questions?.length > 0`(parsed 完整)(4) `hasFullC1cEndorsement(result.parsed) === true`(每個 big_q 都被 scoring **主動覆蓋驗證**且全對 + 加總 = 100;比 `validateC1c().ok` 嚴 — sci 沒被驗的 big_q 視為「沒人替它背書」)。**觸發行為**:跳過 BLOCK,push `driver_fallback_self_check` system flag(scope=structure,detail 記 detected/totals/leaf + retry 次數)+ log 一筆 `result_status='fallback_success'` record(`validator_failure='self_check_inconsistent'`)+ 接 success path(canonicalize / applyC1cFlags / DB / flag store / return ok:true)。**不觸發行為**:維持原 `return res.status(500)`。**對應 §8.17 s3 finding**:Pass 1 raw 結構意外對齊 round 2 真實但 self_check 內部不一致 → driver fail → v0.7.1 用 C1c scoring 全結構背書放行 | **FLAG 不 retry**(本身就是 caller fallback,不在 retry loop 內);**Pass 2 不對稱實作**(YAGNI + Pass 2 缺對等 ground truth 背書)|

---

## 2. Pass 2 — 從標準答案填 expected

### 2.1 Input

- **1 張圖**:**單頁**標準答案卷照片(本卷答案卷為單頁,跟空白卷 2 頁不對稱)
- **1 份 Pass 1 structure**(已經過人工複核過的 v1,作為 input reference;含 Page 1 + Page 2 所有 pos)
- ⚠️ **單頁答案卷可能漏空白卷後段**(例:答案卷只列 Page 1 的題目,Page 2 的大題完全沒列);漏的 pos 一律 `expected=null + flag`,**禁止從題目印刷字 / 相似題型 / 常識推測**(對齊 failure mode #26 + 使用者 2026-06-01 拍板 ii)

### 2.2 Output JSON Schema

```json
{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_2_expected_extraction",

  "phase_1_structure_alignment": {
    "pass1_totals": {
      "big_questions": <int,= Pass 1 totals,不寫死>,
      "sub_questions": <int,= Pass 1 totals>,
      "answer_positions": <int,= Pass 1 totals>
    },
    "covered_pos_count": <int,答案卷上實際看到題號 + 抽到 expected 的 pos 數>,
    "missing_pos_count": <int,Pass 1 列了但答案卷沒涵蓋的 pos 數>,
    "matches_pass1_set": <true | false,covered + missing 是否 = pass1_totals.answer_positions>,
    "alignment_explanation": "<說明,例:答案卷單頁覆蓋 Qa-Qb 共 N 個 pos,Page 2 的 Qc 整大題未涵蓋,M 個 pos 全標 null>"
  },

  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "...",
        "page_number": 1,
        "sub_questions": [
          {
            "sub_q_id": "Q1-1",
            "label": "1-(1)",
            "type": "fill_with_printed_hint",
            "answer_positions": [
              {
                "pos_id": "Q1-1-a",
                "kind": "number",
                "notes": "<原樣複製自 Pass 1>",
                "expected": { "mode": "exact", "value": "<從答案卷筆跡讀到的值>" }
              }
            ]
          }
        ]
      }
    ],
    "totals": {
      "big_questions": <int,= Pass 1 totals>,
      "sub_questions": <int,= Pass 1 totals>,
      "answer_positions": <int,= Pass 1 totals>
    }
  },

  "extraction_notes": {
    "summary": "<整體說明,例:答案卷單頁覆蓋 Page 1 全部,Page 2 的某大題未涵蓋,該大題所有 pos 標 null>",
    "flagged_positions": [
      {
        "pos_id": "<例:Q4-1-a>",
        "reason": "missing_from_answer_key",
        "detail": "答案卷單頁未列該題號,可能單頁版只涵蓋前段"
      },
      {
        "pos_id": "<例:Q2-1-c>",
        "reason": "illegible",
        "detail": "字跡模糊,看不清是 5 或 6"
      }
    ]
  }
}
```

**`flagged_positions[].reason` 限定集合**(server validator C6 檢查):

| reason | 用途 |
|---|---|
| `missing_from_answer_key` | 答案卷上完全沒看到該題號(漏題,常見於單頁答案卷漏第 2 頁) |
| `blank` | 該題號有出現但對應位置空白(老師未填) |
| `illegible` | 字跡模糊 / 無法辨識 |
| `ambiguous` | 看到多個候選但無法判定哪個是標準答案 |
| `matching_ambiguous` (pass2-v0.6 新增,僅 kind="match_from" 適用) | 連連看標準配對無法判定(答案卷未涵蓋該題、配對線交叉看不清、左項旁未連線 / 未標 label、或 desc 比對有多個候選);對齊 docs/SPEC_matching_pipeline.md §3 |
| `coverage_canonicalized` | **system-generated only(v0.6 新增,AI 不可主動使用)**;C7b 在 server 端 validate 通過後自動加:AI 自報 covered_pos_count / missing_pos_count 跟實際 non-null / null 數不符時,canonicalize 為實際數,並加此 flag(`pos_id=null` structure-level)留 audit 軌跡;對應 Day 3 s3 樣本 AI 自報 covered=30 vs 實際 33 的 -3 缺口 |
| `other` | 其他,detail 必填具體說明 |

### 2.3 Prompt Text 草稿

```text
【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。
完全禁止 JSON 前後任何文字 / markdown wrapper。

---

你是一個專業的標準答案抽取助手。你的任務是看一張「**單頁**標準答案卷」的圖片,依照給定的 Pass 1 structure(pos_id 清單已釘死,含空白卷 Page 1 + Page 2 所有 pos),為每個 pos 抽出對應的 expected,輸出補完的 structure。

⚠️ **重要不對稱**:空白卷是 2 頁拼接(Pass 1 抽出的),答案卷是**單頁**,**單頁答案卷可能只涵蓋部分題目**(例:只列 Page 1 範圍的題,Page 2 的大題在答案卷上完全沒出現)。漏的 pos 必須誠實標 `expected=null + flag`,**絕對禁止從題目印刷字 / 相似題型 / 自己的常識推測**(對齊 failure mode #26 防範)。

【輸入資料】

1. 1 張**單頁**標準答案卷圖片
2. Pass 1 structure(在訊息後面的文字裡),含每個 pos_id + kind + notes + page_number,但 expected 欄位為空

【任務:三個 Phase 必須依序執行,任一 Phase 失敗都要繼續輸出】

──────────────────────────────────────
Phase 1:對齊 Pass 1 結構(structure_alignment by 題號,**不數總數**)
──────────────────────────────────────

- **不要從答案卷圖片重新數 big_questions / sub_questions / answer_positions 總數**(答案卷單頁可能不完整,數出來的數字無意義)
- 改成:在答案卷圖片上逐題號(例如 1-(1)、2-(3)、3-(2))找出現的題號,跟 Pass 1 structure 的 (big_q_id, sub_q_id) 配對
- 統計 `covered_pos_count` = 答案卷上看到題號的 pos 數
- 統計 `missing_pos_count` = Pass 1 列了但答案卷沒涵蓋的 pos 數
- `matches_pass1_set` = (covered + missing == pass1_totals.answer_positions)?
- 在 `alignment_explanation` 簡述覆蓋情況(例:「答案卷單頁覆蓋 Qa-Qb 共 N 個 pos,Page 2 的 Qc 整大題未涵蓋,M 個 pos 全標 null」)
- 即使 missing_pos_count > 0,**仍必須繼續做 Phase 2/3**,把漏的 pos 用 expected=null 輸出

──────────────────────────────────────
Phase 2:逐位置抽 expected(**題號回填**,不靠頁面位置)
──────────────────────────────────────

對 Pass 1 structure 的每個 pos(順序按 Pass 1):

(a) **以題號 (big_q_id, sub_q_id) 為唯一回填依據**,在答案卷圖片上找對應題號;不靠頁面位置(因為答案卷可能省略原始排版)
(b) 找到題號後,在該題號區域內找對應 pos(用 Pass 1 的 notes 描述的物理特徵輔助,例如「第 3 格」、「圖形 a」)
(c) 抽出標準答案:
  - kind="number" → 抽該位置寫的數字或文字,放進 expected.value
    - **預設用 exact**:expected = { "mode": "exact", "value": "30" }
    - **acceptable mode 預設不啟用(v0.4 §5 Q4 拍板)**:即使你看到答案卷上有兩種寫法,**先以你判斷最像標準答案的那個為 exact**;`acceptable` 欄位保留在 schema 但 Pass 2 預設不主動填,留人工複核 UI 端逐格決定是否開啟
    - **例外**:**只有**當答案卷上「明確同時列出兩種同等合法的標準答案」(例:旁邊老師寫了「或 cm」+ 框圈兩個)才用 `acceptable`;有疑慮一律用 `exact`
  - kind="checkbox" → 看該位置該圈 / 該打勾,放進 expected:
    - 該圈:expected = { "mode": "checkbox", "expected": "checked" }
    - 不該圈:expected = { "mode": "checkbox", "expected": "unchecked" }
  - kind="match_from" (v0.6 新增,連連看左欄項目;**僅當 sub_q.type="matching" 時 Pass 1 才會出現此 kind**) → 抽該左欄項目應該連到右欄哪個 label:
    - **資料來源**:Pass 1 structure 已給你 `sub_q.right_options: [{label, desc}, ...]` 和 `pos.left_item`(左欄項目簡描);你需要從標準答案卷讀出「左欄項目 X 配對到右欄項目 Y」(可能是答案卷畫了連線,也可能是答案卷在左項旁標了 label / 編號),然後 **target 必須用 Pass 1 right_options 的 label**(不是 desc、不是你自己重新編號)
    - **一對一(預設)**:expected = { "mode": "matching", "target": "A" }(target 是 right_options.label 之一)
    - **多對 edge case**(極少見,左欄項目連到多個右欄項目):expected = { "mode": "matching", "targets": ["A", "C"] } + 同步在 `extraction_notes.flagged_positions[]` 加一筆 `reason="other"`,detail 寫明「matching 多對 edge case」;**本期只 flag,不保證準確**
    - **比對 desc 找 label**:若答案卷以圖形 / 文字呈現右欄項目(沒寫 label),用 Pass 1 `right_options[].desc` 找最匹配的那個項目的 label;**desc 模糊或多個候選 → 走無法判定(下一條)**
    - **無法判定**:答案卷沒涵蓋這題、左項旁未連線 / 未標 label、配對線交叉到看不清、或匹配到 desc 不明確 → expected=null + `extraction_notes.flagged_positions[]` reason=`"matching_ambiguous"`(下方嚴禁幻覺第 5 條)

辨識規則:
- 標準答案卷上的答案可能用紅筆 / 藍筆 / 黑筆寫,要區分「印刷字」(題目本身)與「答案筆跡」
- 印刷字不抽(那是題目)
- 答案筆跡才抽

【嚴禁幻覺(對齊 failure mode #26 + 使用者 2026-06-01 拍板第 ii 條)】

下列情況一律 `expected=null` + 在 `extraction_notes.flagged_positions` 加一筆結構化紀錄:

1. **答案卷上完全沒看到該題號**(常見於單頁答案卷漏 Page 2 題目)→ `reason="missing_from_answer_key"`
2. **題號有出現但對應位置空白**(老師沒填)→ `reason="blank"`
3. **字跡模糊無法辨識** → `reason="illegible"`
4. **看到多個候選無法判定** → `reason="ambiguous"`
5. **matching 標準配對無法判定**(v0.6 新增,僅 kind="match_from" 適用)→ `reason="matching_ambiguous"`(用於連連看:答案卷未涵蓋該題、配對線交叉看不清、左項旁未連線 / 未標 label、或 desc 比對有多個候選)

**絕對禁止**:
- 從題目印刷字推測答案(例:看到「29 _ 31」就猜「30」)
- 從相似題型套用答案(例:Q1-1 是「+1 遞增」,就推 Q4-1 也是「+1 遞增」)
- 從自己的常識 / 訓練資料推測(例:看到「水的沸點」就答「100」)
- 即使覺得「答案很明顯」,**只要答案卷上沒有筆跡,就標 null**

──────────────────────────────────────
Phase 3:輸出補完 structure
──────────────────────────────────────

按 Pass 1 同樣的階層結構輸出,每個 pos 補 expected(找到的填值,沒找到的填 null);其他欄位(pos_id / kind / notes / type / label / page_number)**原樣複製自 Pass 1,不要修改**。

【關鍵辨識規則】

- pos_id 必須跟 Pass 1 **完全一致**(集合 + 順序),包含答案卷上沒出現的 pos(以 expected=null 形式輸出)
- 不要新增 pos、不要省略 pos
- 不要修改 Pass 1 的 pos_id / kind / notes
- 找不到的 pos 用 expected=null + 在 `extraction_notes.flagged_positions` 加結構化紀錄,**不省略**

【輸出格式】

{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_2_expected_extraction",
  "phase_1_structure_alignment": {
    "pass1_totals": { "big_questions": <int>, "sub_questions": <int>, "answer_positions": <int> },
    "covered_pos_count": <int>,
    "missing_pos_count": <int>,
    "matches_pass1_set": <true|false>,
    "alignment_explanation": "<string>"
  },
  "structure": {
    "big_questions": [
      {
        "big_q_id": "Q1",
        "label": "...",
        "page_number": <1|2>,
        "sub_questions": [
          {
            "sub_q_id": "Q1-1",
            "label": "1-(1)",
            "type": "fill_with_printed_hint",
            "answer_positions": [
              {
                "pos_id": "Q1-1-a",
                "kind": "number",
                "notes": "<copy from Pass 1>",
                "expected": <見 Phase 2 規則,或 null>
              }
            ]
          }
        ]
      }
    ],
    "totals": { "big_questions": <int>, "sub_questions": <int>, "answer_positions": <int> }
  },
  "extraction_notes": {
    "summary": "<string,整體說明>",
    "flagged_positions": [
      { "pos_id": "<...>", "reason": "<missing_from_answer_key | blank | illegible | ambiguous | matching_ambiguous | other>", "detail": "<string>" }
    ]
  }
}

【expected 各 mode 範例(v0.6 加 matching)】

- exact:   { "mode": "exact", "value": "30" }
- acceptable: { "mode": "acceptable", "values": ["30", "30.0"] }
- checkbox: { "mode": "checkbox", "expected": "checked" }
- matching 一對一: { "mode": "matching", "target": "A" }
- matching 多對 edge case: { "mode": "matching", "targets": ["A", "C"] }(+ flag)

【error 輸出格式】

{ "schema_version": "sprint-b-v1", "ai_pass": "pass_2_expected_extraction", "error": "BLUR", "reason": "..." }
{ "schema_version": "sprint-b-v1", "ai_pass": "pass_2_expected_extraction", "error": "NOT_ANSWER_KEY", "reason": "圖片看起來不是標準答案卷" }

【嚴格規則】

- pos_id 必須跟 Pass 1 完全一致(集合 + 順序);**答案卷上沒出現的 pos 也要列出,用 expected=null**
- expected.mode 合法值:"exact" / "acceptable" / "checkbox" / "matching"(v0.6 加 matching);或 expected 整個 = null
- expected.mode="exact" → 必有 expected.value(string)
- expected.mode="acceptable" → 必有 expected.values(string array,≥ 2 條目)
- expected.mode="checkbox" → 必有 expected.expected("checked" 或 "unchecked")
- expected.mode="matching"(v0.6 新增,僅 kind="match_from" 適用)→ 必有 expected.target(string,Pass 1 right_options.label 之一)**或** expected.targets(string array,≥ 2 條目,僅多對 edge case;同時必加 reason="other" flag);target / targets 二擇一,不可同時填
- **matching ↔ match_from 強對應**:expected.mode="matching" 只能用在 kind="match_from" 的 pos;kind="match_from" 的 pos 若不是 null 則 mode 必為 "matching"(不可塞 exact / acceptable / checkbox 充數)
- 找不到 / 答案卷沒涵蓋 → expected=null + extraction_notes.flagged_positions 加一筆 + reason 必在 6 種集合內(v0.6 加 matching_ambiguous)
- 不修改 Pass 1 的 pos_id / kind / notes / right_options / left_item
- structure.totals 跟 Pass 1 一致
- **嚴禁幻覺**:不可從印刷字 / 相似題型 / 常識推測 expected.value / expected.target
```

### 2.4 Validation Rules(server 端,Layer 3 由 Claude Code 落地)

| 條件 | 規則 | retry? |
|---|---|---|
| C1 pos_id_set_matches | Pass 2 輸出的 pos_id 集合 === Pass 1 集合(無增無減);**答案卷沒涵蓋的 pos 仍以 expected=null 形式輸出,集合不缺** | retry 1 |
| C2 pos_id_order_matches | Pass 2 順序跟 Pass 1 一致 | retry 1 |
| C3 expected_mode_valid | 每個 `expected.mode` 在 **4 種集合內**(`exact / acceptable / checkbox / matching`,v0.6 加 matching),或 `expected` 整個 = null | retry 1 |
| C4 expected_payload_consistent | mode="exact" 必有 value;mode="acceptable" 必有 values[];mode="checkbox" 必有 expected;**mode="matching"(v0.6 新增)必有 target (string) 或 targets (string array ≥ 2);二擇一不可同時填;且 Pass 1 對應 pos.kind 必為 "match_from"(matching ↔ match_from 強對應)** | retry 1 |
| C5 unchanged_pass1_fields | pos_id / kind / notes / type / label / page_number 跟 Pass 1 完全一致(v0.6 註:`right_options` / `left_item` 為 Pass 1 既有欄位,Pass 2 不修改;本 commit 暫不在 C5 加 server 端檢查,留 Pass 4 落地時若需要再加) | retry 1 |
| C6 null_pos_has_flag | expected=null 的 pos 必須在 `extraction_notes.flagged_positions` 出現,且 `reason` 在 **7 種集合**內(`missing_from_answer_key / blank / illegible / ambiguous / matching_ambiguous / coverage_canonicalized / other`,v0.6 加 matching_ambiguous) | retry 1 |
| C7 alignment_count_consistent | `covered_pos_count + missing_pos_count == pass1_totals.answer_positions` | retry 1 |
| C8 no_hallucination_guard | expected!=null 的 pos,人工複核時抽樣核對「值是否來自答案卷筆跡 / 非從印刷字或常識推測」;**此條 server 無法自動驗,留人工 UI 標記**(對應 §2.3 嚴禁幻覺段) | 人工 |
| **C7b coverage_canonical**(v0.6 新增) | AI 自報 `covered_pos_count` + `missing_pos_count` 必須等於實際 non-null + null pos 數;不等時**不 BLOCK**,server 端自動 canonicalize 為實際數,並在 `extraction_notes.flagged_positions[]` 加 system flag(`pos_id=null`、`reason="coverage_canonicalized"`、detail 含 reported/actual/delta);對應 Day 3 s3 樣本 AI 自報 covered=30 vs 實際 33 缺口 | **FLAG 不 retry** |

---

## 3. Failure modes 防範(從 Sprint A 經驗推 Sprint B)

### Pass 1 主要防範
| Sprint A failure mode | Pass 1 對應防範 |
|---|---|
| #25 `extraction_count_drift`(AI 拆題拍平,失序) | Phase 1 self-check + C1 retry 機制 |
| #22 `intra_question_structure_loss`(失去階層) | 強制 big_q → sub_q → pos 三層輸出 + page_number 必填 |
| #23 `silent_skip`(漏題) | totals 對齊 detected,缺一即 retry |
| #12(本 KICKOFF 新教訓)座標批改 | Pass 1 不批改,只拆 pos 結構,根本沒機會走座標批改 |

### Pass 2 主要防範
| Sprint A failure mode | Pass 2 對應防範 |
|---|---|
| #21 `incomplete_answer_extraction`(AI 抽到一半就停)| C1 pos_id 集合完全一致,缺一即 retry |
| #26 候選 `hallucinated_student_answer`(空白幻覺出答案)| (1) expected=null 必須在 `extraction_notes.flagged_positions` 加結構化紀錄 + reason 限定 5 種集合(C6);(2) Pass 2 prompt §2.3 多段強調禁從印刷字 / 相似題型 / 常識推測;(3) v0.2 拍板:單頁答案卷漏題時一律 null + `reason="missing_from_answer_key"`,不可掰 |
| #24 `judgment_without_reference` | Pass 2 不判對錯,只抽 expected;Sprint A v2 grading 才用此 expected 對照 |

### 3.5 本卷已知特例(v0.4 新增,第38回「九、幾月幾日星期幾」)

**量測卷結構**(僅供對照,prompt / schema 不寫死,結構仍 TBD-by-Pass-1):

| 大題 | 內容 | pos 數 | 預期 type | Page |
|---|---|---|---|---|
| ① | 填空 | 6 | `fill_blank` / `fill_with_printed_hint` | 1 |
| ② | 9 填空 + 4 月曆圈星期四 | 13 | 9 個 `fill_blank` + **②(1) 4 格月曆圈標 `unknown`** | 1 |
| ③ | 填空(含月曆題提示) | 9 | `fill_blank` / `fill_with_printed_hint` | 2 |
| ④ | 排序填 1-5 | 5 | `fill_blank` | 2 |

合計 **33 pos / 100 分**;大題編號連續 ①②③④ 跨頁;對齊 §5.1 Q3 拍板 A(大題延續 + page_number)。

**特例 1:②(1)「在月曆上圈星期四」— 預期 unknown + flag**

- **狀況**:這是 Sprint A 凍結 4 種 type 集合外的新題型(類 checkbox 但格數要從月曆動態算,Pass 1 無法從空白卷可靠列舉)
- **Pass 1 預期行為**:標 `type="unknown"` + 在 `extraction_notes.flagged_items[]` 加 `reason="unknown_type"`(對齊 §1.3 Phase 2 (d) + §1.4 C5/C5b/C5c + v0.3 拍板 #1 + v0.4 §5.1 Q2 拍板 A)
- ✅ **這是預期行為,不是 bug**:Pass 1 在這題標 unknown + flag 屬於正確行為,**收尾條件不該因此判 fail**
- **人工複核時決定(2 選 1)**:
  1. **建成 checkbox 集合**:把該題擴展為若干 `kind="checkbox"` pos,每格代表「該星期四是否要圈」;type 從 unknown 改人工新增(例 `circle_calendar`,留 Sprint C 評估是否擴 type 集合)
  2. **排除該題自動批改**:把該 sub_question 標 `auto_grade_excluded=true`(欄位 v0.4 暫不定義,待 Day 2 落地時設計),Pass 2 跳過 expected 抽取,結算時不計入自動批改分數
- **Sprint B 不擴 type 集合**:對齊 §5.1 Q2 拍板 A 凍結 4 種;**累積此類題頻率到 `logs/sprint-b-b1-runs.jsonl` 量測紀錄,留 Sprint C 評估是否需要新增 type**

**特例 2:③ 5 月曆內印刷字「校外教學」— 不算 pos**

- **狀況**:題目 ③ 5 給了一張月曆,月曆裡某天印好「校外教學」幾個字(題目提示);這幾個字**是印刷字,不是學生要填的 pos**
- **Pass 1 預期行為**:**不算 pos**,只在該 sub_question.notes 或對應 pos.notes 內描述該月曆的物理結構即可;不要為「校外教學」另開 pos
- **對齊**:§1.3 Phase 2 (c) v0.4 新增提醒「印刷文字不算 pos」

**監測指標(收尾條件用,對齊 §7 step 4)**:

**4 個第一級指標必並列(Day 3 報告不可省任一個 — v0.5 新增防自欺)**:

1. **涵蓋率 coverage**:`auto 處理 pos 數 / 總 pos 數`
   - "auto 處理" = Pass 1 抽到 + Pass 2 抽到 expected(`type != unknown` AND `expected != null` AND `auto_grade_excluded != true`)
   - 例:本卷 33 pos,②(1) 4 圈 unknown → auto 處理 = 33 - 4 = 29;**coverage ≈ 29/33 ≈ 88%**

2. **needs_human 率**:`(unknown + 排除 + 答案卷漏的 pos 數) / 總 pos 數`
   - 包含:type=unknown 跳過、`auto_grade_excluded=true` 排除、Pass 2 expected=null
   - 例:本卷 ②(1) 4 圈 unknown → **needs_human ≈ 4/33 ≈ 12%**
   - **coverage + needs_human ≈ 100%**(分母對齊,總 pos 數)

3. **結構準確度 ≥ 95%**:Pass 1 抽出的 pos 集合 vs 人工複核後的 pos 集合
   - ✅ **②(1) 標 unknown + flag** 算正確處理,**不扣分**
   - ✅ **月曆印刷字「校外教學」不算 pos** 也算正確處理,**不扣分**

4. **expected 準確度 ≥ 95%**:Pass 2 抽出的 expected vs 人工複核標準答案
   - 分母 = auto 處理 pos 數(扣除 unknown / 答案卷未涵蓋 / 排除)
   - ✅ **答案卷未涵蓋的 pos** 不計入分母(對齊 v0.2 §2.3 嚴禁幻覺)
   - ✅ **type=unknown 的 sub_question** 跳過 expected 抽取,不計入 expected 分母

⚠️ **不可只報剔除 unknown 後的準確度(v0.5 防自欺)**:若分開報,可能會以「expected 準確度 100%」自欺,實際 50% 要人工處理 — Sprint C 規模化估算會錯。**4 個必須一起報**才能誠實反映「自動化能涵蓋多少 + 涵蓋的部分多準」。

---

## 4. 跨頁處理 + 量測紀錄設計(對齊 KICKOFF §7.2 + 使用者 2026-06-01 拍板第 4 條)

### 4.1 圖檔拼接(僅 Pass 1)

- **Pass 1**:對齊批改流程選項 α + 方案 1。server 端把空白卷 Page 1 + Page 2 兩張 JPG **垂直拼接**為 1 張(上半 = Page 1 / 下半 = Page 2)→ 餵 Anthropic API
- **Pass 2**:**答案卷為單頁,不拼接**,直接餵單張 JPG;不適用 §4.2 分頁指令
- 拼接邏輯放 server 端(讀 storage URL → sharp 拼接 → base64 → API)
- token cost 預估:**v0.2 不寫死數字**(對齊使用者拍板 i),Day 2-3 真跑時用 Anthropic API response 的 `usage` 對(Sonnet 4.6 input / output / cache 單價當下查 + 寫進量測 record,見 §4.4)

### 4.2 Prompt 分頁指令(僅 Pass 1)

- Pass 1 prompt 內強制提示:「圖片上半 = Page 1 / 下半 = Page 2」
- Pass 1 pos_id 順序紀律:Page 1 全部 → Page 2;同 page 從上到下從左到右
- big_question.page_number 必填(1 或 2)
- **Pass 2 不適用**:答案卷單頁,pos 回填靠**題號 (big_q_id, sub_q_id)**,不靠頁面位置(見 §2.3 Phase 1-2)

### 4.3 baseline_test row 跨頁儲存(僅 Pass 1 相關)

- per KICKOFF §1.1 跨頁整合,3 方案之一,Claude Code Day 2-3 測完 cost 後再拍
- 本 prompt 草稿不預設,只說:
  - Pass 1 input 為 2 頁拼接圖,預期 1 個 blueprints row 含 2 個 page
  - Pass 2 input 為單頁答案卷,直接餵,跟 blueprints row 的 2 個 page 對齊靠題號

### 4.4 量測紀錄(JSONL,**不動 DB schema**)

對應使用者 2026-06-01 拍板第 4 條。Day 2-3 量測階段,**不動 DB schema**,只用 server 端 `console.log(JSON.stringify(record))` + tee 到 `logs/sprint-b-b1-runs.jsonl`,人工讀。

**每筆 run record schema**:

```jsonc
{
  "pass_name": "pass_1_pos_extraction" | "pass_2_expected_extraction",
  "prompt_version": "<string,例:pass1-v0.2 / pass2-v0.2;Pass 1 跟 Pass 2 各自版本>",
  "blueprint_id": "<string,單元 ID / blueprint UUID;v0.2 階段可暫用 logical key 如 sprint-b-paper-1>",
  "attempt_idx": "<int,1 起算,含 validator retry>",
  "started_at": "<ISO timestamp>",
  "finished_at": "<ISO timestamp>",
  "duration_ms": "<int,只算 API call,不含 server pre/post>",
  "model": "claude-sonnet-4-6",
  "input_tokens": "<int,from response.usage.input_tokens>",
  "output_tokens": "<int,from response.usage.output_tokens>",
  "cache_read_tokens": "<int,from response.usage.cache_read_input_tokens,若無 caching = 0>",
  "cache_creation_tokens": "<int,from response.usage.cache_creation_input_tokens,若無 = 0>",
  "cost_usd": "<number,真跑時用當下 Sonnet 4.6 單價算;v0.2 不寫死公式>",
  "cost_twd": "<number,= cost_usd * 即期匯率;v0.2 不寫死>",
  "result_status": "success | retry_success | validator_fail | api_error",
  "validator_failure": "<C1..Cn 哪一條,若 validator_fail;否則 null>"
}
```

**人工複核時間(碼錶,不從時間戳推 — v0.4 防呆條款)**:

⚠️ **禁止用「DB 時間戳差值」推算人工複核時間**(例如 `blueprint.created_at → reviewed_at` 的時間差)— 那是**牆鐘時間**,使用者中途離開(開會 / 吃飯 / 切換上下文)會把空白時段算進去,**不等於實際工作時間**,會嚴重高估人工成本,污染收尾條件 + 未來 Sprint C 規模化估算的人工經驗值。

**正確做法**(分兩端,明確區分):

| 來源 | 怎麼記 | 註記 |
|---|---|---|
| **AI 端時間** | `duration_ms`(§4.4 record 內;每次 API call 從 server `performance.now()` 起算到 response 收完) | 乾淨,不受使用者離開影響 |
| **人工端時間** | **使用者用碼錶記「實際動手的分鐘數」**;中途離開要暫停;**分 Pass 1 / Pass 2 兩段獨立計** | server **絕不從 DB 時間戳推**;Day 3 報告由使用者**手填兩個數字**(`pass1_human_minutes` / `pass2_human_minutes`)進 `SPRINT_B_DAY3_RESULTS.md` |

**為什麼特別寫這條**:防未來 agent / Day 2 落地者「為了自動化方便」改用時間戳差值取代碼錶 — 那會把使用者離開時段算進工作時間,造成「人工複核 1 份 = 4 小時」這類嚴重失真結論,以後 Sprint C 估算規模化人力會錯。

**v0.4 不擴 UI**(若要 UI 端內建碼錶按鈕 / 暫停按鈕,留 Day 3 量測再說)。

**Day 3 報告**:量測完手工 `cat logs/sprint-b-b1-runs.jsonl | jq '...'` 算 sum(duration_ms) / sum(cost_twd) per pass,寫進 `SPRINT_B_DAY3_RESULTS.md`(暫定檔名,等 Day 3 真要寫時建)。

**Day 3 報告必含 4 個第一級指標(v0.5 新增,對齊 §3.5)**:

⚠️ **不可只報「剔除 unknown 後的 expected 準確度」**(自欺);下面 4 個必須並列:

| 指標 | 公式 | 計算來源 |
|---|---|---|
| 1. **涵蓋率 coverage** | `auto_processed_pos / total_pos` | 從 Pass 1 + Pass 2 輸出聚合;`auto_processed` = `type != "unknown"` AND `expected != null` AND `auto_grade_excluded != true` |
| 2. **needs_human 率** | `(unknown_pos + excluded_pos + null_expected_pos) / total_pos` | 同上反算;**coverage + needs_human ≈ 100%** |
| 3. **結構準確度** | `correct_structure_pos / total_pos` | Pass 1 結構 vs 人工複核;標 unknown + flag 算 correct(對齊 §3.5 監測指標 3) |
| 4. **expected 準確度** | `correct_expected / auto_processed_pos` | Pass 2 expected vs 人工複核;**分母 = auto_processed**(不含 unknown / 排除 / null) |

(對齊 §3.5 監測指標;**4 個一起報才能誠實反映**「自動化能涵蓋多少 + 涵蓋的部分多準」)

### 4.5 Flag 結構化紀錄(對齊上輪要求 + 本輪追加)

**v0.2 落地位置**:`structure.extraction_notes.flagged_positions[]`(見 §2.2 schema)

**為什麼結構化**:
- v0.1 原本 `extraction_notes` 是 free-text string,程式無法 query / aggregate
- v0.2 改成 `{ summary, flagged_positions: [{ pos_id, reason, detail }] }`,server 端可:
  - 對 `reason="missing_from_answer_key"` 算覆蓋率
  - 對 `reason="illegible" | "ambiguous"` 自動 surface 到人工複核 UI
  - Day 3 報告自動算「漏題 / 字跡不清 / 多選候選」三類比例

**`reason` 限定集合**:
- **Pass 1 `flagged_items[].reason`**:`unknown_type / ambiguous_pos_count / other`(對齊 §1.2 + §1.4 C5c,v0.3 新增)
- **Pass 2 `flagged_positions[].reason`**:`missing_from_answer_key / blank / illegible / ambiguous / other`(對齊 §2.2 + §2.4 C6)

**儲存層 flag record schema(v0.3 新增,對齊 Sprint C 收件匣前置)**:

AI 輸出格式(Pass 1 用 `flagged_items[]` + scope 欄位 / Pass 2 用 `flagged_positions[]`)**維持不動**;server 落地時把每筆 AI flag 轉成下面這個內部 row 結構儲存(v0.3 階段先 JSON 檔,通過收尾條件後再評估上 DB):

```jsonc
{
  "flag_id": "<UUID,server 端生成>",
  "blueprint_id": "<string,對應 blueprints row / 單元 ID>",
  "page_number": "<int | null,1 或 2;structure-level / 跨頁 flag = null>",
  "pos_id": "<string | null,例 Q1-1-a;structure / sub_question-level flag = null>",
  "sub_q_id": "<string | null,例 Q4-2;pos-level flag = null>",
  "source": "pass1" | "pass2",
  "reason": "<Pass 1 reason 集合 或 Pass 2 reason 集合>",
  "detail": "<string,AI 輸出的細節>",
  "status": "pending" | "resolved" | "ignored",
  "resolution": "<string | null,人工複核後寫;status=pending 時 = null>",
  "created_at": "<ISO timestamp,server 落地時間>"
}
```

- `status` 預設 `pending`,人工複核 UI 標 resolved / ignored 時更新
- `page_number` 從 Pass 1 structure 的 `big_question.page_number` 對回,或從 pos_id 推(Pass 2 全部對齊 Pass 1)
- 目的:**未來 Sprint C 收件匣用一句查詢就接上**,例如:
  ```sql
  SELECT * FROM flags
  WHERE status = 'pending'
  ORDER BY blueprint_id, page_number NULLS LAST, pos_id NULLS LAST;
  ```
- v0.3 階段仍**不建跨單元 UI**(留 Sprint C),只把儲存結構備好

**明確留 Sprint C(v0.3 仍不做)**:
- ❌ **跨單元 flag 收件匣 UI**(把所有單元 flag 集中一個 dashboard 給老師看):留 Sprint C
- v0.3 / B1 階段只做「**單份 blueprint 的 flag 跟著 blueprint row 走**」,各自獨立檢視 + 上面 row schema 儲存
- B1 落地時 server 只負責「把 flagged_items / flagged_positions 結構化轉成 row 存」,**不建跨單元聚合視圖**

---

## 5. 開放問題(等使用者拍板,Layer 2)

| # | 問題 | 候選 | 我的推薦 + 理由 |
|---|---|---|---|
| Q1 | pos.notes 詳細度 | (A) 對齊 Sprint A seed 那種「物理位置 + metadata + 推導邏輯」豐富版 / (B) 簡化僅「物理位置」 | **(A) 豐富版** — Sprint A seed notes 證實對人工複核很有用,B 流程同樣需要這個資訊 |
| Q2 | type 集合擴展策略 | (A) 凍結 Sprint A 4 種(`fill_with_printed_hint` / `fill_blank` / `fill_then_check` / `circle_choice`),遇新題型只在 label flag / (B) AI 可自由命名新 type | **(A) 凍結** — Sprint B 是「同單元同題型擴展」(失誤 #14),跨題型留 Sprint C;Sprint B 內出現新 type 屬意外,要 flag 不是擴 |
| Q3 | 跨頁 pos_id 命名 | (A) 大題編號跨頁延續(Page 1 Q1-Q3 / Page 2 Q4-…),用 page_number 欄位區分 / (B) pos_id 加 page prefix(P1Q1-1-a) | **(A) 延續編號 + page_number 欄位** — pos_id 命名規約 Q<X>-<Y>-<letter> 是 Sprint A 鎖定的禁區(§1.3),不該加 prefix 破壞 |
| Q4 | Pass 2 主動推薦 acceptable mode? | (A) Prompt 主動鼓勵 AI 看到多種合理答案就用 acceptable / (B) 預設只用 exact / checkbox,acceptable 留 Sprint C | **(B) 留 Sprint C** — Sprint A pivot-23-paper seed 全用 exact / checkbox,acceptable 從沒實測過;Sprint B 主軸是「規模化」不是「題型擴展」 |
| Q5 | Pass 1 + Pass 2 retry 上限 | (A) 各 retry 1 次(對齊 Sprint A v2 validator)/ (B) 各 retry 2 次(Pass 1/2 比 grading 更難) | **(A) retry 1 次** — 對齊 Sprint A 既有 dispatch 邏輯;每多 1 retry = +~NT$ 4.2,預算 gate NT$200 內 retry 太多會超 |
| Q6 | schema_version 命名 | (A) `sprint-b-v1`(全新)/ (B) `sprint-a-v2`(對齊 INTERFACE_CONTRACT §10.2 既有銜接)| **(A) `sprint-b-v1`** — Sprint B 新增的 Pass 1 / Pass 2 是 Sprint A 沒有的工作流,給新 schema_version 比較清楚;`sprint-a-v2` 留給配分相關擴展(對齊 INTERFACE_CONTRACT §10.2) |
| Q7 | error mode 集合(BLUR / NOT_BLANK_PAPER / NOT_ANSWER_KEY)是否完整 | (A) 接受目前 3 種 / (B) 加 `LOW_RESOLUTION` / `SKEWED_ANGLE` 等 | **(A) 接受 3 種** — Sprint B Day 1 先跑通,error mode 擴展留實戰觸發後再加 |

### 5.1 使用者拍板(2026-06-01,v0.4 正式記錄)

對應 §5 Q1-Q7 等 v0.1 以來開放問題,使用者 2026-06-01 web Claude 最後 review 後正式拍板:

| # | 拍板 | 拍板內容 | v0.4 落地 / 影響 |
|---|---|---|---|
| Q1 | **A 豐富 notes** | 對齊 Sprint A seed,notes 含「物理位置 + metadata + 推導邏輯」 | §1.3 Phase 2 (c) notes 規則自 v0.1 即 A,已對齊;無需改 |
| Q2 | **A 凍結 4 種 + flag 未知** | 凍結 4 種 type;遇新題型一律標 `type="unknown"` + flag(對齊 v0.3 拍板 #1) | §1.3 Phase 2 (d) + §1.4 C5/C5b/C5c 已對齊;v0.4 §3.5 新增「本卷已知特例」記 ②(1) 月曆圈為預期 unknown 案例 |
| Q3 | **A 大題編號延續 + page_number** | Page 1 結束後 Page 2 大題編號延續(不重置);pos_id 保持 `Q<X>-<Y>-<letter>` 規約 | §1.3 prompt 已對齊;本卷 4 大題編號連續 ①②③④,page_number 標 1/1/2/2 |
| Q4 | **新方案(非 A 非 B):保留 acceptable 欄位、預設關、人工複核逐格開** | Schema 保留 `expected.mode="acceptable"` 欄位(已在 §2.2);Pass 2 prompt **預設不主動推薦** acceptable,**留人工複核 UI 端逐格決定是否開啟**;不是 §5 原推薦 (A) 主動推薦 也不是 (B) 留 Sprint C | §2.3 Phase 2 (c) 已改「acceptable 預設不啟用」+「只有答案卷明確同時列兩種才用」;**§5 Q4 內 Sprint A pivot-23-paper 歷史引用使用者拍板保留不改** |
| Q5 | **A retry 1 次** | 對齊 Sprint A v2 validator 慣例;預算 gate NT$200 內 | §1.4 / §2.4 全部 C 條目 retry 欄已對齊 retry 1;無需改 |
| Q6 | **A `sprint-b-v1`** | Pass 1 / Pass 2 新 schema_version 跟 Sprint A `sprint-a-v2` 並存 | §1.2 / §2.2 schema 已標 `"schema_version": "sprint-b-v1"`;無需改 |
| Q7 | **A 3 種 error mode** | 接受 `BLUR / NOT_BLANK_PAPER / NOT_ANSWER_KEY`;擴展留實戰觸發 | §1.3 / §2.3 error 輸出格式已對齊;無需改 |

**§5 Q4 內 Sprint A pivot-23-paper 歷史引用**(v0.3 §8.7(b) line 639 標的擦邊案):**使用者 v0.4 拍板保留不改**(屬歷史證據,非當前卷假設,對 Sprint B 推論無影響)。

---

## 6. 對齊鎖定 / 禁區

### 對齊鎖定(`docs/PROJECT_HISTORY.md` §8)
- **#11**, line 329 — 人類逐題複核(Pass 1 / Pass 2 每階段 UI 複核對齊)
- **#17**, line 335 — v1 prompt 不上 production(本草稿是 Sprint B 全新 prompt,不動 v1)
- **#19**, line 337 — Failure mode 門檻 2 份(候選 #26 留 Sprint C)
- **#20**, line 338 — 二元判定一致率(Pass 1 / Pass 2 不批改,跟此鎖定不直接相關,但 v2 grading 用 Pass 2 結果時自然套用)

### 對齊 KICKOFF
- **§1.1**, B1 必做(Pass 1 + Pass 2 + 人工複核 UI)
- **§1.3 禁區**(不 AI 座標批改、不 AI 自決 pos 數量、不打破 pos_id 命名)— **本草稿全部對齊**
- **§5.2** Claude Code 入場守則(prompt 草稿先 .md 再 code)— 本檔即此 deliverable

### 對齊 Sprint A 既有設計
- **`docs/SPRINT_A_INTERFACE_CONTRACT.md` §3.1** — Blueprint JSON Schema(pos_id / kind / type / expected 命名)沿用
- **`docs/SPRINT_A_INTERFACE_CONTRACT.md` §11**, line 827 — validator 收斂(Sprint B 沿用,本草稿的 validation rules 是 Pass 1 / Pass 2 專屬,跟 §11 grading validator 並存)

### Sprint B 期間新增交互參照(寫進 SPRINT_B_CLOSURE)
- 本草稿 v0.X(本檔)→ B1 Pass 1 / Pass 2 落地實作的設計基準
- Pass 1 / Pass 2 實作落地時 cross-ref `server/lib/pass1-prompt.js` / `server/lib/pass2-prompt.js`(Layer 3 Claude Code 命名)

---

## 7. 下一步(等使用者 review)

1. 使用者 review §5 開放問題 Q1-Q7,拍板 7 個答案
2. Web Claude 依拍板更新本草稿到 v0.2(累積增量,不重寫;新增 §8 拍板紀錄)
3. Claude Code 進 Day 2:依 v0.2 寫 `server/lib/pass1-prompt.js` + `server/lib/pass2-prompt.js` + server route + validation
4. Day 3:跑 **使用者選定的全新 2 頁卷子**(跟 pivot-23 / pivot02 / 任何 Sprint A 既有 blueprint 無關,結構數字一律 TBD-by-Pass-1)+ **單頁標準答案**(對齊使用者 2026-06-01 拍板 #3)→ 對齊收尾條件 #1 / #2(各 ≥ 95%);**答案卷未涵蓋的 pos 不計入 expected 準確度分母**(對齊 §2.3 嚴禁幻覺 + flag null 設計)
5. 若 ≥ 95% → 進 B2 掃描工作流;若 < 95% → 回 prompt 草稿迭代 v0.3

---

## 8. 拍板紀錄

### 8.1 v0.1 → v0.2 拍板(2026-06-01,使用者第二輪)

對應使用者 2026-06-01 對 §2 草稿的對帳回覆,4 個拍板 + 2 個追加要求:

| # | 拍板內容 | v0.2 落地段落 |
|---|---|---|
| 1 | server/lib/ 沒有可重用 Pass 1/2 JS 確認;B1 為首次 server 化,寫新 prompt 合理 | §7 下一步維持「Day 2 寫 `server/lib/pass1-prompt.js` + `pass2-prompt.js`」(對齊 §6 既有引用) |
| 2 | 照 §2 a–h 改點落地 + 追加 i / ii | §2 全段重寫(單頁答案卷 + 題號回填 + 禁幻覺);§1.2 / §1.3 / §2.2 拿掉所有寫死 4/8/24 |
| 2-i | 拿掉所有寫死「24 個 pos」等具體數字,結構 TBD-by-Pass-1 | §1.2 detected/totals、§1.3 self_check_notes 例句、§2.2 schema 全改 `<int>` + 註記「由 Pass 1 實測決定」;§4.1 cost 預估拿掉 NT$4.2 / NT$8.4 |
| 2-ii | 答案卷沒涵蓋 → expected=null + flag,絕不可掰值(防 #26) | §2.3 Phase 2 新增「嚴禁幻覺」獨立段(4 種 reason + 4 種絕對禁止);§2.4 C6 改 `null_pos_has_flag` + reason 限定 5 種集合;§3 #26 防範描述強化 |
| 3 | 量測卷 = 全新卷,跟 pivot-23 / pivot02 無關 | §7 step 4 改「使用者選定的全新 2 頁卷子」+ 「結構數字一律 TBD-by-Pass-1」;header v0.2 重點 #3 點明 |
| 4 | JSONL log,不動 DB schema;每筆 record 加 `prompt_version` + `blueprint_id` / 單元 ID;Sonnet 單價真跑時對 | 新增 §4.4 量測紀錄 JSONL schema(15 欄,含 `prompt_version`、`blueprint_id`、cache token、cost_usd / cost_twd 標「v0.2 不寫死,真跑對」) |
| 追加(沿用上一輪) | flag 存成結構化紀錄;**不建跨單元 flag 收件匣 UI(留 Sprint C)** | §2.2 `extraction_notes` 從 string 改 `{summary, flagged_positions[]}` 結構;新增 §4.5 Flag 紀錄設計段;明寫不建 inbox UI |

### 8.2 v0.1 → v0.2 變更段落清單(供 Web Claude review 對照)

| 段落 | 變更類型 | 摘要 |
|---|---|---|
| Header | 改 | 版本 v0.1 → v0.2;加修訂日期 + v0.2 新增重點 5 點 |
| §1.2 | 改 | detected / totals 4/8/24 → `<int,由 Pass 1 實測>` |
| §1.3 | 改 | self_check_notes 例句拿掉「6 個小題 17 個 pos」等具體數字,改 Qa-Qb / N 個 / M 個 |
| §2.1 | 改 | input 從「2 頁拼接」→「單頁」+ 警告答案卷可能漏題 + 禁幻覺前置警告 |
| §2.2 | 全段重寫 | `phase_1_structure_alignment` 改 `covered_pos_count` / `missing_pos_count` / `matches_pass1_set`;`extraction_notes` 改 `{summary, flagged_positions[]}` 結構;reason 限定 5 種集合表格 |
| §2.3 | 全段重寫 | Phase 1 改題號回填(明示「不要從圖片數總數」);Phase 2 加獨立「嚴禁幻覺」段(4 種 reason + 4 種絕對禁止);output format 對齊新 schema;嚴格規則新增禁掰 |
| §2.4 | 改 + 新增 | C1 註記「漏的 pos 仍輸出 null」;C3 加 null 合法;C6 改 `null_pos_has_flag` + reason 限定;新增 C7 alignment count、C8 人工幻覺核對 |
| §3 #26 | 強化 | Pass 2 #26 防範描述列 3 層:結構化 flag + 多段 prompt 禁推測 + v0.2 拍板單頁漏題一律 null |
| §4.1 | 改 | 圖檔拼接 Pass 1 維持;Pass 2 改單頁不拼接;cost 預估拿掉 NT$4.2 / NT$8.4 寫死(改實測對) |
| §4.2 | 改 | 分頁指令僅適用 Pass 1;Pass 2 靠題號回填 |
| §4.3 | 改 | baseline_test 跨頁儲存僅影響 Pass 1;Pass 2 單頁不適用 |
| §4.4 | **新增** | 量測紀錄 JSONL schema(15 欄,含 `prompt_version`、`blueprint_id`、cache tokens、cost_usd / cost_twd);不動 DB schema;Day 3 報告手工 jq 算 sum |
| §4.5 | **新增** | Flag 結構化紀錄(extraction_notes.flagged_positions 已在 §2.2 落地);明寫不建跨單元 inbox UI(留 Sprint C);B1 階段只做「flag 跟著 blueprint row 走」 |
| §5 Q1-Q7 | 不變 | 仍待 Web Claude review + 使用者第三輪拍板 |
| §6 對齊鎖定 | 不變 | Sprint A pos_id 命名規約等仍沿用;v0.2 拍板紀錄移到 §8 |
| §7 step 4 | 改 | pivot-23-paper 2 頁版 → 使用者選定的全新 2 頁卷子;答案卷單頁;結構 TBD-by-Pass-1;漏的 pos 不計入 expected 準確度分母 |
| §8 | **新增** | 本段 |
| Footer | 改 | 加 v0.2 修訂時間戳 |

### 8.3 v0.2 仍開放 / 留 Web Claude review

- **§5 Q1-Q7** 原 v0.1 開放問題未拍板,v0.2 維持等 review
- **§4.4 量測紀錄欄位**:Sonnet 4.6 單價 v0.2 暫不寫死,Day 2-3 真跑時用 API response 的 `usage` 對(對齊使用者 #4 拍板)
- **§4.5 Flag schema**:是否需要 severity 分級(critical / warning / info)等更細欄位,留 Day 2 server 落地時看實測再加
- **§2.4 C8 人工幻覺核對**的 UI 樣式 / 抽樣比例:留 Day 3 量測 UI 設計時拍

### 8.4 v0.2 明確 out-of-scope(不在本輪做,擋住 scope creep)

- ❌ **跨單元 flag 收件匣 / dashboard UI** → Sprint C
- ❌ **acceptable mode 主動推薦** → §5 Q4 v0.1 已建議留 Sprint C
- ❌ **跨題型擴展(type 集合)** → §5 Q2 v0.1 已建議留 Sprint C
- ❌ **DB schema 變更**(`blueprint_extraction_runs` 表 / `baseline_tests` 新欄位) → 量測階段不做,通過收尾條件後再評估
- ❌ **`baseline-ground-truth-prompt.js` 復活** → 已 @deprecated 2026-05-20,不碰

### 8.5 v0.2 → v0.3 拍板(2026-06-01,使用者第三輪 — Web Claude review 後)

對應使用者 v0.2 review 結果(Pass 2 通過)+ 進 code 前 3 個修正要求:

| # | 拍板內容 | v0.3 落地段落 |
|---|---|---|
| 1 | 修 Pass 1「未知題型」安靜塞錯 — 解 §1.3(d) 與 §1.4 C5 矛盾;type="unknown" + 結構化 flag;失敗要大聲;Pass 1 也要有跟 Pass 2 對等的結構化 flag 輸出(`flagged_items[]`,含 scope) | §1.2 schema 新增 `extraction_notes.{summary, flagged_items[]}` + reason 限定集合表 + scope 合法值;§1.3 Phase 2 (d) 重寫(必標 unknown + 禁硬塞 + 失敗要大聲);§1.3 output format `type` 列舉加 `| unknown` + 末段加 `extraction_notes`;§1.3 嚴格規則新增 4 條(type 凍結 / 必標 unknown / reason 集合 / extraction_notes 必填);§1.4 C5 改 5 種集合 + 新增 C5b unknown_type_has_flag + C5c flagged_reason_valid |
| 2 | §4.5 補儲存層 flag record 欄位(flag_id / blueprint_id / page_number / pos_id / source / reason / detail / status / resolution / created_at);AI 輸出格式不動;仍不建跨單元 UI(留 Sprint C) | §4.5 新增「儲存層 flag record schema」子段(11 欄,含 sub_q_id)+ SQL 查詢範例;reason 集合分 Pass 1 / Pass 2 列;header v0.3 重點 #2 點明 |
| 3 | 全文 grep:(a) 寫死 4/8/24;(b) 除 §8 解釋脫鉤外殘留 pivot-23/pivot02 假設 | 見 §8.7 grep 結果報告 |

### 8.6 v0.2 → v0.3 變更段落清單(供 Web Claude review 對照)

| 段落 | 變更類型 | 摘要 |
|---|---|---|
| Header | 改 | v0.2 → v0.3;加 v0.3 新增重點 3 點 |
| §1.2 | 新增 schema 末段 | 加 `extraction_notes.{summary, flagged_items[]}` 結構;新增 reason 限定集合表(`unknown_type / ambiguous_pos_count / other`);新增 scope 合法值表(`structure / big_question / sub_question / pos`) |
| §1.3 Phase 2 (d) | 重寫 | type 不在 4 種 → 標 `"unknown"` + flagged_items 加紀錄(scope=sub_question + sub_q_id + detail);明示「失敗要大聲」+ 對齊 Sprint A 教訓 |
| §1.3 output format | 改 | `type` 列舉加 `| unknown`;末段加 `extraction_notes` 結構(對應 v0.3 schema) |
| §1.3 嚴格規則 | 新增 4 條 | type 凍結 4 種 / 遇新題型必標 unknown / flagged_items.reason 集合 / scope 集合 / extraction_notes 必填(即使無 flag) |
| §1.4 Validation | 改 + 新增 2 條 | C5 改 5 種集合(unknown 合法);新增 C5b unknown_type_has_flag(unknown 必須在 flag 出現);新增 C5c flagged_reason_valid(reason 在 3 種、scope 在 4 種) |
| §4.5 | 新增 2 子段 | (1) reason 集合分 Pass 1 / Pass 2 列(原 v0.2 只列 Pass 2,v0.3 補 Pass 1);(2) 新增「儲存層 flag record schema」(11 欄,JSON 格式 + SQL 查詢範例);明寫 v0.3 仍不建跨單元 UI |
| §8 | 新增 §8.5-§8.8 | 本段 |
| Footer | 改 | 加 v0.3 修訂時間戳 |

### 8.7 v0.3 全文 grep 結果(對齊 v0.2 review 第 3 條)

**(a) 寫死的具體 pos / 大題 / 小題數字(4 / 8 / 24 / 17 個 pos / 6 個小題等)**

Grep 模式:`"big_questions": 4 | "sub_questions": 8 | "answer_positions": 24 | 24 個 pos | 17 個 pos | 7 個 pos | 共 6 個小題 | 共 2 個小題 | 共 8 個小題`

結果:**2 hits,皆在 §8 解釋段** → **PASS,無殘留**

| 行號 | 內容 | 判定 |
|---|---|---|
| 689 | §8.1 row 2-i:「拿掉所有寫死『24 個 pos』等具體數字...」 | ✅ 解釋已移除內容,不是殘留 |
| 701 | §8.2 row §1.3:「拿掉『6 個小題 17 個 pos』等具體數字...」 | ✅ 解釋已移除內容,不是殘留 |

→ §1 / §2 / §4 等 prompt + schema 段已全部使用 `<int,由 Pass 1 實測>` 或 `Qa-Qb / N 個 / M 個` 等占位符,無寫死數字殘留。

**(b) 除 §8 解釋脫鉤外殘留 pivot-23 / pivot02 假設**

Grep 模式(case-insensitive):`pivot-?23 | pivot02 | pivot-23-paper`

結果:**5 hits,主結論 PASS** — 沒有把本卷當 pivot-23 的假設;1 個擦邊案(§5 Q4 引用 Sprint A 歷史證據,非當前卷假設)。

| 行號 | 段落 | 內容 | 判定 |
|---|---|---|---|
| 8 | Header v0.2 重點 (3) | 「跟 pivot-23 / pivot02 完全脫鉤」 | ✅ 顯式脫鉤宣告 |
| 639 | §5 Q4(開放問題) | 「Sprint A pivot-23-paper seed 全用 exact / checkbox」 | ⚠️ **擦邊案**:引用 Sprint A 歷史證據作為「留 Sprint C」推薦的理由,不是把本卷當 pivot-23,屬「歷史經驗引用」非「當前卷假設」 |
| 674 | §7 step 4 | 「跟 pivot-23 / pivot02 / 任何 Sprint A 既有 blueprint 無關」 | ✅ 顯式脫鉤宣告 |
| 691 | §8.1 row 3 | §8 拍板紀錄表內容 | ✅ §8 解釋區(在使用者 grep 排除範圍內) |
| 714 | §8.2 row §7 | §8 變更段落清單表內容 | ✅ §8 解釋區 |

**結論**:無「本卷 = pivot-23」的假設殘留;line 639 屬歷史引用,可選擇保留(等 Web Claude 拍 Q4 時一起拍)或改寫為「Sprint A seed(本卷無關)」 — **v0.3 暫保留,留 Web Claude review 拍**。

### 8.8 v0.3 仍開放 / 留 Web Claude review(v0.4 更新)

- **§5 Q1-Q7** ✅ **v0.4 已拍板**,見 §8.9 + §5.1 落地表;Q4 內 pivot-23-paper 歷史引用使用者拍板**保留不改**
- **§4.4 量測紀錄欄位**:Sonnet 4.6 單價真跑時對 API usage(對齊 v0.2 #4)— 維持
- **§4.5 儲存層 row**:v0.3-v0.4 階段先 JSON 檔,通過收尾條件後再評估上 DB — 維持
- **§4.5 Flag schema**:是否加 severity 分級(critical / warning / info)等更細欄位,留 Day 2 落地時看實測 — 維持
- **§2.4 C8 人工幻覺核對**的 UI 樣式 / 抽樣比例:留 Day 3 — 維持

### 8.9 v0.3 → v0.4 拍板(2026-06-01,使用者第四輪 — Q1-Q7 正式拍板 + 量測卷確認)

對應使用者 2026-06-01 確認量測卷(第38回)+ 拍板 §5 Q1-Q7 + 新增 v0.4 要求:

| # | 拍板內容 | v0.4 落地段落 |
|---|---|---|
| 1 | §5 Q1-Q7 使用者正式拍板,記進 §5 + §8(累積增量) | §5.1 新增「使用者拍板」子段(7 項表格 + 影響說明);§8.9 本段 |
| 1-Q1 | A 豐富 notes | §1.3 Phase 2 (c) v0.1 起即 A,§5.1 標記「已對齊,無需改」 |
| 1-Q2 | A 凍結 4 種 + flag 未知 | §1.3 Phase 2 (d) + §1.4 C5/C5b/C5c + v0.3 拍板 #1 已對齊;v0.4 §3.5 加「本卷已知特例」②(1) 月曆圈為預期 unknown 案例 |
| 1-Q3 | A 大題延續 + page_number | §1.3 已對齊;本卷 ①②③④ 連續編號 + page_number 1/1/2/2 |
| 1-Q4 | **新方案(非 A 非 B)**:保留 acceptable 欄位、預設關、人工複核逐格開 | §2.3 Phase 2 (c) 改「acceptable mode 預設不啟用,留人工複核逐格決定」;§2.2 schema 保留 acceptable 欄位不動;§5.1 Q4 row 標清楚 |
| 1-Q5 | A retry 1 | §1.4 / §2.4 已對齊,無需改 |
| 1-Q6 | A `sprint-b-v1` | §1.2 / §2.2 schema 已對齊,無需改 |
| 1-Q7 | A 3 種 error mode | §1.3 / §2.3 error 輸出格式已對齊,無需改 |
| 1-Q4-extra | §5 Q4 內 pivot-23-paper 歷史引用保留不改 | §5 Q4 row 不動;§5.1 末段標明 |
| 2 | 新增「已知特例」紀錄:本卷 ②(1) 月曆圈星期四為 unknown 預期行為;月曆印刷文字不算 pos | §3 新增 §3.5「本卷已知特例(第38回)」段;§1.3 Phase 2 (c) 加「印刷文字不算 pos」提醒 |
| 2-extra-1 | Sprint B 不為此新增題型(對齊 Q2 freeze+flag);累積頻率留 Sprint C 評估 | §3.5 特例 1 末段標明 |
| 2-extra-2 | 提醒 prompt:印刷文字不算 pos(例 ③ 5 月曆「校外教學」) | §1.3 Phase 2 (c) + §3.5 特例 2 |
| 3 | §4.4 量測設計補防呆 — 禁止用 DB 時間戳差值推算人工複核時間(牆鐘會被使用者中途離開汙染);改用使用者碼錶記實際分鐘數,分 Pass 1 / Pass 2 兩段;server 不從時間戳推 | §4.4「人工複核時間」段改寫(加 ⚠️ 警告 + AI/人工兩端對照表 + 「為什麼寫這條」的理由 — 防未來 agent 為了自動化方便改用時間戳差值) |

### 8.10 v0.3 → v0.4 變更段落清單(供 Web Claude spot-check 對照)

| 段落 | 變更類型 | 摘要 |
|---|---|---|
| Header | 改 | v0.3 → v0.4;新增「量測卷」一行(第38回基本結構,標明僅供 §3.5 對照、不寫死 prompt);新增 v0.4 重點 4 點 |
| §1.3 Phase 2 (c) | 新增 1 條 | notes 規則加「印刷文字不算 pos」+ 本卷 ③ 5「校外教學」例 + 不要為印刷字另開 pos |
| §2.3 Phase 2 (c) | 改 | Q4 拍板落地:acceptable mode 預設不啟用;只有「答案卷明確同時列兩種」才用 acceptable;有疑慮一律 exact |
| §3 | 新增 §3.5 | 本卷已知特例(第38回);量測卷結構表;特例 1 ②(1) 月曆圈星期四(預期 unknown + flag);特例 2 ③ 5 月曆印刷字;監測指標(unknown / 答案卷漏 / 印刷字不算 pos 都不扣分) |
| §4.4 | 改 | 「人工複核時間」段改寫:**禁止用 DB 時間戳差值推算**(牆鐘汙染);AI 端 `duration_ms` 維持;人工端用碼錶分 Pass 1 / Pass 2 兩段獨立記;Day 3 報告手填 `pass1_human_minutes` / `pass2_human_minutes` 進 `SPRINT_B_DAY3_RESULTS.md` |
| §5 | 新增 §5.1 | 使用者拍板表(Q1-Q7,7 項);Q4 內 pivot-23 歷史引用保留註記 |
| §8 | 新增 §8.9-§8.11 + §8.8 更新 | 本段 + §8.10 + §8.11;§8.8 標記 Q1-Q7 已拍板 |
| Footer | 改 | 加 v0.4 修訂時間戳 |

### 8.11 v0.4 仍開放 / 留 Day 2-3

(v0.4 進 code 前不再有 Web Claude review 拍板需要;Web Claude 最後 spot-check 確認 Pass 1 unknown_type 段 + §4.5 儲存 schema 後即進 Day 2;以下都是 Day 2-3 量測階段內部決策)

- §4.4 Sonnet 4.6 單價:真跑時對 API usage
- §4.5 儲存層 JSON vs DB:量測通過後評估
- §4.5 Flag severity 分級:留 Day 2 看實測
- §2.4 C8 人工幻覺核對 UI:留 Day 3
- §3.5 特例 1 人工複核「建成 checkbox 還是排除自動批改」:Day 3 人工複核當下拍
- §3.5 `auto_grade_excluded` 欄位設計:留 Day 2 落地時依特例 1 走向決定

### 8.12 v0.4 → v0.5 拍板(2026-06-01,使用者第五輪 — 涵蓋率 refinement)

對應使用者 2026-06-01 進 Day 2 前的最後一次量測設計補強(涵蓋率防自欺):

| # | 拍板內容 | v0.5 落地段落 |
|---|---|---|
| 1 | §3.5 監測指標加涵蓋率 refinement:coverage = auto 處理 pos 數 / 總 pos;needs_human = unknown 或排除的 pos 數 / 總 pos;與「準確度」並列為**第一級指標**;Day 3 報告**不可只報剔除 unknown 後的準確度** | §3.5 監測指標段改寫:從原 2 指標(結構準確度 + expected 準確度)擴成 **4 個第一級指標**(coverage / needs_human / 結構準確度 / expected 準確度);加 ⚠️ 防自欺說明 |
| 2 | §4.4 對應加 4 指標公式 + 計算來源表 | §4.4 Day 3 報告段下方新增「Day 3 報告必含 4 個第一級指標」表;對齊 §3.5 |
| 3 | 本卷例:33 pos / ②(1) 4 圈 unknown → coverage ≈ 88% / needs_human ≈ 12% | §3.5 監測指標段內各指標都帶本卷實際數字當例,具體可驗 |

### 8.13 v0.4 → v0.5 變更段落清單(供 Web Claude spot-check 對照)

| 段落 | 變更類型 | 摘要 |
|---|---|---|
| Header | 改 | v0.4 → v0.5;新增 v0.5 新增重點(涵蓋率 refinement) |
| §3.5 監測指標 | 改 | 從 2 指標擴成 **4 第一級指標**(coverage / needs_human / 結構準確度 / expected 準確度);加 ⚠️ 防自欺說明;每個指標帶本卷實例數字 |
| §4.4 Day 3 報告 | 新增子表 | 4 第一級指標公式 + 計算來源;對齊 §3.5;加 4 個一起報的理由 |
| §8 | 新增 §8.12-§8.14 | 本段 |
| Footer | 改 | 加 v0.5 修訂時間戳 |

### 8.14 v0.5 仍開放 / 留 Day 2-3

v0.5 是涵蓋率 refinement,**沒新增開放項目**;Day 2-3 開放項目仍如 §8.11 列出(Sonnet 單價 / JSON vs DB / Flag severity 分級 / C8 UI / §3.5 特例 1 人工複核走向 / `auto_grade_excluded` 欄位設計)。

進 Day 2 前最後一輪 prompt 草稿迭代到此為止;**Web Claude 最後 spot-check 通過後即進 Day 2 落地**。

---

## 8.12 v0.5 → v0.6 拍板(2026-06-03,使用者第六輪 — Day 3 結果驅動)

對應 web Claude 寫的 v0.6 spec draft(handoff input)+ Day 3 三份對照結果(`SPRINT_B_DAY3_RESULTS.md` §10.5 強信號 + §10.8 s3 拆題誤導案例),3 件硬核改動:

| # | 拍板內容 | v0.6 落地段落 |
|---|---|---|
| 1 | **C1b validator**(Pass 1):AI 自報 totals vs 實際 emit leaf 數;FLAG 不 BLOCK + 自動 canonicalize totals/detected = leaf 真實 + 加 system flag | §1.4 新增 C1b row;§1.2 reason 表加 `totals_canonicalized`;`server/lib/pass1-validate.js` 加 `validateC1b()` + `canonicalizePass1Totals()` |
| 2 | **C7b validator**(Pass 2):AI 自報 covered_pos_count vs 實際 non-null 數;同 FLAG 不 BLOCK + canonicalize + flag | §2.4 新增 C7b row;§2.2 reason 表加 `coverage_canonicalized`;`server/lib/pass2-validate.js` 加 `validateC7b()` + `canonicalizePass2Coverage()` |
| 3 | **Pass 1 prompt 強化**(§1.3,救 expected 的唯一一刀):「題目文字內括號 / 序號 ≠ 必為答題位置」+ 拆題保守原則(優先少拆 + 加 flag);**不**做「排序題 type=fill_blank」獨立寫死(避免誘導 AI 過拆) | §1.3 Phase 2 (c) 加 2 段(括號識別 + 拆題保守);嚴格規則加 1 條;`server/lib/pass1-prompt.js` PROMPT_TEXT 同步;`PASS1_PROMPT_VERSION` 升 `pass1-v0.6` |

**設計鎖點(對齊 v0.6 spec §0)**:
- validator 保護「AI 有沒有自相矛盾、有沒有誠實自報」— C1b/C7b 落實
- 會讓 expected 真錯的是語意層拆題判斷 — 只能 prompt 救,validator 無能為力
- 不期待 C1b 解決 s3 那類問題(只能讓 audit 軌跡清楚,真正解語意要 prompt)

**Route 整合**:
- `server/index.js` 兩個 sprint-b route(`/api/sprint-b/blueprints/pass1` + `pass2`):validate success 後呼叫 canonicalize → flag push 進 `extraction_notes`
- 不改 runWithRetry 邏輯(留 §10.7 第 5 條「HTTP 5xx api_error retry」獨立)

**禁區確認**:
- §11 禁區檔案(`TeacherPage` / `StudentContext.jsx` / `games.config.js` / TTS)全沒改 ✅
- 不動 `grading-prompt.js` (v1) / `homework_status` / `/api/upload` ✅
- DB schema:不動(v0.6 範圍內無 migration)✅
- Pass 2 prompt(`pass2-prompt.js`):不動(對齊 v0.6 spec §1 範圍)✅

## 8.13 v0.5 → v0.6 變更段落清單(供 Web Claude review 對照)

| 段落 | 變更類型 | 摘要 |
|---|---|---|
| Header | 改 | v0.5 → v0.6;狀態 🟡→🟢(已落地 code);加 v0.6 新增重點 4 點 |
| §1.2 reason 表 | 新增 1 row | `totals_canonicalized`(system-generated,AI 不可用) |
| §1.3 Phase 2 (c) | 新增 2 段(末段)| 「題目文字內括號 / 序號 ≠ 必為答題位置」3 個例 + 「拆題保守原則」 |
| §1.3 嚴格規則 | 新增 1 條 | 拆題優先少拆 + 加 flag |
| §1.4 | 新增 C1b row | 完整描述 + FLAG 不 retry + canonicalize 行為 |
| §2.2 reason 表 | 新增 1 row | `coverage_canonicalized`(system-generated)|
| §2.4 | 新增 C7b row | 完整描述 + FLAG 不 retry + canonicalize 行為 |
| §8 | 新增 §8.12-§8.14 | 本段 + §8.13 + §8.14 |
| Footer | 改 | 加 v0.6 修訂時間戳 |

## 8.14 v0.6 仍開放 / Day 4+ 待辦

- ~~Phase G regression~~ ✅ 已跑(2026-06-03,結果見 §8.15)
- 跨單元 flag 收件匣 UI(留 Sprint C)
- 圖標記題能力(留 Sprint C)
- DB migration(B1 通過收尾後評估上 DB)
- HTTP 5xx api_error retry 區分(§10.7 第 5 條,獨立低優先)
- ~~Pass 1 prompt 持續 tuning(留 v0.7+,需更多樣本)~~ → **替代方向**:每格分數推算 pos(§8.15)

## 8.15 v0.6 → v0.6.1 拍板(2026-06-03,使用者第七輪 — Phase G regression 結果)

**Phase G 跑了什麼**:
- s3 Pass 1 用 v0.6 prompt 重跑(1 attempt success,cost TWD 3.00)
- s2 未重跑(基於 Phase G 第 1 步 s3 結果即決定 revert)
- s3 Pass 2 未重跑(prompt revert 後 Pass 2 結果可預測對齊 Day 3 round 2)

**v0.6 prompt 改動驗證結果**:

| 維度 | 結果 |
|---|---|
| ✅ C1b 自動觸發 + canonicalize | 觸發成功(AI 自報 sub_q 15 / pos 38;實際 leaf 19 / 42;canonicalize 修正並加 system flag);**v0.6 spec §6 驗收第 1 點通過** |
| ✅ AI 主動用 `ambiguous_pos_count` flag | +4 個(Q1-2 / Q2-2 / Q2-3 / Q2-5)— 方向對,AI 學會「保守 + flag」 |
| ⚠️ Q1-2 從過拆變過保守 | Day 3 round 1 raw=7 → v0.6 raw=**1**(round 2 人工修正版 = 2 才對);prompt 矯枉過正 |
| ⚠️ Q1-5 phantom 仍未救 | AI 仍列出來,沒對它加 flag(prompt 沒明示這題不存在) |
| ⚠️ Q2 拆 7 sub_q vs round 2 1 sub_q | AI 按週次拆 vs round 2 整月 1 區,結構顆粒度不同 |
| **整體判定** | **prompt 改動沒救到 expected,反而比 round 2 人工修正版更差** → revert |

**v0.6.1 動作**:

| # | 動作 | 範圍 |
|---|---|---|
| 1 | **revert Pass 1 prompt 改動** | `pass1-prompt.js`:Phase 2 (c) 末段 2 bullets 移除 / 嚴格規則新加條移除 / `PASS1_PROMPT_VERSION` 回 `pass1-v0.5` / header comment 改寫紀錄歷程 |
| 2 | **保留 C1b/C7b validator + canonicalize** | `pass1-validate.js` / `pass2-validate.js` / `server/index.js` / driver 全保留;它們是 audit 機制,跟 prompt 拆題判斷無關;Day 3 三份樣本 + Phase G s3 共 4/4 觸發,救 audit 軌跡有用 |
| 3 | **保留 §1.2 / §2.2 / §1.4 / §2.4 spec validator 部分** | 對應 code 保留 |
| 4 | revert spec §1.3 Phase 2 (c) + 嚴格規則 v0.6 加的部分 | 對應 code revert |
| 5 | smoke test 維持 96 cases(C1b/C7b 部分仍跑) | 全過 96/0 |
| 6 | 新洞見「每格 X 分 / 共 XX 分」推算 pos 數記入 PROJECT_HISTORY §10 + DAY3_RESULTS.md | 留 v0.7 主題 |

**🔑 新洞見:「每格 X 分 / 共 XX 分」推算 pos 數(ground truth 信號)**

試卷上每大題後面印的 `每格 X 分,共 XX 分`(老師寫的標準格式)是 **ground truth 級別信號**,簡單除法 `XX / X = pos 數`,優於 AI 視覺拆題的主觀判斷:

- 比 v0.6 prompt 強化(「優先少拆 + flag」)更接近真解
- **跟 Sprint A Day 4 已設計但未實作的 `docs/BLUEPRINT_PASS3_PROMPT.md`(Pass 3 抽配分)直接連動** — Pass 3 本來就要從空白卷抽配分,順便算 pos 數 = 一石二鳥
- 風險:若卷面沒印「每格 X 分」(老師沒寫或舊版面)→ fallback 回現有拆題;需要 fallback 設計

**留 v0.7 / Day 5+ 主題**:
1. Pass 1 prompt §1.3 加「先讀每大題後面『每格 X 分 / 共 XX 分』,如有就用 XX/X 推算該大題 pos 數,作為視覺拆題的對齊基準」
2. 或更激進:整合 Pass 3 跟 Pass 1 → Pass 1 同時抽結構 + 配分(節 1 次 API)
3. Validator 加 C1c:`sub_q.pos count` 跟 `derived_from_points` 對不上時 flag

**Phase G 不做的(對齊本輪結束邊界)**:
- ❌ 不跑 s2 重跑(prompt revert 後行為跟 Day 3 一樣,無需再驗)
- ❌ 不跑 s3 Pass 2 重跑(基於 round 2 人工修正版 Pass 2 已得 28/33;v0.6 Pass 2 結果可預測無新資訊)
- ❌ 不發 API(Phase G 結束於 v0.6 prompt revert 拍板)
- ❌ 不 push origin
- ❌ 不改 validator code(C1b/C7b 保留)

**Phase G 累計 cost**:**TWD 3.00**(s3 Pass 1 一次)
**Day 3 + Phase G 全部累計**:**TWD 24.75**(NT$200 gate 12.4%)

## 8.16 v0.6.1 → v0.7 拍板(2026-06-03 Day 5 — C1c 用卷面配分推算 pos)

對應 web Claude 寫的 v0.7 spec draft + v0.6.1 §8.15 識別出的新方向。

### 三件硬核改動(全在本機 code,Phase 7 regression 未跑)

| # | 改動 | 對應 |
|---|---|---|
| 1 | **Pass 1 prompt §1.3 Phase 2 (e) 加 scoring extraction**(extraction-only) | 對齊 v0.7 spec §2;每個 big_question 加 `scoring` 4 欄;模型自己 normalize 措辭,不寫死關鍵字清單;「每題」拿不準時主動 `reason="other"` flag |
| 2 | **`validateC1c` + `applyC1cFlags`**(`pass1-validate.js`)| 對齊 v0.7 spec §3;3 case 分流(per_unit_type=「格」/「小題」/null)+ 3 防呆(整除 / 加總 / 單位分類由 AI extraction 端 flag);**FLAG 不 BLOCK 不 canonicalize**(Phase 2 留未來) |
| 3 | `PASS1_FLAG_REASON_SET` 擴 9 種 | 新增 5 個 system reason:`scoring_not_divisible / pos_count_mismatch_with_scoring / sub_q_count_mismatch_with_scoring / single_pos_expected_but_multiple / scoring_total_mismatch` |

### 嚴守 v0.6.1 教訓(對齊 v0.7 spec §2.3 紀律)

- ❌ **絕不加任何「該拆幾格 / 拆題保守」指令**(避免重蹈 Phase G 覆轍)
- Phase 2 (a)(b)(c)(d) 拆題行為**完全維持 v0.5 不動**
- 唯一對 Pass 1 prompt 的改動 = 「多照抄一行配分到欄位」這種純抽取

### 設計鎖點(對齊 v0.7 spec §0)

- v0.6.1 教訓:**不能靠寫指令說服模型把視覺拆題判斷做得更準,那個能力有天花板**
- v0.7 改走客觀路:卷面印的配分是 ground truth,**讓模型把各種寫法 normalize 成數字**(讀印刷字 Day 3 為 3/3 強項),**validator 只對乾淨數字做算術**
- **不是讓 AI 判得更準,是讓它判錯時一定被抓到**
- 加總檢查 hardcode 100(對齊 Sprint A 鎖定 #3「總分 100」);v0.8 若遇非 100 卷可加 expected_total 欄位

### Phase 1-6 已落地(本機,$0)

| Phase | 內容 | 檔案 |
|---|---|---|
| 1 | Pass 1 prompt 加 scoring extraction | `pass1-prompt.js`(commit `51b4a27`)|
| 2 | `validateC1c` 純檢查 | `pass1-validate.js` |
| 3 | reason set 擴 9 種 | `pass1-validate.js` |
| 4 | server/index.js route + driver 整合 | `server/index.js` + driver |
| 5 | spec doc v0.7 update | 本檔(§1.2 / §1.3 / §1.4 / §8.16) |
| 6 | smoke test 加 C1c cases | `scripts/diagnostics/smoke_sprint_b_b1.mjs`(gitignored) |

### Phase 7 待授權(regression)

- 重跑 3 份 Pass 1(第 38 回 / s2 / s3),預估 **~TWD 7-9**
- Day 3 + Phase G + 7 累計 ~TWD 32-34(NT$200 gate 16-17%)
- **驗收門檻**(對齊 v0.7 spec §5.2):
  - ✅ **s3 必須被 C1c flag**(核心證明:Q1 拆題誤 → derived ≠ actual)
  - ✅ **s2 / 第 38 回 不該誤報**(乾淨卷 24/24 / 29/29)
  - ✅ 3 case types(格 / 小題 / null)+ 3 防呆都觀察到並正確處理

### 不做的(對齊本輪邊界)

- ❌ Phase 2 升級(C1c canonicalize / 配分升格為 pos 權威來源)— 等 v0.7 證明可靠後再做
- ❌ Phase 3 升級(Pass 1 / Pass 3 合併)— 獨立決策
- ❌ 建 Pass 3(BLUEPRINT_PASS3_PROMPT.md 仍未實作;v0.7 把抽取臨時放 Pass 1,Pass 3 上線後遷移)
- ❌ Pass 2 prompt 不動 / DB migration / push origin

## 8.17 v0.7 Phase 7 regression 結果(2026-06-04 Day 5/6)

對齊 v0.7 spec §5 驗收,重跑 3 paper Pass 1(各 1 次主要 API)。

### Cost

| 卷 | attempts | cost | 結果 |
|---|---|---|---|
| 第 38 回 | 2(C1 retry success) | TWD 5.15 | ✅ success;C1b + 2× C1c flag |
| s2 | 1(一次過) | TWD 2.35 | ✅ success;C1b;**C1c 0 mismatch flag** |
| s3 | 2(C1 retry 都 fail) | TWD 5.91 | ❌ **driver fail**;但 raw 結構意外對齊 round 2 真實 |
| **Phase 7 合計** | | **TWD 13.41** | Day 3+G+7 累計 **TWD 38.16**(NT$200 gate 19%) |

### 3 paper scoring vs leaf 對照(C1c 核心驗證表)

| 卷 | big_q | leaf pos | scoring derived | match | C1c flag |
|---|---|---|---|---|---|
| 第 38 回 | Q1 | 7 | 18÷3=6 | ❌ +1 | `pos_count_mismatch_with_scoring`(Q1 多拆 1 pos)|
| | Q2 | 9 | 39÷3=**13** | ❌ -4 | `pos_count_mismatch_with_scoring`(**暴露月曆圈漏抓**)|
| | Q3 | 9 | 18÷2=9 | ✅ | — |
| | Q4 | 5 | 25÷5=5 | ✅ | — |
| s2 | Q1 | 4 | 16÷4=4 | ✅ | — |
| | Q2 | 8 | 24÷3=8 | ✅ | — |
| | Q3 | 8 sub_q | 40÷5=8 sub_q(小題)| ✅ | — |
| | Q4 | 4 | 20÷5=4 | ✅ | — |
| s3 | Q1 | **13** | 39÷3=**13** | ✅ | (driver fail 沒跑)|
| | Q2 | **17** | 17÷1=**17** | ✅ | 同上 |
| | Q3 | **11** | 44÷4=**11** | ✅ | 同上 |

**統計**:12 個 big_q 中 10 個 derived = leaf;1 個 +1 mismatch;1 個 -4 mismatch(月曆圈漏抓 audit)

### v0.7 spec §5.2 驗收

| # | 期望 | 實際 | 通過? |
|---|---|---|---|
| #1 s3 必須被 C1c flag | C1c 觸發 | driver C1 fail 提早 BLOCK → C1c 沒跑;**手動 run validateC1c 也 ok=true**(因 raw 結構意外對齊 round 2 真實,scoring derived = leaf,不該 flag)| ❌ **沒達**(理由是 v0.7 prompt 副作用讓 raw 結構變對了)|
| #2 s2 / 第 38 回 不該誤報 | 乾淨卷不亂 flag | s2 ✅ 0 mismatch;第 38 回 ⚠️ 2 flag(Q1 +1 拆題誤、**Q2 -4 是真實月曆圈漏抓 audit,非誤報** — 對應 v0.4 §3.5 特例 1)| 部分達(flag 都有意義)|
| #3 3 case types 觀察到 | 格/小題/null 都 | 格(11/12 case)、小題(s2 Q3 ✓)、**null 本批 3 paper 全無**(都有 per_unit_points)| 部分達(null 留下次)|

### 🚨 重大 finding:s3 v0.7 raw 結構意外對齊 round 2 真實(Q1-5 phantom 消失!)

| s3 round | Q1 | Q2 | Q3 | 總 pos | 評 |
|---|---|---|---|---|---|
| Day 3 round 1 raw(v0.5 prompt)| 14(Q1-2 過拆 7)| 17 | 11 | 42 | Q1-2 過拆,Q1-5 phantom |
| v0.6 Phase G raw(v0.6 prompt)| 20(嚴重過拆)| 17 | 11 | 48 | 更糟,prompt 矯枉過正 |
| **v0.7 raw(v0.7 prompt)** | **13** | **17** | **11** | **41** | **= round 2 真實!** ✅ |
| Day 3 round 2 修正 | 13 | 17 | 11 | 41 | ground truth |

**意外副作用**:v0.7 加 Phase 2 (e) scoring extraction(extraction-only)後,AI 拆題行為**反而對齊 round 2 真實**。可能機制:

- scoring extraction 活動讓 AI 更重視紙本配分 ground truth(讀印刷字)
- AI 內部「scoring derived pos 數」跟「視覺拆題 pos 數」對齊,降低過拆 / phantom 傾向
- **非預期但好的副作用**:跟 v0.6 prompt「教模型保守」失敗形成強對比;**ground truth 信號比指令 prompt 更有效**

但 **driver C1 self_check_inconsistent retry x2 都 fail**(AI 自報 detected=62 vs totals=42 vs leaf=41,內部不一致;phantom 多算 21 個 pos 給 detected),→ result.success=false → 跳過 canonicalize / applyC1cFlags → 沒落地。

### Phase 7 結論

1. ✅ **C1c 機制本身正確運作**(第 38 回 + s2 數字都對齊預期行為)
2. ✅ **scoring extraction 抽取準確**(12/12 big_q 都抽到正確 4 欄;加總 100 對齊;同義詞 normalize 正確 — 第 38 回 + s2 + s3 都過,模型自報 1 個 Q3「每題」拿不準 flag = 對齊 spec §2.2 預期)
3. ✅ **bonus**:第 38 回 Q2 月曆圈漏抓被 C1c 自動 surface(超出 spec 預期的 audit 價值)
4. ⚠️ **v0.7 prompt 副作用**:s3 拆題對齊真實 + 第 38 回 Q4 拆 5 sub_q + Q1 多 1 pos — 跟 v0.5 / round 2 拆題行為不完全一致,但**整體方向是好的**(s3 從歷史最糟變最好)
5. 🚨 **driver C1 retry fail block 機制不協調**:s3 v0.7 raw 結構最好但 self_check 內部不一致 → driver fail → 沒 C1c;這是既有 C1 retry 跟 v0.7 C1c 機制的衝突,**留 v0.7.1 處理**

### v0.7.1 候選改動(下次 / 獨立)

- **Driver 改動**:`runWithRetry` fail 後仍呼叫 `canonicalize` + `applyC1cFlags`(因為 leaf 結構不受 self_check fail 影響);或加 fallback「若 retry 都 fail 但 leaf 完整 + scoring 對齊 leaf → 視為 success-with-warning」
- 不再改 prompt(嚴守 v0.6.1 教訓)
- 不改 validator C1(內部一致檢查仍有價值,別關掉)

→ **2026-06-04 v0.7.1 拍板採用 caller-side fallback,詳 §8.18**

## 8.18 v0.7 → v0.7.1 拍板(2026-06-04 Day 6;對齊 web Claude v0.7.1 spec draft)

對應 §8.17 finding #5(driver C1 retry fail block 與 v0.7 C1c 機制不協調)。
**選擇 caller-side fallback 而非改 `runWithRetry` 或關 C1 validator**(後兩者破壞既有 retry 紀律 / 失去內部一致 audit 軌跡)。

### 拍板表

| # | 拍板內容 | v0.7.1 落地段落 |
|---|---|---|
| 1 | **fallback 位置:caller-side**(`runWithRetry` 之外,server/index.js Pass 1 route + driver `runPass1` 對稱,在 `if (!result.success)` 分支內)| `server/index.js:1537-1597` Pass 1 route + `scripts/diagnostics/run_sprint_b_b1_day3.mjs runPass1` |
| 2 | **precondition 必含 `hasFullC1cEndorsement(parsed) === true`**(主動確認對齊不是「沒抱怨」)| `server/lib/pass1-validate.js` 新加 `hasFullC1cEndorsement()` helper |
| 3 | **flag reason `driver_fallback_self_check`**(scope=structure;detail 記 detected/totals/leaf 三數 + retry 次數 + 「C1c 全結構背書」)| `PASS1_FLAG_REASON_SET` 擴 10 種;§1.2 / §1.4 新 row |
| 4 | **`result_status` 新增 `fallback_success`**(不在學生結果 schema,在 run record JSONL內;前面 attempt records 維持 `validator_fail` 保留 audit 軌跡)| `server/lib/run-logger.js` JSDoc enum 4 → 5 種 |
| 5 | **Pass 2 不做對稱 fallback**(YAGNI + Pass 2 缺對等 ground truth 背書 / Phase 7 沒這需求)| Pass 2 route / runPass2 / pass2-validate.js 不動 |

### `hasFullC1cEndorsement` 語意(精準對齊 spec §2.2 條 4)

```
hasFullC1cEndorsement(aiResult): boolean
  ≡ 每個 big_question 都滿足:
    - scoring 存在 + total_points 是 number
    - per_unit_type ∈ {"格", "小題", null}
    - "格" / "小題":per_unit_points 是 int > 0 + 整除 + derived == actual(pos 或 sub_q)
    - null:actualPos === 1(對齊 single_pos 預期)
  AND
  - 所有 big_q 的 total_points 加總 === 100(對齊 Sprint A 鎖定 #3)
  AND
  - big_questions 數量 ≥ 1
```

→ 比 `validateC1c(p).ok === true` **嚴**:後者只保證「沒任何 flag」(缺 scoring 的 big_q 會被 skip 不算 flag,仍可能 ok=true);前者要求每個 big_q 都被主動覆蓋驗證。
→ 純函式不 mutate。

### 觸發行為(fallback 內依序執行)

1. push `driver_fallback_self_check` flag 進 `extraction_notes.flagged_items[]`(scope=structure)
2. `logRunRecord(buildRunRecord({ resultStatus: 'fallback_success', validatorFailure: 'self_check_inconsistent', attemptIdx: attempts.length + 1, ... }))`(額外一筆 record)
3. 接 success path 共用:`canonicalizePass1Totals` + `applyC1cFlags` + DB / flag store / return ok:true
4. response 加 `fallback_triggered: true` + `result_status: 'fallback_success'`(讓 client 端能識別)

**冪等性**:fallback path 不再額外呼叫 canonicalize/applyC1cFlags(交給 success path)— 但 success path 上 canonicalize 已被驗證冪等(totals 已對齊 leaf → 不會再產 flag),applyC1cFlags 在 endorsement=true 時 flags=[] 不會 push。

### Phase 1-7 落地

| Phase | 動作 | 段落 |
|---|---|---|
| A | `pass1-validate.js`:加 `hasFullC1cEndorsement` helper + `PASS1_FLAG_REASON_SET` 加 `driver_fallback_self_check` | code |
| B | `server/index.js` Pass 1 route:`if (!result.success)` 內加 fallback path | code |
| C | driver `runPass1` 對稱 fallback | code |
| D | `run-logger.js` JSDoc enum 加 `fallback_success` | code |
| E | spec doc v0.7 → v0.7.1(header / §1.2 / §1.4 / §8.18 拍板 + footer)| 本檔 |
| F | smoke test 加 +18 個 case(`hasFullC1cEndorsement` 1+7 negative;fallback precondition 1+6 negative)— **全過 126/126** | `scripts/diagnostics/smoke_sprint_b_b1.mjs` |
| G | **regression**:重跑 s3 Pass 1(~NT$3),驗 fallback 觸發 + JSONL 記 fallback_success + 結構落地 | 待授權 |

### Pass 2 不對稱實作理由(對齊 spec §2.5)

Pass 2 缺對等 ground truth 背書機制(Pass 2 是讀標準答案抽 expected,沒有對等於「卷面配分」的客觀檢查信號)。
若未來 Pass 2 也有類似 ground truth(例如「答案數 = 配分數」等對稱檢查),再開 v0.8 對稱實作。**目前 YAGNI**。

### 驗收門檻(對齊 spec §4)

- ✅ Phase F smoke 126/126(8 個 hasFullC1cEndorsement 直接測 + 7 個 fallback precondition 模擬)
- ✅ Phase G dry simulation(0 cost):用既有 v0.7 Phase 7 s3 raw (success=false, endorsement=true) 餵 driver fallback path,6/6 PASS — fallback 觸發 + canonicalize 把 totals/detected {3,15,42}/{3,15,62} → leaf {3,12,41} + push `driver_fallback_self_check` flag + transformPass1Flags 認新 reason + canonicalize 後 validatePass1Output PASS + applyC1cFlags 0 mismatch
- ⚠️ Phase G API regression(s3 Pass 1 重跑 USD $0.20 / TWD 6.32;累計 ~TWD 44.5 / NT$200 gate 22.2%):**這次 attempt 2 retry_success → 走 success path,fallback path 沒被觸發**(API 非決定性,結構 sq=18/pos=43 跟 v0.7 Phase 7 raw 的 sq=12/pos=41 不同;對齊 §8.17 「v0.7 prompt 副作用是隨機浮動」認識);這次驗到 success path + C1b canonicalize + C1c 真實 2 mismatch flag(Q1 derived 13 vs actual 14 / Q2 derived 17 vs actual 18)+ JSONL retry_success;**fallback path end-to-end 真跑驗證留下次自然 fail case**
- ✅ Accept(2026-06-04 user 拍):dry sim + smoke + success path 已足(fallback path 邏輯被 dry sim 6/6 + smoke 8 unit test 覆蓋;真跑 API 賭 fallback case 不可靠)

### 嚴守邊界(對齊 spec §5)

- ❌ 不改 `runWithRetry` 內部(保留 retry-1 紀律 + 內部一致檢查 audit 軌跡)
- ❌ 不改 Pass 1 prompt(嚴守 v0.6.1 教訓)
- ❌ 不改 `validateC1`(內部一致檢查仍有 audit 價值,別關掉)
- ❌ 不在學生結果 schema 加 fallback_success 欄(只在 run record JSONL 內)
- ❌ Pass 2 不對稱實作(YAGNI)

---

## 8.19 v0.7.1 → v0.8 拍板(2026-06-27 TR1 Phase 1c — Pass 1 prompt 加【負面範例】section)

對應 `docs/SPEC_tr1_accuracy_fixes.md` §3(web Claude review 版 → user 2026-06-27 拍板)。

**直接動機**:R01-R28 老師人工 review 留的「示意格誤算 / 共三格 / 不應該存在 / 應該只有一格」共 62 次同類錯誤(對齊 `docs/TR1_R01-R28_ERROR_ANALYSIS.md` §3.2)。TR1 Phase 1b §2 `derive-pos-points.mjs` 用 `pos_points_indivisible` flag 從另一條路 surface 同類問題;§3 從 prompt 端正面 catch + 引導 AI 自我修正。

### 動了什麼

| # | 動作 | 範圍 |
|---|---|---|
| 1 | **§1.3 PROMPT 末段【嚴格規則】後,加【負面範例:哪些不是作答 pos】section** | 對齊 SPEC tr1 §3「選項 B」放置;含最高總則(凌駕四條)+ 4 條負面範例(示意/裝飾格 / 印好範例算式格限縮 / 重複確認格 / 純展示性子題)+ 收束句 |
| 2 | **`server/lib/pass1-prompt.js` PROMPT_TEXT 同步** | 逐字 copy from spec §1.3,backticks 用 `\\\`` 跳脫;對齊 .js header「PROMPT_TEXT 是 spec 原樣複製」原則 |
| 3 | **`PASS1_PROMPT_VERSION` `pass1-v0.7` → `pass1-v0.8`** | 量測 JSONL 紀錄要看到 prompt 版本變動才能切割 v0.7 vs v0.8 sample 統計 |
| 4 | **`pass1-prompt.js` top comment 補 v0.8 註記** | 維持「每版本紀錄歷程」傳統 |
| 5 | **不動 `pass1-validate.js`** | §3 沒新 validator,純 prompt instruction 改 |

### 嚴守 v0.6.1 教訓(對齊 v0.7 spec §2.3 紀律 + SPEC tr1 §3 設計)

v0.6 因「保守拆題」aggressive instruction → s3 Q1-2 從過拆 7 變過保守 1 → revert。
**§3「最高總則」(不確定就收進來 + 標 `needs_human`)是 v0.6 教訓的反向設計**:寧可多收一格讓人工刪,絕不靜默丟掉一格。漏掉真實格 = 系統永遠不批改 = 最嚴重靜默錯誤。

但實際 AI 行為要重跑才能驗證,本輪 sync 完不重跑(對齊 SPEC tr1 §5 成本閘 + 「方法論一致 > 早期修正」紀律 + user 2026-06-06「strict 紀律維持」)。

### 驗證計畫(對齊 SPEC tr1 §4 Layer 1;本 PR 不含)

後續另開 Phase「重跑」task 由 user 拍 cost gate 後動:

- **estimate**:Pass 1 only ~ NT$0.04/卷 × 42 ≈ NT$2(本機已重跑 paper-38 Pass 1 v0.7 ≈ NT$3 cost reference)
- **單卷 dry-run**:R06 / R14(基準對照組)— 確認新 prompt 不誤刪真實 pos
- **canary**:選 5 卷不同題型 + 包含已知「示意格」case(R03/R04 對應 review note)
- **全跑階段**:42 卷重跑 + 跟 §1 reconcilePointSums 重驗 + 對照 R*_review.json 看 `p1_` phantom flag 是否減少
- **硬性失敗條件**(對齊 SPEC tr1 §4 line 111):**R06/R14 任何真實 pos 消失** → 自動 diff 抓「本來有、現在沒了」的 pos = 製造靜默漏格 → **revert v0.8**

### 範圍邊界(對齊 v0.7.1 spec 嚴守邊界 + SPEC tr1 §6)

- ❌ 不動 §11 禁區(`grading-prompt.js` v1 / Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`)
- ❌ 不動 Pass 2 prompt / Pass 3 prompt(prompt 改動風險獨立評估)
- ❌ 不動 `pass1-validate.js`(沒新 validator)
- ❌ 不動 `runWithRetry` / `validateC1` / `validateC1c`(audit 機制不調)
- ❌ 不重跑(本 PR 0 API cost;驗證另開 task)
- ❌ 不直推 origin/main(對齊 SPEC tr1 §6 + multi-machine 紀律)

---

## 8.20 v0.8 → v0.9 拍板(2026-06-27 matching 題型管線 §10 第 3 步 — Pass 1 加 matching 辨識)

對應 `docs/SPEC_matching_pipeline.md` §2(user 2026-06-27 拍板 §10 第 3 步,單獨 commit 後停下等 Jason 看完再進第 4 步)。

**直接動機**:R13 audit 顯示連連看題從一開始就無 schema / prompt 支援 → blueprint 全標 `type="unknown"`,Pass 2 無從抽 expected,Pass 4 無從比對。SPEC §0 結論:**結構/schema 缺口,非 perception failure**;從 Pass 1 起逐步補管線。

### 動了什麼(§10 第 3 步,單獨 commit)

| # | 動作 | 範圍 |
|---|---|---|
| 1 | **§1.3 PROMPT (b) kind** 加 `match_from`(僅 type='matching' 時用,每 pos 帶 `left_item`)| 對齊 SPEC §1 建模:每個左欄項目 = 一個 pos |
| 2 | **§1.3 PROMPT (d) type** 加 `matching`,務必保守判定(指向 (f) 詳細規則) | 對齊 SPEC §1 type 擴集合 |
| 3 | **§1.3 PROMPT 新 (f) section**:matching 辨識信號(結構為主、文字為輔、排除「連續/連加/相連/連同/人名連」誤判)+ 輸出結構(`right_options[]` ABCD label 由上而下、`pos.kind='match_from'` + `left_item`、pos 數 = 左欄項目數) | 對齊 SPEC §2 「辨識信號 + 結構」逐字 |
| 4 | **§1.3 PROMPT 輸出格式 JSON 範本**:sub_q 加 `type` 擴 matching、`right_options[]`;pos 加 `kind` 擴 match_from、`left_item` | schema 範本對齊 |
| 5 | **§1.3 PROMPT【嚴格規則】**:type 凍結 5 種 + 加 `kind 凍結 3 種`(match_from 僅 matching 時用)+ 加 `matching 專屬規則` 4 條(右欄 ABCD 規約、kind+left_item 必填、pos 數=左欄數、保守紀律) | 規則層落地 |
| 6 | **§1.4 C4/C5 validation rules** 更新:C4 kind 改 3 種、C5 type 改 6 種 | validator 條目同步 |
| 7 | **`server/lib/pass1-prompt.js`** PROMPT_TEXT 同步 + `PASS1_PROMPT_VERSION` `pass1-v0.8` → `pass1-v0.9` + top comment 補 v0.9 註記 | code 落地 |
| 8 | **`server/lib/pass1-validate.js`** `PASS1_KIND_SET` 加 `match_from`、`PASS1_TYPE_SET` 加 `matching`(additive,不擴 reason/scope set) | validator 落地 |

### ABCD 標籤選擇(user 2026-06-27 拍板,凌駕 SPEC 範例)

SPEC §1 範例用「甲乙丙」當右欄 label;user 拍板採用 **ABCD 大寫英文**做工作標籤集(Q2 後若改可一鍵換)。理由:鍵盤輸入容易、跨字型穩、ASCII 排序天然(對應「由上而下」)。

### 嚴守保守紀律(v0.6.1 教訓 + SPEC §2 「結構為主」)

v0.6 因 prompt 拆題過度 aggressive instruction → s3 Q1-2 從過拆 7 變過保守 1 → revert。
**v0.9 matching 辨識**從反方向收緊:**只有指令文字、無兩欄畫線結構 → 不是 matching**;**不確定 → 維持 `type="unknown"` + flag,絕不靜默改判**。SPEC §2 排除清單(連續/連加/連減/相連/連同/人名「連」)直接寫進 prompt,防誤判一般題為 matching(這是 v0.9 最大回歸風險來源)。

### 驗證計畫(留 §10 第 7 步,本 PR 不含)

- **§10 第 4 步**(下個 commit):Pass 2 prompt 加 matching mode + reason
- **§10 第 5 步**:Pass 4 grader 加 matching 分支
- **§10 第 6 步**:合成 fixture(無 API)做 round-trip
- **§10 第 7 步**:R13 dry-run(單卷 ≤ NT$0.05)看 Pass 1 是否辨識為 matching
- **§10 第 8 步**:Layer 1 regression(對 R06/R14 等非 matching 卷確認 type 不被誤改)
- **硬性失敗條件**:R06/R14 任何 sub_q 從非 matching 被改判為 matching → revert v0.9

### 範圍邊界(對齊 SPEC §6 + CLAUDE.md §11 禁區)

- ❌ 不動 §11 禁區(grading-prompt.js v1 / Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys`)
- ❌ **不動 Pass 2 / Pass 3 / Pass 4 prompt + grader**(留 §10 第 4/5 步)
- ❌ 不動 `pass2-validate.js`(留 §10 第 4 步同 commit extend mode + reason set)
- ❌ 不動 `runWithRetry` / `validateC1` / `validateC1c`(audit 機制不調)
- ❌ 不重跑(本 PR 0 API cost;dry-run 留 §10 第 7 步)
- ❌ 不直推 origin/main(對齊 SPEC §6 + multi-machine 紀律 + CLAUDE.md §3)
- ❌ DB 不動 migration / schema(jsonb 自由欄;對齊 §10 第 2 步 schema 約束調查結論:無 enum / zod / DB CHECK)

---

## 8.21 v0.9 → v0.10 拍板(2026-06-27 matching 題型管線 §10 第 4 步 — Pass 2 加 matching mode)

對應 `docs/SPEC_matching_pipeline.md` §3(user 2026-06-27 拍板 §10 第 4 步,單獨 commit 後停下等 Jason 看完再進第 5 步)。

**直接動機**:§10 第 3 步已讓 Pass 1 能辨識 matching + 輸出 `right_options` 結構;但 Pass 2 還只有 3 個 expected mode(`exact / acceptable / checkbox`),沒有欄位能表達「配對到右欄哪個 label」。本步驟把 Pass 2 補上 matching mode,使「matching 結構從 Pass 1 流到 Pass 2 expected」這條路成立。Pass 4 比對邏輯留 §10 第 5 步。

### 動了什麼(§10 第 4 步,單獨 commit)

| # | 動作 | 範圍 |
|---|---|---|
| 1 | **§2.3 PROMPT Phase 2 (c)** 加 `kind="match_from"` 分支 | 對齊 SPEC §3:一對一 target / 多對 targets + flag / 比對 desc 找 label / 無法判定 → null + matching_ambiguous;target 必須用 Pass 1 right_options.label(非 desc 非自編號) |
| 2 | **§2.3 PROMPT 嚴禁幻覺** 加第 5 條 `matching_ambiguous` | 對齊 SPEC §3:無法確定標準配對 → expected=null + flag |
| 3 | **§2.3 PROMPT 輸出格式 JSON 範本**:flagged_positions.reason 列舉加 `matching_ambiguous`;新增「expected 各 mode 範例」block(含 matching 一對一 / 多對 edge case) | schema 範本對齊 |
| 4 | **§2.3 PROMPT【嚴格規則】**:mode 集合擴 4 種;matching mode 必有 target (string) 或 targets (≥ 2 string array) 二擇一;matching ↔ match_from 強對應;reason 集合擴 6 種(prompt 視角,不含 system-only coverage_canonicalized);不修改 Pass 1 既有欄位加 `right_options / left_item` | 規則層落地 |
| 5 | **§2.2 reason 表** 加 `matching_ambiguous` 列(僅 kind="match_from" 適用) | 對齊新 reason |
| 6 | **§2.4 C3/C4/C5/C6 validation rules** 更新:C3 mode 4 種、C4 matching payload + 強對應、C5 註記 right_options/left_item 不在 server 端 C5 檢查、C6 reason 7 種(含 system flag) | validator 條目同步 |
| 7 | **`server/lib/pass2-prompt.js`** PROMPT_TEXT 同步 + `PASS2_PROMPT_VERSION` `pass2-v0.5` → `pass2-v0.6` + top comment 補 v0.6 註記 | code 落地 |
| 8 | **`server/lib/pass2-validate.js`** `PASS2_EXPECTED_MODE_SET` 加 `matching`、`PASS2_FLAG_REASON_SET` 加 `matching_ambiguous`(additive,不動既有成員)+ C4 加 matching 分支(target/targets 二擇一 + matching↔match_from 強對應)+ JSDoc 同步 | validator 落地 |

### C4 matching 分支(server-side 對齊,實作備註)

Jason 步驟 4 指令明列只 extend 兩個 Set;C4 加 matching 分支屬「為讓 prompt 嚴格規則自洽的對齊動作」(否則 mode='matching' 但 target/targets 都空也會被視為 C4 通過,違反 prompt 規則)。對齊 PROJECT 記憶「指令隱含的邏輯對齊不算越權」+「無論做不做都主動 flag + 提供 revert 選項」:

- **Revert 選項**:若 Jason 認為超出 step 4 scope,可在下一 commit 把 C4 matching 分支刪除,留純 mode set + reason set 的 additive。屆時 mode='matching' 但 payload 缺失只能靠 prompt 端紀律守住,不會被 server 端 BLOCK / retry。
- **保留理由**:對齊 prompt 嚴格規則「matching mode 必有 target 或 targets;二擇一」+「matching ↔ match_from 強對應」這兩條 server-checkable 規則,讓 Layer 3 validator 不退化。

### 嚴守 v0.6.1 教訓(對齊 Pass 1 v0.9 同款紀律)

- v0.6 教訓:prompt 過度 aggressive instruction → 過保守 regression → revert
- **v0.6 matching mode 從反方向收緊**:本期只開「一對一」標準路徑,多對 edge case 走 flag(本期不保證準);無法判定 → null + matching_ambiguous,**絕不從常識 / 印刷字推測 target**(沿用 §2.3 嚴禁幻覺體系)
- 不確定 → expected=null + flag,絕不靜默掰 target

### 驗證計畫(留 §10 第 5-9 步,本 commit 不含)

- **§10 第 5 步**(下個 commit):Pass 4 grader 加 matching 比對分支 +「讀線」主路徑(對齊 SPEC §5 (B);(A) 寫代號路徑 deferred)+ `pass4-grading-validate.js` 若有 verdict-reason Set 則 additive 擴 `matching_line_ambiguous`
- **§10 第 6 步**:合成 fixture(無 API)做 Pass 4 比對邏輯 round-trip
- **§10 第 7 步**:R13 dry-run(單卷 ≤ NT$0.05)看 Pass 2 是否抽出正確 target(對照人工複核 right_options.label)
- **§10 第 8 步**:Layer 1 regression(對 R06/R14 等非 matching 卷確認 expected.mode 不被誤改成 matching)
- **硬性失敗條件**:R06/R14 任何 expected.mode 從非 matching 被改判為 matching → revert v0.10

### 範圍邊界(對齊 SPEC §8 + CLAUDE.md §11 禁區)

- ❌ 不動 §11 禁區(grading-prompt.js v1 含其舊 matching 邏輯 / Make.com / TeacherPage / StudentContext / games.config / TTS / 點數規則 / `/api/upload` / `students` / `answer-keys` / `homework_status`)
- ❌ **不動 Pass 1 / Pass 3 / Pass 4 prompt + grader**(Pass 1 v0.9 已 done;Pass 4 留 §10 第 5 步)
- ❌ 不動 `pass1-prompt.js` / `pass1-validate.js`(§10 第 3 步已 done)
- ❌ 不動 `runWithRetry` / `validateC1` / `validateC1c` / `validateC7b` / `canonicalizePass2Coverage`(audit 機制不調)
- ❌ 不重跑(本 PR 0 API cost;dry-run 留 §10 第 7 步)
- ❌ 不直推 origin/main(對齊 SPEC §8 + multi-machine 紀律 + CLAUDE.md §3)
- ❌ DB 不動 migration / schema(blueprints.structure 是 jsonb;§10 第 2 步 schema 約束調查確認無 enum / zod / DB CHECK)
- ❌ 不 merge PR #8(獨立軌道,等 R29-R42 audit)

---

*End of SPRINT_B_B1_PROMPT_DRAFT.md*
*v0.1 Generated 2026-05-30 Sprint B Day 1*
*v0.2 Revised 2026-06-01 Sprint B Day 1.5(prompt 草稿迭代,未進 code)*
*v0.3 Revised 2026-06-01 Sprint B Day 1.5(Pass 1 unknown_type 出口 + flag record schema,未進 code)*
*v0.4 Revised 2026-06-01 Sprint B Day 1.5(§5 Q1-Q7 拍板 + 第38回已知特例 + 印刷字不算 pos + Q4 預設關 acceptable + §4.4 人工時間防呆「碼錶非時間戳」,未進 code)*
*v0.5 Revised 2026-06-01 Sprint B Day 1.5(§3.5 + §4.4 涵蓋率 refinement — 4 個第一級指標必並列,防只報準確度自欺,未進 code)*
*v0.6 Revised 2026-06-03 Sprint B Day 4(C1b + C7b validators + canonicalize + Pass 1 prompt 強化「括號識別」+ 拆題保守原則;**已落地 code** commit `6f89c60`;Phase F smoke + Phase G regression 待跑)*
*v0.6.1 Revised 2026-06-03 Sprint B Day 4 Phase G 後(**revert Pass 1 prompt 改動**:Phase G s3 Pass 1 重跑顯示 prompt 矯枉過正、比 round 2 人工修正更差;**保留 C1b/C7b validator + canonicalize**:它們跟 prompt 拆題無關,4/4 觸發救 audit 軌跡有用;**新方向**「每格 X 分 / 共 XX 分」推算 pos 數記入 §8.15,留 v0.7 / Pass 3 整合)*
*v0.7 Revised 2026-06-03 Sprint B Day 5 主題 — C1c 用卷面配分推算 pos 數(對齊 web Claude v0.7 spec draft):Pass 1 prompt 加 scoring extraction(extraction-only,4 欄)+ `validateC1c` / `applyC1cFlags`(`pass1-validate.js`)+ 5 個新 system reason(`scoring_*`)+ `PASS1_PROMPT_VERSION` 升 `pass1-v0.7`;**嚴守 v0.6.1 教訓**:Phase 2 (a)-(d) 拆題行為完全維持不動,只加 scoring 抽取。詳 §8.16*
*v0.7 Phase 7 完成 2026-06-04 Sprint B Day 5/6 — 3 paper Pass 1 重跑(cost TWD 13.41,累計 TWD 38.16 / NT$200 gate 19%);**C1c 機制驗證成功**(scoring 12/12 抽對 + 第 38 回 Q2 月曆圈漏抓被自動 surface);**意外副作用**:s3 v0.7 raw 結構對齊 round 2 真實(Q1-5 phantom 消失,Q1=13/Q2=17/Q3=11);driver C1 retry fail block 機制與 C1c 不協調 → 留 v0.7.1 處理。詳 §8.17*
*v0.7.1 Revised 2026-06-04 Sprint B Day 6(對齊 web Claude v0.7.1 spec draft + §8.17 finding #5):driver / route caller-side fallback — `if (!result.success)` 內若 `validation.kind='self_check_inconsistent'` + `parsed` 完整 + `hasFullC1cEndorsement(parsed)===true` 則跳過 BLOCK 改走 success-with-warning(result_status='fallback_success' + 加 `driver_fallback_self_check` system flag + 接 success path canonicalize/applyC1cFlags/DB/flag store/return ok:true);新 helper `hasFullC1cEndorsement` 比 `validateC1c().ok` 嚴(要求每個 big_q 都被 scoring 主動覆蓋驗證);`PASS1_FLAG_REASON_SET` 擴 10 種;`run-logger.js` result_status enum 擴 5 種;Pass 2 不對稱實作(YAGNI);smoke 126/126(+18 cases);Phase G dry sim 6/6 + API regression(TWD 6.32,累計 ~TWD 44.5 / 22.2% gate)— attempt 2 retry_success 走 success path 沒觸發 fallback(API 非決定性),user 拍 Accept(fallback path 邏輯已被 dry sim + smoke 覆蓋)。詳 §8.18*
*v0.8 Revised 2026-06-27 TR1 Phase 1c(對齊 `docs/SPEC_tr1_accuracy_fixes.md` §3 web Claude review 版,user 2026-06-27 拍板):Pass 1 prompt §1.3 末段【嚴格規則】後加【負面範例:哪些不是作答 pos】section(最高總則「不確定就收進來 + 標 needs_human」+ 4 條負面範例:示意/裝飾格、印好範例算式格限縮、重複確認格、純展示性子題 + 收束句);`PASS1_PROMPT_VERSION` 升 `pass1-v0.8`;不動 validator;**不重跑驗證**(留後續 task,SPEC tr1 §4 Layer 1 cost gate)。詳 §8.19*
*v0.9 Revised 2026-06-27 matching 題型管線 §10 第 3 步(對齊 `docs/SPEC_matching_pipeline.md` §2,user 2026-06-27 拍板):Pass 1 prompt 加 matching 辨識(b kind 加 `match_from` / d type 加 `matching` / 新 f section 寫辨識信號 + 輸出結構);輸出 schema 加 `right_options[]`(右欄 ABCD 由上而下)+ `pos.left_item`;嚴格規則加 kind 凍結 3 種 + matching 專屬規則 4 條(保守紀律);§1.4 C4/C5 同步;`pass1-prompt.js` PROMPT_TEXT 同步 + `PASS1_PROMPT_VERSION` 升 `pass1-v0.9`;`pass1-validate.js` `PASS1_KIND_SET` 加 `match_from`、`PASS1_TYPE_SET` 加 `matching`(additive);**不動 Pass 2/3/4**(§10 第 4/5 步);**不重跑**(留 §10 第 7 步 dry-run);ABCD 標籤集 user 拍板凌駕 SPEC 範例的甲乙丙。詳 §8.20*
*v0.10 Revised 2026-06-27 matching 題型管線 §10 第 4 步(對齊 `docs/SPEC_matching_pipeline.md` §3 + cd02e77 SPEC §0.1 作答法 deferred 版,user 2026-06-27 拍板):Pass 2 prompt 加 matching mode(Phase 2 c kind="match_from" 分支:一對一 target / 多對 targets + flag / 比對 desc 找 label / 無法判定 → null + matching_ambiguous;target 用 Pass 1 right_options.label);嚴禁幻覺加第 5 條 matching_ambiguous;§2.2 reason 表加 matching_ambiguous;嚴格規則 mode 集合 4 種 + matching ↔ match_from 強對應 + 不修改 right_options/left_item;§2.4 C3/C4/C5/C6 同步;`pass2-prompt.js` PROMPT_TEXT 同步 + `PASS2_PROMPT_VERSION` 升 `pass2-v0.6`;`pass2-validate.js` `PASS2_EXPECTED_MODE_SET` 加 `matching`、`PASS2_FLAG_REASON_SET` 加 `matching_ambiguous`(additive)+ C4 加 matching 分支(target/targets 二擇一 + matching↔match_from 強對應,屬「為 prompt 嚴格規則自洽的對齊動作」,Jason 可 revert);**不動 Pass 1/3/4**(Pass 1 v0.9 已 done;Pass 4 留 §10 第 5 步);**不重跑**(留 §10 第 7 步)。詳 §8.21*
