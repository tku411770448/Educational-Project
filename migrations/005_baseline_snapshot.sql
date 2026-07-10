-- Sprint 0 補強: baseline_tests 加 linked_answer_key 軟連結 + snapshot
-- 對應對話決策(2026-05-17):選方案 (3) linked answer_key + snapshot 凍結機制
--
-- 為何要 snapshot:
--   linked_answer_key_id 是軟連結(指向正式表 answer_keys.id)。
--   若 rerun 時 answer_keys.parsed_json 被改了,baseline 第 1 次 run 跟第 2 次 run
--   會基於不同 ground truth 比對,結果不可比。
--   answer_key_snapshot 在「第一次 run」時抓取 parsed_json 並凍結,
--   之後所有 rerun 都用同一份 snapshot 餵給 grading prompt。
--
-- 注意:此 migration 假設 migrations/004_baseline_testing.sql 已跑過。

ALTER TABLE baseline_tests
  ADD COLUMN IF NOT EXISTS linked_answer_key_id uuid REFERENCES answer_keys(id),
  ADD COLUMN IF NOT EXISTS answer_key_snapshot  jsonb;

COMMENT ON COLUMN baseline_tests.linked_answer_key_id IS
  '軟連結到 answer_keys.id;grading_mode=no_answer_key 時可空,其餘必填。讀取 only。';

COMMENT ON COLUMN baseline_tests.answer_key_snapshot IS
  '首次 run 時複製 answer_keys.parsed_json(優先 teacher_edited_data)的快照,凍結確保 rerun 公平。';
