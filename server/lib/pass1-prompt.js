// server/lib/pass1-prompt.js
//
// Sprint B Day 2 — B1 Pass 1: 從空白卷(2 頁拼接圖)抽 pos 結構 + scoring 配分(v0.7 加)+ matching(v0.9 加)
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md §1.3 + §1.4(validation 在 pass1-validate.js)
// 對齊 docs/SPEC_matching_pipeline.md §2(v0.9 新增 matching 題型管線)
//
// 設計鎖點(對齊 v0.5 拍板;v0.6 prompt 拆題改動 revert;v0.7 加 scoring extraction):
// - schema_version: "sprint-b-v1"(§5.1 Q6)
// - prompt_version: "pass1-v0.7"(§4.4 量測 JSONL 用)
// - 模型: claude-sonnet-4-6 / max_tokens 8192 / temperature 0
// - unknown_type 大聲不 coerce(v0.3 拍板 #1)
// - 印刷文字不算 pos(v0.4 拍板)
// - extraction_notes 必填,即使無 flag
//
// v0.7 新增(2026-06-03 後,Day 5 主題):
// - Phase 2 (e) scoring 抽取:每個 big_question 加 scoring{total_points, per_unit_points,
//   per_unit_type, scoring_raw_text};模型自己 normalize 措辭(不寫死關鍵字清單)
// - **extraction-only**:這是新欄抽取,不是 splitting 指示;Phase 2 (a)-(d) 拆題行為
//   完全維持 v0.5 不動。v0.6 教訓:prompt 教模型「該拆幾格」會矯枉過正(已 revert)
// - C1c validator(pass1-validate.js)用 scoring 反推 pos / sub_q 數做 audit,跟 leaf
//   比對對不上 FLAG 但不 BLOCK / 不 canonicalize(對齊 v0.6 C1b/C7b 機制)
//
// v0.8 新增(2026-06-27 TR1 Phase 1c;對齊 docs/SPEC_tr1_accuracy_fixes.md §3):
// - 末段【嚴格規則】後新增獨立【負面範例:哪些不是作答 pos】section
// - 「最高總則」(凌駕四條):不確定就收進來 + 標 needs_human,絕不靜默丟掉真實格
// - 4 條負面範例:示意/裝飾格 / 印好範例算式格(限縮:只排除卷上已印好) / 重複確認格 / 純展示性子題
// - **嚴守 v0.6.1 教訓**:最高總則是「收進來優先」的反向設計,避免 v0.6 同類過保守 regression
// - 不動 Phase 2 拆題行為 / 不動 validator / 不重跑驗證(SPEC tr1 §4 驗證另開 task)
//
// v0.9 新增(2026-06-27 matching 題型管線;對齊 docs/SPEC_matching_pipeline.md §2):
// - Phase 2 (b) kind: 加 'match_from'(連連看左欄項目,僅 type='matching' 時使用)
// - Phase 2 (d) type: 加 'matching'(連連看,辨識務必保守)
// - 新 Phase 2 (f) matching 辨識信號 + 輸出結構:
//   * 主信號(結構): 左右兩欄 + 學生畫線兩兩相連
//   * 輔信號(指令文字): 「連/連起來/連到/連連看/配對/對應/相連」
//   * 排除誤判語境: 連續/連加/連減/相連/連同/人名「連」
//   * 判定規則: 結構+文字佐證 → matching;只有文字無結構 → 不是;弱/衝突 → 維持 unknown+flag
//   * sub_q.right_options[]: 右欄項目枚舉,label 由上而下指派 A,B,C,D…(大寫英文,工作標籤集)
//   * pos.kind='match_from' + pos.left_item: string(左欄項目簡描)
//   * pos 數 = 左欄項目數(數左欄,不數線)
// - **嚴守保守紀律**: 不確定 → 維持 unknown+flag,絕不靜默改判一般題為 matching(回歸風險來源)
// - validator(pass1-validate.js) 同 commit extend PASS1_KIND_SET + PASS1_TYPE_SET
// - 不碰 Pass 2/3/4(留 §10 第 4/5 步);不重跑驗證(留 §10 第 7 步)
//
// v0.6 prompt 改動歷程(已 revert,留紀錄):
// - 曾加 Phase 2 (c) 末段「題目文字內括號 / 序號 ≠ 必為答題位置」+ 拆題保守原則
// - Phase G s3 Pass 1 重跑:Q1-2 過拆(7) → 過保守(1);round 2 = 2 才對 → revert
// - C1b/C7b validator + canonicalize 保留(audit 機制,跟 prompt 拆題無關)
//
// 沿用 grading-prompt.js 的 parseGradingResponse() 做防呆(strip markdown fence / 定位第一個 {)。
//
// PROMPT_TEXT 是 v0.5 §1.3 ```text 區塊「原樣複製」,**不要在這裡改 prompt 措辭**;
// 任何修改必須先過 web Claude review + 使用者拍板 + 在 v0.X spec 同步更新,再回搬到此檔。

import { parseGradingResponse } from './grading-prompt.js';

export const PASS1_PROMPT_VERSION = 'pass1-v0.9';

export const PASS1_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 16384,
  temperature: 0,
  // 不傳:thinking / system / top_p / top_k / stop_sequences / tools(對齊 v2)
};

// ---------- v0.5 §1.3 Prompt Text(verbatim,不可在此改措辭)----------
export const PASS1_PROMPT_TEXT = `【絕對不可違反的輸出規則】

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
   - "match_from" (v0.9 新增,**僅在已確認 type="matching" 時使用**) — 連連看題的左欄項目,每個左欄項目一個 pos;每個 pos 帶 \`left_item\` 簡描(學生畫的線連到右欄哪個 label 是 Pass 2 抽 expected 的工作)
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
   - **若不在本集合內**:type 標 \`"unknown"\`(**不要硬塞 5 種**)+ 在 \`extraction_notes.flagged_items[]\` 加一筆 \`reason="unknown_type"\`,\`scope="sub_question"\`,\`sub_q_id\` 填該小題 ID,\`detail\` 描述題型特徵
   - **失敗要大聲(v0.3 拍板 #1)**:Sprint A 教訓 — type 亂塞會誤導 Pass 2 抽答案 + 人工複核;遇新題型必標 unknown,系統會 surface 給人工拍是否擴 type 集合

(e) 抽 scoring 配分(v0.7 新增 — extraction-only;**Pass 3 上線後遷過去**):
   對每個 big_question 額外抽:卷面上印在該大題標題旁的配分標註(出版社 / 老師印的「(每格 2 分,共 20 分)」這類)。抽出 4 個欄位放進 \`big_question.scoring\`:
   - \`total_points\`: int — 該大題總分(**一定要有**;「共 / 合計 / 滿分 / 總分」措辭都算)
   - \`per_unit_points\`: int | null — 每格 / 每小題的分數;若卷面有「每格 X 分」/「每小題 X 分」/「每題 X 分」就填,否則 null
   - \`per_unit_type\`: "格" | "小題" | null — 對應 per_unit_points 的單位
     - 「每格」/「每空」/「每一格」 → "格"
     - 「每小題」/「每題」 → "小題"(「每題」拿不準時填 "小題" + 加 flag,見下)
     - null = 沒有 per_unit(只給總分)
   - \`scoring_raw_text\`: string — 卷面原文照抄(含括號 / 分字),給人工查 flag 時對照

   **同義詞由你自己歸納**(讀印刷字是你的強項;**不寫死關鍵字清單**)。代表性寫法:
   - 「一、填空題(每格 2 分,共 20 分)」 → \`{total_points: 20, per_unit_points: 2, per_unit_type: "格", scoring_raw_text: "(每格 2 分,共 20 分)"}\`
   - 「三、(每小題 5 分,共 15 分)」 → \`{total_points: 15, per_unit_points: 5, per_unit_type: "小題", scoring_raw_text: "(每小題 5 分,共 15 分)"}\`
   - 「四、應用題(10 分)」 → \`{total_points: 10, per_unit_points: null, per_unit_type: null, scoring_raw_text: "(10 分)"}\`

   **拿不準時主動 flag**:若「每題」這類措辭模糊不清,在 \`extraction_notes.flagged_items[]\` 加 \`reason="other"\`,\`scope="big_question"\`,\`sub_q_id=null\`,\`pos_id=null\`,detail 寫「scoring per_unit_type 拿不準:big_q=<Q1>,卷面寫 'X',歸納成 '小題' 但需人工確認」。

   ⚠️ **scoring 只做 extraction,不影響你怎麼拆 sub_question / pos**(對齊 v0.6.1 教訓:不要靠 prompt 教模型拆題判斷;Phase 2 (a)(b)(c)(d) 拆題行為**完全維持不動**)。

(f) matching 題型辨識信號 + 輸出結構(v0.9 新增;**僅判 type="matching" 才適用**):

   **務必保守**:不確定 → 維持 \`type="unknown"\` + flag,**絕不**把一般題靜默改判成 matching(這是本版最大回歸風險來源)。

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
   - 結構信號成立 + 文字信號佐證 → \`type="matching"\`
   - **只有文字信號、無兩欄畫線結構** → **不是** matching(這是防連續題被誤判的關鍵)
   - 兩者皆弱或衝突 → **維持 \`type="unknown"\` + flag,絕不靜默改判**

   ⚠️ **這是語意提示,不是字串比對**。請結合「指令動詞 + 兩欄畫線結構」**一起判**;不可以「出現某字即判定」。

   **matching sub_q 的輸出結構**(僅 type="matching" 才填):

   - \`sub_q.right_options: [{ "label": "A", "desc": "<右欄項目簡描>" }, ...]\` — 右欄項目枚舉
     - **label 由你指派**,規約:**右欄由上而下分別賦予 \`A\`, \`B\`, \`C\`, \`D\`, ...**(大寫英文,工作標籤集)
     - **多列順序**:由上到下,**同列由左到右**(若右欄分多列則先列後欄)
     - 每筆 \`desc\` 簡描該右欄項目(中文,給人工 / 學生對照)

   - \`answer_positions\`:**每個左欄項目一個 pos**(**pos 數 = 左欄項目數**,**數左欄,不數線**)
     - \`pos_id\`:沿用 \`Q<X>-<Y>-<letter>\` 規約;左欄第 1 個 = \`-a\`,第 2 個 = \`-b\`...
     - \`kind: "match_from"\`(**僅在 type="matching" 時使用**)
     - \`notes\`:左欄項目描述(對齊 (c) notes 規約,中文 + 物理位置)
     - \`left_item\`(v0.9 新增,**僅 kind="match_from" 才填**)— 左欄項目簡描(供 Pass 2 對照標準答案、Pass 4 對照學生連線目標)
     - **不抽** 學生連到右欄哪個 label(那是 Pass 2 抽 expected 的工作)

   **預設一對一**:每個左欄項目剛好連一個右欄項目;多對 / 一對多視為 edge case → 仍按上面拆 pos,**並在 \`extraction_notes.flagged_items[]\` 加 \`reason="other"\`** 記明「matching edge case: 左欄 X 可能連多個右欄項目」,本期不展開保證。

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
- **type 凍結 5 種**(\`fill_with_printed_hint / fill_blank / fill_then_check / circle_choice / matching\`,v0.9 加 matching);**遇新題型必標 \`"unknown"\`** + 在 \`extraction_notes.flagged_items[]\` 加 \`reason="unknown_type"\`;**禁止硬塞 5 種**(對齊 v0.3 拍板 #1)
- **kind 凍結 3 種**(\`number / checkbox / match_from\`,v0.9 加 match_from);\`match_from\` **僅在** type='matching' 時使用,其他 type 出現 match_from 為錯
- **flagged_items[].reason** 必在 3 種集合內:\`unknown_type / ambiguous_pos_count / other\`
- **flagged_items[].scope** 必在 4 種集合內:\`structure / big_question / sub_question / pos\`
- \`extraction_notes\` 必填,即使結構完美無 flag(此時 \`summary="結構清晰無 flag"\`,\`flagged_items: []\`)
- **scoring 物件必填**(v0.7 新增):每個 \`big_question\` 都要有 \`scoring\` 物件,即使 \`per_unit_points = null\` 也要填 \`total_points\`;**scoring 只做 extraction,不影響 sub_question / pos 拆題判斷**
- **matching 專屬規則**(v0.9 新增,僅 type='matching' 適用):
  - \`right_options\` 必填且非空,label 依由上而下順序賦予 \`A, B, C, D, ...\`(大寫英文,工作標籤集)
  - 每個 pos 必填 \`kind="match_from"\` + \`left_item\`(左欄項目簡描)
  - **pos 數 = 左欄項目數**(數左欄,不數線);**不抽** 學生連到右欄哪個 label(那是 Pass 2 工作)
  - **辨識保守**:不確定 → 維持 \`type="unknown"\` + flag,**絕不**靜默改判一般題為 matching(回歸來源)

【負面範例:哪些不是作答 pos】(v0.8 新增)

**最高總則(凌駕以下四條,務必置於 section 最前並再次置於最後)**:

以下四類是「常見的多拆/幻影格來源」,目的是減少把不存在的作答格數進來。**但任何一格只要你無法確定它『不是』作答格,就一律當作 pos 收進來,並標 \`needs_human\`,交人工判斷。寧可多收一格讓人工刪,絕不靜默丟掉一格。** 漏掉一個真作答格 = 系統永遠不會批改它、也不會有任何 flag 響 = 最嚴重的靜默錯誤。下列四條只在你「確定」時才套用。

1. **示意 / 裝飾格**:題目用來「示範、舉例」的方格,不是學生作答格。

2. **印好的範例算式格(限縮)**:**卷面上已經印好的**範例算式 / 示範列式,不算作答 pos。
   ⚠️ **本條只排除「卷上已印好」的算式;學生要自己寫進去的空白列式空間一律算 pos**(部分評量列式本身計分,不可丟)。不確定是印好的還是要寫的 → 套用最高總則(收進來 + \`needs_human\`)。

3. **重複確認格**:同一答案在卷面重複出現的純確認格,只算一格。

4. **純展示性子題**:完全無作答需求、純說明/展示的子題,不要拆出 pos。

**規則收束句(再次提醒)**:只有確定「學生／老師會用筆寫進去的空格 / 圈選格」才算 pos;確定「不是」才套用上面四條剔除;**只要不確定,一律收進來 + 標 \`needs_human\`,絕不靜默丟。**`;

/**
 * 組裝給 Anthropic API 的 messages 陣列(Pass 1)
 *
 * @param {string} imageBase64 - 2 頁拼接空白卷照片 base64(不含 data:image/... prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @returns {Array<Object>} Anthropic SDK messages
 */
export function buildPass1Messages(imageBase64, imageMediaType) {
  return [
    {
      role: 'user',
      content: [
        {
          type: 'image',
          source: {
            type: 'base64',
            media_type: imageMediaType,
            data: imageBase64,
          },
        },
        {
          type: 'text',
          text: PASS1_PROMPT_TEXT,
        },
      ],
    },
  ];
}

/**
 * 完整呼叫 Anthropic API 跑 Pass 1。
 * Day 3 真跑才呼叫;Day 2 階段只有 smoke test 餵假輸出。
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) instance
 * @param {string} imageBase64
 * @param {string} imageMediaType
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callPass1API(anthropicClient, imageBase64, imageMediaType) {
  const messages = buildPass1Messages(imageBase64, imageMediaType);

  const response = await anthropicClient.messages.create({
    ...PASS1_MODEL_CONFIG,
    messages,
  });

  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) {
    throw new Error('Pass 1: Anthropic response has no text block');
  }

  const parsed = parseGradingResponse(textBlock.text);

  return {
    raw: response,
    parsed,
    usage: {
      input_tokens: response.usage?.input_tokens ?? 0,
      output_tokens: response.usage?.output_tokens ?? 0,
      cache_read_input_tokens: response.usage?.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: response.usage?.cache_creation_input_tokens ?? 0,
    },
  };
}
