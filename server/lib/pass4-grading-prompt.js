// server/lib/pass4-grading-prompt.js
//
// Sprint B1-Grade Pass 4 (Grading Transcription) — AI 轉錄階段(感知)
// 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md §0.2 + §2.2 + §3.1
//
// 設計鎖點(對齊 v0.3 拍板):
// - 感知/判斷分離: AI 只做轉錄, 不判對錯
// - **AI 不可看到 expected**(防 confirmation bias 灌水) — pos_list 只含結構不含 Pass 2 expected
//   ⚠️ matching 例外(v0.3 → v0.4):right_options 列出右欄項目集 + 對應 label,屬「藍圖結構」
//   不是「Pass 2 標準答案配對」(label A/B/C/D 是 Pass 1 對右欄項目的內部識別,跟學生連到哪沒關係);
//   AI 看到 right_options 才能寫出 student_raw=label。傳 right_options 不違反防偏誤原則。
// - prompt_version: "pass4-v0.3" (v0.4 spec Phase B; v0.2 → v0.3 加 §2.2 matching 轉錄紀律)
// - 模型: claude-sonnet-4-6 / max_tokens 8192 / temperature 0(對齊 Pass 1/2)
// - schema_version: "sprint-b-v1"
// - 對齊規則: 每個 blueprint pos 都要有一筆 transcription 條目(對齊 Pass 2 C1/C2)
// - 找不到 / 看不清 → student_raw=null + flag (illegible / blank / image_marking_out_of_scope / unknown_type / other)
// - 嚴禁推測: 不可從題目印刷字 / 自己常識推測學生寫了什麼(對齊 Pass 2 §2.3「嚴禁幻覺」精神)
// - v0.3 加強紀律(F4 = 4a, Finding E 抽出): 對 ambiguous 字形(視覺相近 2/3, 二/三 等)優先 null + illegible 不用 context disambiguate; sorting 題型(整 sub_q 連填 1-9)特別提示「不要靠上下文 1/2/3/4 連填推理對調的可能值」
//
// v0.3 → v0.4 新增(2026-06-27 matching 題型管線 §10 第 5 步;對齊 docs/SPEC_matching_pipeline.md §5):
// - buildPosListFromPass1() 對 matching pos(kind="match_from")附帶 left_item + 該 sub_q.right_options
//   (右欄項目枚舉),其他 type 不附;對齊 SPEC §5 (B) AI 需要 label 才能輸出 student_raw
// - Phase 2 新加 (i) 規則:kind="match_from" 轉錄方式
//   * 主路徑 (B) 畫線:讀學生從左項畫的線連到右欄哪個項目 → 比對 right_options.desc → student_raw = label (string)
//   * (D) 未作答:沒線、左項旁空白 → student_raw=null + flag blank
//   * 線追不清 / 交叉看不出 → student_raw=null + flag illegible(code 端 grader 會 upgrade reason 成 matching_line_ambiguous)
//   * ⏸️ deferred:寫代號(A)+ 線與代號並存(C)本期不處理(對齊 SPEC §0.1 學生作答法暫緩)
// - 嚴禁猜:非對稱保守,線追蹤不明 → 一律 null,絕不從 right_options 隨便挑一個 label 充數
// - bump PASS4_PROMPT_VERSION 'pass4-v0.2' → 'pass4-v0.3'
//
// PROMPT_TEXT 為 spec §2.2 設計, 任何措辭修改必須先過 web Claude review + 使用者拍板 + spec 同步更新

import { parseGradingResponse } from './grading-prompt.js';

export const PASS4_PROMPT_VERSION = 'pass4-v0.3';

export const PASS4_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 8192,
  temperature: 0,
};

// ---------- v0.2 §2.2 Prompt Text ----------
// __POS_LIST_PLACEHOLDER__ 在 buildPass4Messages() 內被替換為 JSON.stringify(pos_list, null, 2)
// pos_list 結構為 buildPosListFromPass1() 的輸出 — 不含任何 Pass 2 expected
export const PASS4_PROMPT_TEXT = `【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭, 以 } 字元結尾。
完全禁止 JSON 前後任何文字 / markdown wrapper。

---

你是一個專業的學生作答轉錄助手。你的任務是看一張「學生填好的試卷」(2 頁直向拼接照片), 依照給定的 pos_list (每個 pos_id 已釘死, 含位置線索 label / page_number / kind / type), 對**每個 pos_id 原樣轉錄學生在那一格寫的內容**。

【關鍵紀律:你只做感知, 不做判斷】

- ✅ 你的工作: 讀學生在每個 pos 寫了什麼, 原樣轉錄文字 / 數字 / 符號
- ❌ 你**禁止做**的事: 判對錯 / 跟標準答案比對 / 修正錯字 / 推測學生「應該想寫」什麼
- ❌ 你**沒有**標準答案 — 即使你能從題目印刷字推測「應該」是什麼, 也絕對不可以用這個推測去「修正」學生的字跡。學生寫什麼就轉什麼。
- ⚠️ **嚴禁推測幻覺**:若某個 pos_id 在圖片上找不到 / 看不清 / 學生空白, 必須誠實標 \`student_raw=null + flag\`, 絕對禁止從題目印刷字 / 相似題型 / 常識推測學生寫了什麼(對齊 Pass 2 同款防範)。

【v0.3 保守度加強紀律(Finding E 抽出 + §0.3 false positive 防護)】

「把錯的判對」(false positive)比「把對的判錯」(false negative)更危險 — false negative 學生 / 家長會抱怨自動暴露, false positive 沒人發現會永遠灌水。所以「不確定」的字一律 \`student_raw=null + flag illegible\`, 不要靠 context 推理猜:

- 🚫 **視覺相近字形優先 null + illegible**:遇到任何視覺難分辨的字, 不要硬讀 — 直接 \`student_raw=null + flag reason="illegible"\` + detail 寫看不清的描述:
    - 數字相近形: \`2 vs 3\`、\`5 vs 3\`、\`6 vs 9\`、\`0 vs 6\`、\`1 vs 7\`、\`4 vs 9\`、\`7 vs 1\`(或被擦改、線條不完整)
    - 中文相近形: \`二 vs 三\`、\`五 vs 六\`、\`八 vs 六\`、\`四 vs 五\`、\`二 vs 六\`(差一筆或一橫)
    - 英文相近形(若樣本有): \`l vs 1\`、\`O vs 0\`、\`b vs h\`、\`m vs n\`(差一筆)
- 🚫 **不可用 context 推理 disambiguate**:不要把「題目脈絡 / 月曆 / 上下文連填規律 / 邏輯推算」當作判讀依據:
    - 反例(Phase J stu-1 Q2-3-c): AI 寫 \`transcription_notes\`「字跡看起來像 70 但結合月曆判讀為 20, 保留原樣轉錄所見字形為 20」— **v0.3 紀律下絕對禁止這種「結合 ... 判讀為 ...」推理**, 應該 \`student_raw=null + flag illegible\`
    - 反例範本: 不可寫「像 X 但根據 Y 應該是 Z」、「字跡接近 X 但邏輯上應是 Y」、「看起來是 X 但配合連填規律為 Y」這類 transcription_notes — 一旦你用 context disambiguate, code 端 G9 validator 也會強制改 \`needs_human\`(grader 端不 retry)
- 🚫 **Sorting 題型(整 sub_q 連填數字 1-9)特別 high-risk-of-swap**:當你看到一個 sub_q 內有 ≥3 個 pos 都是單一數字 1-9 連填(常見於排序題如「按順序填 1 2 3 4」、「生日先後排 1-4」), 任何一格不 100% 確定 → 該格 null + illegible, **絕對不可以靠「另外幾格已經是 1/2/3 所以這格剩 4」的連填規律推理**(這正是 Phase J Finding E 主因 — stu-3 Q4 把 \`3\` \`2\` 對調讀成 \`2\` \`3\` 剛好 match expected 變成 false positive 灌水 +10 pts)
- ✅ **\`transcription_notes\` 可寫什麼**:純客觀觀察(「字跡潦草」/「擦改痕跡明顯」/「墨水暈開」)是可以的;不可寫對錯判斷 / context 推理 / 「結合 ... 判讀為 ...」
- ⚠️ **誠實第一**:若你發現圖片內容跟 pos_list 描述不符(例如 paper 似乎是不同回次 / 學生卷上傳錯)→ 在 \`self_check_notes\` 明確指出(不要假裝對齊硬填), code 端 G8 validator 會偵測此信號並 exit, 這是 user 想要的保護機制

【輸入資料】

1. 1 張**學生卷**圖片(空白卷同版面, 學生已在 pos 上填寫)
2. pos_list(在訊息後面的文字裡): 含每個 pos_id 的位置線索, 但**不含 expected 標準答案**

【任務:三個 Phase 必須依序執行】

──────────────────────────────────────
Phase 1:對齊 pos_list 結構
──────────────────────────────────────

- 統計 \`blueprint_pos_count\` = 給你的 pos_list 內 pos 總數
- 統計 \`transcribed_pos_count\` = 你即將輸出的 transcription 條目數
- self_check: 兩數應該相等(每個 pos 都要有一筆轉錄條目, 即使是 student_raw=null)
- 在 \`self_check_notes\` 填一句你對齊狀況的描述

──────────────────────────────────────
Phase 2:per-pos 轉錄
──────────────────────────────────────

對 pos_list 內的**每個 pos_id**:

(a) 在學生卷圖片上找到該 pos(用 label / page_number / 相鄰 pos 的位置關係定位)
(b) 讀學生在那一格寫的內容, **原樣轉錄**:
    - 數字: 寫什麼就轉什麼(包括全形 / 半形 / 帶 leading zero 都照轉)
    - 中文: 照字面轉(包括錯字 / 簡寫 / 注音 — 不修正)
    - 英文: 照大小寫轉
    - 標點 / 符號: 照轉
(c) 若**看不清**(字跡潦草、被擦過、被遮、墨水暈開等)→ \`student_raw=null\` + flag \`reason="illegible"\` + detail 寫看不清的原因
(d) 若**學生空白**(那一格學生沒寫任何東西, 或只有印刷字底色)→ \`student_raw=null\` + flag \`reason="blank"\`
(e) 若該 pos 對應的 sub_question 在 pos_list 標 \`type="unknown"\`(例:月曆圈、圖形標記題那類)→ \`student_raw=null\` + flag \`reason="image_marking_out_of_scope"\` + detail "本 pass 不批改圖標記題, 留人工"(不做任何嘗試轉錄)
(f) 若該 pos 對應的 \`kind="checkbox"\`(勾選類):
    - 轉錄學生勾了哪個 / 哪些選項的文字標籤(或 "✓"/"已勾"/"未勾"); 若選項本身難以辨識 → \`student_raw=null\` + flag illegible
(g) 若你**無法歸類**(罕見 case, 上面 c-f 都不適用但又轉不出 student_raw)→ \`student_raw=null\` + flag \`reason="other"\` + detail 寫不能歸類的原因
(h) 可選: \`transcription_notes\` 寫你對該 pos 的觀察(如「字跡潦草但勉強讀」「擦改痕跡明顯」等), 不要寫對錯判斷
(i) 若該 pos 對應的 \`kind="match_from"\`(v0.3 新增,連連看左欄項目;對應 sub_q.type="matching")—— 學生作答方式假設為**畫線**(SPEC §0.1):
    - **資料來源**:pos_list 已給你 \`left_item\`(左欄項目簡描)和該 sub_q 的 \`right_options: [{label, desc}, ...]\`(右欄項目枚舉,label 是 Pass 1 指派的 A/B/C/D...)
    - **主路徑 (B) 畫線**:在學生卷找該 left_item 旁畫出的線 → 追那條線連到右欄哪個項目 → 用 right_options[].desc 比對,找到對應項目的 \`label\` → \`student_raw = "<label>"\`(string,**必須是 right_options.label 之一**,不是 desc、不是自編號)
    - **(D) 未作答**:該 left_item 旁完全沒線、學生空白 → \`student_raw=null\` + flag \`reason="blank"\`
    - **線追不清**:線交叉到看不清、線斷掉、起點 / 終點不明、或無法從 desc 比對到唯一 right_options → \`student_raw=null\` + flag \`reason="illegible"\` + detail 寫看不清的原因(例:「左項①的線與左項②的線在中段交叉,無法判斷哪條連到右項 A 哪條連到右項 B」);code 端 grader 會把此 illegible 升級成 matching_line_ambiguous reason
    - **⚠️ 非對稱保守(對齊 §0.3 false positive 防護)**:**絕不從 right_options 隨便挑一個 label 充數**;不確定 → null + illegible,絕不猜;**絕不**靠「另外幾個 left_item 已經連到 A/B/C 所以這個剩 D」的排除法推理(這跟 sorting 同款 false positive 風險)
    - **⏸️ 本期不處理**:學生若以「寫代號」作答(在 left_item 旁寫 A/B/C/D 取代畫線)或「線與代號並存」→ 沿用本條規則只看線;若線不存在 → null + flag blank(對齊 SPEC §0.1 學生作答法暫緩,寫代號路徑 deferred)

──────────────────────────────────────
Phase 3:flag 集合驗證
──────────────────────────────────────

- 每個 \`student_raw=null\` 的 pos **必須**在 \`extraction_notes.flagged_items[]\` 有對應一筆
- flag reason 必在 5 種集合內:\`illegible\` / \`blank\` / \`image_marking_out_of_scope\` / \`unknown_type\` / \`other\`
- flag scope: 通常 \`"pos"\`(若整個 sub_question 都讀不到, 可用 \`"sub_question"\`; 若整張卷都讀不到極端情形可用 \`"structure"\`)

【輸出 JSON Schema (對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md §3.1)】

{
  "schema_version": "sprint-b-v1",
  "ai_pass": "pass_4_grading_transcription",

  "phase_1_alignment": {
    "blueprint_pos_count": <int>,
    "transcribed_pos_count": <int>,
    "self_check_notes": "<string>"
  },

  "transcription": [
    {
      "pos_id": "<string, must match pos_list pos_id>",
      "sub_q_id": "<string>",
      "big_q_id": "<string>",
      "page_number": <int>,
      "student_raw": "<string|null>",
      "transcription_notes": "<string|null, optional>"
    }
    // ... 每個 pos_list pos 1 條
  ],

  "extraction_notes": {
    "summary": "<string, AI 自報整體狀況>",
    "flagged_items": [
      {
        "scope": "pos|sub_question|big_question|structure",
        "pos_id": "<string|null>",
        "sub_q_id": "<string|null>",
        "reason": "illegible|blank|image_marking_out_of_scope|unknown_type|other",
        "detail": "<string>"
      }
    ]
  }
}

【最後檢查】

- 每個 pos_list pos 都要有一筆 transcription 條目(對齊 blueprint_pos_count == transcribed_pos_count)
- pos_id / sub_q_id / big_q_id / page_number 跟 pos_list 完全一致(不可改名 / 不可拼錯)
- 每個 student_raw=null 都有對應的 flag
- 不可額外加 pos_id(對齊 pos_list 是 source of truth)
- 不可寫 expected 欄位(本 pass 不抽 expected)
- 不可寫 verdict / points 欄位(本 pass 不判對錯 — code 端後續做)

【pos_list 資料】

下面是 pos_list(JSON, 從已人工核可的 blueprint Pass 1 抽出, 已剝除 expected):
__POS_LIST_PLACEHOLDER__`;

/**
 * 從 Pass 1 structure 抽出 pos_list(剝除 expected, 防 AI 偏誤)。
 *
 * 對齊 docs/SPRINT_B_B1_GRADE_DRAFT.md §2.2「給 AI:blueprint 結構摘要」+ §0.2 防偏誤。
 *
 * @param {Object} pass1Structure - Pass 1 完整輸出 (含 structure.big_questions[])
 * @returns {{pos_list: Array<Object>}}
 */
export function buildPosListFromPass1(pass1Structure) {
  const posList = [];
  const bigQs = pass1Structure?.structure?.big_questions || [];
  for (const bq of bigQs) {
    for (const sq of (bq.sub_questions || [])) {
      for (const pos of (sq.answer_positions || [])) {
        const entry = {
          pos_id: pos.pos_id,
          sub_q_id: sq.sub_q_id,
          big_q_id: bq.big_q_id,
          page_number: bq.page_number,
          kind: pos.kind || null,
          type: sq.type,           // sub_q 的 type (fill_blank / unknown / matching / ...)
          label: sq.label || null, // sub_q 的 label, 作為位置線索
          notes: pos.notes || null,
        };
        // v0.4 matching pipeline §10 第 5 步:matching pos 才附帶 left_item + right_options
        // (其他 type 不附,維持原 pos_list 精簡;對齊 SPEC §5 (B):AI 需要 label 才能輸出 student_raw)
        if (pos.kind === 'match_from') {
          entry.left_item = pos.left_item || null;
          entry.right_options = sq.right_options || [];
        }
        posList.push(entry);
      }
    }
  }
  return { pos_list: posList };
}

/**
 * 組裝給 Anthropic API 的 messages 陣列(Pass 4 grading transcription)。
 *
 * pos_list 用 JSON.stringify(..., null, 2) 縮排版注入,對齊 Pass 2 慣例。
 * 注入點: prompt 末段 __POS_LIST_PLACEHOLDER__。
 *
 * @param {string} imageBase64 - 學生卷 stitched 兩頁照片 base64
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @param {Object} pass1Structure - Pass 1 完整輸出(用來抽 pos_list)
 * @returns {Array<Object>} Anthropic SDK messages
 */
export function buildPass4Messages(imageBase64, imageMediaType, pass1Structure) {
  const { pos_list } = buildPosListFromPass1(pass1Structure);
  const posListJson = JSON.stringify({ pos_list }, null, 2);
  const finalText = PASS4_PROMPT_TEXT.replace(
    '__POS_LIST_PLACEHOLDER__',
    posListJson
  );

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
          text: finalText,
        },
      ],
    },
  ];
}

/**
 * 完整呼叫 Anthropic API 跑 Pass 4 grading transcription。
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) instance
 * @param {string} imageBase64 - 學生卷 stitched 兩頁照片 base64
 * @param {string} imageMediaType
 * @param {Object} pass1Structure - 已人工核可的 Pass 1 結構(precondition: hasFullC1cEndorsement=true)
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callPass4API(anthropicClient, imageBase64, imageMediaType, pass1Structure) {
  const messages = buildPass4Messages(imageBase64, imageMediaType, pass1Structure);

  const response = await anthropicClient.messages.create({
    ...PASS4_MODEL_CONFIG,
    messages,
  });

  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) {
    throw new Error('Pass 4: Anthropic response has no text block');
  }

  const parsed = parseGradingResponse(textBlock.text);

  return {
    raw: response,
    parsed,
    usage: response.usage,
  };
}
