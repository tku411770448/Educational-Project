-- migration 007: human review (Sprint 0 path C, 2026-05-20)
--
-- 路線 C 策略轉向:廢止紅筆解析(baseline-ground-truth-prompt.js),改用人類逐題複核(方案 B)。
-- 詳見 docs/PROJECT_HISTORY.md §7.3、§8 第 11/12 條。

-- 1. marked_image_url 改為 nullable(新樣本不再需要紅筆照片)
ALTER TABLE baseline_tests ALTER COLUMN marked_image_url DROP NOT NULL;

-- 2. 新增人類複核相關欄位
ALTER TABLE baseline_tests
  ADD COLUMN truth_source            text DEFAULT 'redpen',
  ADD COLUMN human_reviewed_at       timestamptz,
  ADD COLUMN human_review_questions  jsonb,
  ADD COLUMN missed_question_count   int4 DEFAULT 0,
  ADD COLUMN human_truth_score       int4;

-- 3. 註解
COMMENT ON COLUMN baseline_tests.truth_source IS
  'redpen (legacy, 紅筆解析,已 deprecated) / human_review (方案 B,人類逐題勾選)';
COMMENT ON COLUMN baseline_tests.human_review_questions IS
  'Array of {q_no, ai_judgment, human_verdict, note}. human_verdict: ai_correct / ai_wrong / uncertain';
COMMENT ON COLUMN baseline_tests.missed_question_count IS
  'Number of questions AI missed entirely (not in ai_result). These count as wrong but tracked separately.';
COMMENT ON COLUMN baseline_tests.human_truth_score IS
  'True score derived from human review. Replaces truth_score when truth_source=human_review.';
