// server/lib/pass2-prompt.js
//
// Sprint B Day 2 — B1 Pass 2: 從單頁標準答案卷抽 expected,填回 Pass 1 structure
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md §2.3 + §2.4(validation 在 pass2-validate.js)
//
// 設計鎖點(對齊 v0.5 拍板):
// - schema_version: "sprint-b-v1"(§5.1 Q6)
// - prompt_version: "pass2-v0.6"(v0.6 加 matching mode)
// - 模型: claude-sonnet-4-6 / max_tokens 8192 / temperature 0
// - 嚴禁幻覺(§2.3 + v0.2 拍板 ii):答案卷漏的 pos 一律 expected=null + flag,不可從印刷字 / 相似題型 / 常識推測
// - acceptable mode 預設不啟用(v0.4 §5 Q4 拍板):預設用 exact,acceptable 留人工複核逐格開
// - extraction_notes.flagged_positions 結構化(§2.2 + §4.5)
//
// Input 不對稱(§2.1):空白卷 2 頁,答案卷單頁 → 答案卷可能漏 Pass 1 後段 pos
// → 用題號 (big_q_id, sub_q_id) 回填,不靠頁面位置(§2.3 Phase 1-2)
//
// v0.6 新增(2026-06-27 matching 題型管線 §10 第 4 步;對齊 docs/SPEC_matching_pipeline.md §3):
// - Phase 2 (c) 加 kind="match_from" 分支:
//   * 一對一(預設): expected = { "mode": "matching", "target": "<右欄 label>" }
//   * 多對 edge case: expected = { "mode": "matching", "targets": [...] } + flag(本期只 flag 不保證準)
//   * 無法確定 → expected=null + reason="matching_ambiguous"
// - 嚴禁幻覺新增 reason 5: matching_ambiguous(標準配對無法判定)
// - 嚴格規則 mode 集合擴 4 種(exact/acceptable/checkbox/matching)+ matching payload 規則
// - 輸出 schema 範本加 matching mode 例
// - **對齊 §0.1 作答法暫緩**: 學生作答法不影響 Pass 2 — Pass 2 只抽「標準答案配對」,
//   學生怎麼答(畫線 / 寫代號)是 Pass 4 的事;Pass 4 主路徑回到「讀線」(§5 (B))
// - validator(pass2-validate.js) 同 commit extend PASS2_EXPECTED_MODE_SET + PASS2_FLAG_REASON_SET
// - 不重跑(留 §10 第 7 步 dry-run);不動 Pass 1/3/4 prompt
//
// PROMPT_TEXT 是 spec §2.3 ```text 區塊「原樣複製」,**不要在這裡改 prompt 措辭**;
// 任何修改必須先過 web Claude review + 使用者拍板 + 在 v0.X spec 同步更新,再回搬到此檔。
//
// 沿用 grading-prompt-v2.js 的 __PLACEHOLDER__ replace pattern 注入 Pass 1 structure。

import { parseGradingResponse } from './grading-prompt.js';

export const PASS2_PROMPT_VERSION = 'pass2-v0.6';

export const PASS2_MODEL_CONFIG = {
  model: 'claude-sonnet-4-6',
  max_tokens: 16384,
  temperature: 0,
};

// ---------- v0.5 §2.3 Prompt Text(verbatim,不可在此改措辭)----------
// __PASS1_STRUCTURE_PLACEHOLDER__ 在 buildPass2Messages() 內被替換為
// JSON.stringify(pass1Structure, null, 2)(縮排版,對齊 v2 慣例)
export const PASS2_PROMPT_TEXT = `【絕對不可違反的輸出規則】

你的回應必須直接以 { 字元開頭,以 } 字元結尾。
完全禁止 JSON 前後任何文字 / markdown wrapper。

---

你是一個專業的標準答案抽取助手。你的任務是看一張「**單頁**標準答案卷」的圖片,依照給定的 Pass 1 structure(pos_id 清單已釘死,含空白卷 Page 1 + Page 2 所有 pos),為每個 pos 抽出對應的 expected,輸出補完的 structure。

⚠️ **重要不對稱**:空白卷是 2 頁拼接(Pass 1 抽出的),答案卷是**單頁**,**單頁答案卷可能只涵蓋部分題目**(例:只列 Page 1 範圍的題,Page 2 的大題在答案卷上完全沒出現)。漏的 pos 必須誠實標 \`expected=null + flag\`,**絕對禁止從題目印刷字 / 相似題型 / 自己的常識推測**(對齊 failure mode #26 防範)。

【輸入資料】

1. 1 張**單頁**標準答案卷圖片
2. Pass 1 structure(在訊息後面的文字裡),含每個 pos_id + kind + notes + page_number,但 expected 欄位為空

【任務:三個 Phase 必須依序執行,任一 Phase 失敗都要繼續輸出】

──────────────────────────────────────
Phase 1:對齊 Pass 1 結構(structure_alignment by 題號,**不數總數**)
──────────────────────────────────────

- **不要從答案卷圖片重新數 big_questions / sub_questions / answer_positions 總數**(答案卷單頁可能不完整,數出來的數字無意義)
- 改成:在答案卷圖片上逐題號(例如 1-(1)、2-(3)、3-(2))找出現的題號,跟 Pass 1 structure 的 (big_q_id, sub_q_id) 配對
- 統計 \`covered_pos_count\` = 答案卷上看到題號的 pos 數
- 統計 \`missing_pos_count\` = Pass 1 列了但答案卷沒涵蓋的 pos 數
- \`matches_pass1_set\` = (covered + missing == pass1_totals.answer_positions)?
- 在 \`alignment_explanation\` 簡述覆蓋情況(例:「答案卷單頁覆蓋 Qa-Qb 共 N 個 pos,Page 2 的 Qc 整大題未涵蓋,M 個 pos 全標 null」)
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
    - **acceptable mode 預設不啟用(v0.4 §5 Q4 拍板)**:即使你看到答案卷上有兩種寫法,**先以你判斷最像標準答案的那個為 exact**;\`acceptable\` 欄位保留在 schema 但 Pass 2 預設不主動填,留人工複核 UI 端逐格決定是否開啟
    - **例外**:**只有**當答案卷上「明確同時列出兩種同等合法的標準答案」(例:旁邊老師寫了「或 cm」+ 框圈兩個)才用 \`acceptable\`;有疑慮一律用 \`exact\`
  - kind="checkbox" → 看該位置該圈 / 該打勾,放進 expected:
    - 該圈:expected = { "mode": "checkbox", "expected": "checked" }
    - 不該圈:expected = { "mode": "checkbox", "expected": "unchecked" }
  - kind="match_from" (v0.6 新增,連連看左欄項目;**僅當 sub_q.type="matching" 時 Pass 1 才會出現此 kind**) → 抽該左欄項目應該連到右欄哪個 label:
    - **資料來源**:Pass 1 structure 已給你 \`sub_q.right_options: [{label, desc}, ...]\` 和 \`pos.left_item\`(左欄項目簡描);你需要從標準答案卷讀出「左欄項目 X 配對到右欄項目 Y」(可能是答案卷畫了連線,也可能是答案卷在左項旁標了 label / 編號),然後 **target 必須用 Pass 1 right_options 的 label**(不是 desc、不是你自己重新編號)
    - **一對一(預設)**:expected = { "mode": "matching", "target": "A" }(target 是 right_options.label 之一)
    - **多對 edge case**(極少見,左欄項目連到多個右欄項目):expected = { "mode": "matching", "targets": ["A", "C"] } + 同步在 \`extraction_notes.flagged_positions[]\` 加一筆 \`reason="other"\`,detail 寫明「matching 多對 edge case」;**本期只 flag,不保證準確**
    - **比對 desc 找 label**:若答案卷以圖形 / 文字呈現右欄項目(沒寫 label),用 Pass 1 \`right_options[].desc\` 找最匹配的那個項目的 label;**desc 模糊或多個候選 → 走無法判定(下一條)**
    - **無法判定**:答案卷沒涵蓋這題、左項旁未連線 / 未標 label、配對線交叉到看不清、或匹配到 desc 不明確 → expected=null + \`extraction_notes.flagged_positions[]\` reason=\`"matching_ambiguous"\`(下方嚴禁幻覺第 5 條)

辨識規則:
- 標準答案卷上的答案可能用紅筆 / 藍筆 / 黑筆寫,要區分「印刷字」(題目本身)與「答案筆跡」
- 印刷字不抽(那是題目)
- 答案筆跡才抽

【嚴禁幻覺(對齊 failure mode #26 + 使用者 2026-06-01 拍板第 ii 條)】

下列情況一律 \`expected=null\` + 在 \`extraction_notes.flagged_positions\` 加一筆結構化紀錄:

1. **答案卷上完全沒看到該題號**(常見於單頁答案卷漏 Page 2 題目)→ \`reason="missing_from_answer_key"\`
2. **題號有出現但對應位置空白**(老師沒填)→ \`reason="blank"\`
3. **字跡模糊無法辨識** → \`reason="illegible"\`
4. **看到多個候選無法判定** → \`reason="ambiguous"\`
5. **matching 標準配對無法判定**(v0.6 新增,僅 kind="match_from" 適用)→ \`reason="matching_ambiguous"\`(用於連連看:答案卷未涵蓋該題、配對線交叉看不清、左項旁未連線 / 未標 label、或 desc 比對有多個候選)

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
- 找不到的 pos 用 expected=null + 在 \`extraction_notes.flagged_positions\` 加結構化紀錄,**不省略**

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

【Pass 1 structure 資料】

下面是 Pass 1 structure(JSON,已經人工複核過的 v1),expected 欄位為空;請對齊填 expected:
__PASS1_STRUCTURE_PLACEHOLDER__`;

/**
 * 組裝給 Anthropic API 的 messages 陣列(Pass 2)
 *
 * pass1Structure 用 JSON.stringify(..., null, 2) 縮排版注入,可讀性對 AI
 * 理解結構有幫助(對齊 v2 buildGradingMessagesV2 慣例)。
 *
 * 注入點:prompt 末段 __PASS1_STRUCTURE_PLACEHOLDER__,被 replace 為完整 JSON。
 *
 * @param {string} imageBase64 - 單頁標準答案卷照片 base64(不含 data:image/... prefix)
 * @param {string} imageMediaType - 'image/jpeg' / 'image/png'
 * @param {Object} pass1Structure - Pass 1 完整輸出(含 schema_version / ai_pass / phase_1_structure / structure / extraction_notes)
 *                                  expected 欄位應為空(尚未填)
 * @returns {Array<Object>} Anthropic SDK messages
 */
export function buildPass2Messages(imageBase64, imageMediaType, pass1Structure) {
  const pass1Json = JSON.stringify(pass1Structure, null, 2);
  const finalText = PASS2_PROMPT_TEXT.replace(
    '__PASS1_STRUCTURE_PLACEHOLDER__',
    pass1Json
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
 * 完整呼叫 Anthropic API 跑 Pass 2。
 * Day 3 真跑才呼叫;Day 2 階段只有 smoke test 餵假輸出。
 *
 * @param {Object} anthropicClient - new Anthropic({apiKey: ...}) instance
 * @param {string} imageBase64
 * @param {string} imageMediaType
 * @param {Object} pass1Structure
 * @returns {Promise<{raw: Object, parsed: Object, usage: Object}>}
 */
export async function callPass2API(anthropicClient, imageBase64, imageMediaType, pass1Structure) {
  const messages = buildPass2Messages(imageBase64, imageMediaType, pass1Structure);

  const response = await anthropicClient.messages.create({
    ...PASS2_MODEL_CONFIG,
    messages,
  });

  const textBlock = response.content.find((c) => c.type === 'text');
  if (!textBlock) {
    throw new Error('Pass 2: Anthropic response has no text block');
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
