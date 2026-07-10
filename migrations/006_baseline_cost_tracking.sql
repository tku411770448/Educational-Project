-- Sprint 0 補強: baseline_tests 加成本/錯誤追蹤欄位 + 修正 005 的 comment 誤述
-- 對應對話決策(2026-05-17):進入階段 2b,POST /api/baseline/:id/run 會寫這幾欄

ALTER TABLE baseline_tests
  ADD COLUMN IF NOT EXISTS total_cost_usd      numeric(10,6),
  ADD COLUMN IF NOT EXISTS total_input_tokens  int4,
  ADD COLUMN IF NOT EXISTS total_output_tokens int4,
  ADD COLUMN IF NOT EXISTS error_message       text;

COMMENT ON COLUMN baseline_tests.total_cost_usd IS
  '單次 run 的 AI 成本(USD)= (input_tokens * 3 + output_tokens * 15) / 1e6,Sonnet 4.6 定價;rerun 會覆寫。';
COMMENT ON COLUMN baseline_tests.total_input_tokens IS
  'grading + ground-truth 兩次呼叫的 input token 加總';
COMMENT ON COLUMN baseline_tests.total_output_tokens IS
  'grading + ground-truth 兩次呼叫的 output token 加總';
COMMENT ON COLUMN baseline_tests.error_message IS
  'status=failed 時記錄錯誤訊息,成功時為 null;run 重跑時會清空。';

-- 修正 005 的 comment 誤述:answer_keys 表在 002 重建時已移除 teacher_edited_data 欄位,
-- 複核版本是直接寫回 parsed_json + parse_status='reviewed'。
-- 另外 snapshot 實際存的是完整 candidate 物件(供 grading prompt 直接消費),非單一 parsed_json。
COMMENT ON COLUMN baseline_tests.answer_key_snapshot IS
  '首次 run 時凍結的 candidate 物件 {id, subject, format, parsed_json},確保 rerun 公平比對。';
