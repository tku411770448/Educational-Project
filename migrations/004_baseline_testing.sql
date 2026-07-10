-- Sprint 0: Baseline 準確度測試專用 schema
-- 完全獨立於正式系統 (homework_status / answer_keys / students)
-- 對應藍圖 SPRINT_0_BLUEPRINT.md §1.1

-- A) baseline_tests 表(測試樣本主表)
CREATE TABLE IF NOT EXISTS baseline_tests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 樣本本身
  sample_label          text,                    -- 你給的編號或備註(例:"三年級數學-餘數題-A")
  grade                 int4,                    -- 年級 1-6
  subject               text NOT NULL,           -- 國文/數學/英文/自然/社會
  failure_mode_tags     text[] DEFAULT '{}',     -- 陣列:['remainder', 'unit', 'parenthesis', 'example', 'unit_in_answer', 'normal']

  -- 兩張照片
  raw_image_url         text NOT NULL,           -- 原版作業照片(給 AI 批的)
  marked_image_url      text NOT NULL,           -- 紅筆改過照片(ground truth 來源)

  -- 標準答案(可選,如果你有的話可以順便丟一份進來測)
  answer_key_image_url  text,
  grading_mode          text NOT NULL,           -- 'with_questions' / 'answers_only' / 'no_answer_key'

  -- AI 批改結果(走現有 prompt 跑出來的)
  ai_score              int4,
  ai_result             jsonb,                   -- 完整 mode/questions/summary 結構
  ai_run_at             timestamptz,
  ai_prompt_version     text DEFAULT 'v1',       -- 跑這次用的 prompt 版本標籤(以後 v2/v3 可以並存)

  -- Ground truth (從紅筆照片解析出來)
  truth_score           int4,
  truth_questions       jsonb,                   -- [{question_index, correct: true/false, note}]
  truth_run_at          timestamptz,

  -- 比對結果
  diff_summary          jsonb,                   -- {total_questions, ai_correct_count, mismatches:[{q_idx, ai_judgment, truth_judgment}]}
  is_perfect_match      boolean,                 -- AI 結果完全等於 truth

  -- 系統欄位
  status                text DEFAULT 'uploaded', -- uploaded / ai_done / truth_done / completed / failed
  notes                 text,                    -- 你留的備註
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now()
);

COMMENT ON TABLE baseline_tests IS 'Sprint 0 baseline 準確度測試專用表,完全獨立於正式系統';

-- B) baseline_test_runs 表(同一份樣本可以跑多次不同 prompt 版本)
CREATE TABLE IF NOT EXISTS baseline_test_runs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id             uuid NOT NULL REFERENCES baseline_tests(id) ON DELETE CASCADE,
  prompt_version      text NOT NULL,            -- 'v1' / 'v2' / 'v3' / 'haiku-v1' 等
  model_name          text NOT NULL,            -- 'claude-sonnet-4.6' / 'claude-haiku-4.5'
  ai_score            int4,
  ai_result           jsonb,
  diff_summary        jsonb,
  is_perfect_match    boolean,
  token_input         int4,                     -- 用了多少 token,用來算成本
  token_output        int4,
  cost_usd            numeric(10,6),            -- 這次跑了多少錢(算出來方便評估換 Haiku)
  run_at              timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_baseline_runs_version ON baseline_test_runs(prompt_version);
CREATE INDEX IF NOT EXISTS idx_baseline_runs_test ON baseline_test_runs(test_id);

-- C) Supabase Storage bucket(這個要在 Supabase UI 手動建)
-- bucket name: baseline-photos
-- public: false(只有後端能讀)
