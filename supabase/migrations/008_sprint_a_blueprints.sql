-- supabase/migrations/008_sprint_a_blueprints.sql
--
-- Sprint A — 藍圖系統落地(對齊 SPRINT_A_INTERFACE_CONTRACT.md §4.1 + §4.2)
--
-- 前置:D3.5 sanity check(scripts/diagnostics/check_blueprint_dispatch.mjs)確認
--   - blueprints 表不存在
--   - baseline_tests 內 blueprint_id / blueprint_snapshot 欄位都不存在
-- 本 migration 補齊兩者。
--
-- ⚠ 歷史 migration(002_answer_keys_rebuild / 004_baseline_testing / 007_human_review)
--   文件提到但實際不在 repo 內(.gitignore 沒 ignore 它們,代表從未進版控,
--   可能在 Supabase Studio 手動跑)。
--   008 是 Sprint A 階段第一支進版控的 migration。
--
-- ⚠ IF NOT EXISTS 加在 CREATE INDEX / ADD COLUMN(spec 未明寫,純防呆讓
--   migration 可重跑、不破壞既有狀態)。
--
-- 禁區提醒(對齊 SPRINT_A_KICKOFF.md §1.3):
--   不動 server/lib/grading-prompt.js v1 / /api/upload / homework_status /
--   BaselineUploadPage UI / /api/baseline/upload。

-- ─── 1. blueprints 表(對齊 §4.1 verbatim) ───
CREATE TABLE IF NOT EXISTS blueprints (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id    text UNIQUE NOT NULL,         -- 人類友善 ID,e.g. "pivot-23-paper"
  schema_version  text NOT NULL,                -- 'sprint-a-v1'
  metadata        jsonb NOT NULL DEFAULT '{}',  -- Blueprint.metadata
  structure       jsonb NOT NULL,               -- Blueprint.structure(big_questions + totals)
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blueprints_blueprint_id ON blueprints(blueprint_id);

COMMENT ON TABLE blueprints IS
  'Sprint A 藍圖儲存。結構模板 + 標準答案。獨立於 production answer_keys。';
COMMENT ON COLUMN blueprints.schema_version IS
  'Sprint A: sprint-a-v1。Sprint B 升級時改版,prompt 版本透過此欄位 dispatch';

-- ─── 2. baseline_tests ALTER(對齊 §4.2 verbatim) ───
ALTER TABLE baseline_tests
  ADD COLUMN IF NOT EXISTS blueprint_id       uuid REFERENCES blueprints(id),
  ADD COLUMN IF NOT EXISTS blueprint_snapshot jsonb;
