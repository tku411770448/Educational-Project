-- migration 008: Sprint A 藍圖系統 MVP(2026-05-22)
--
-- 對齊 docs/SPRINT_A_INTERFACE_CONTRACT.md §4。
-- Sprint A 必做任務 A-1 的 schema 落地。
--
-- 設計重點:
-- - 新建 blueprints 表,完全獨立於 production answer_keys(§2.1)
-- - baseline_tests 加 nullable blueprint_id FK + blueprint_snapshot jsonb
-- - 不加 risk_tags 欄位(刻意,理由見 INTERFACE_CONTRACT §6)
-- - 不動既有 baseline_tests 欄位結構(對齊 SPRINT_A_KICKOFF §1.3 禁區)

-- 1. blueprints 主表
CREATE TABLE IF NOT EXISTS blueprints (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blueprint_id    text UNIQUE NOT NULL,        -- 人類友善 ID,e.g. "pivot-02-paper"
  schema_version  text NOT NULL,               -- 'sprint-a-v1';Sprint B 升級時改版
  metadata        jsonb NOT NULL DEFAULT '{}', -- Blueprint.metadata(label / grade / subject / source / image URLs / notes)
  structure       jsonb NOT NULL,              -- Blueprint.structure(big_questions[] + totals)
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blueprints_blueprint_id ON blueprints(blueprint_id);

COMMENT ON TABLE blueprints IS
  'Sprint A 藍圖儲存。結構模板 + 標準答案。獨立於 production answer_keys。詳見 docs/SPRINT_A_INTERFACE_CONTRACT.md';
COMMENT ON COLUMN blueprints.schema_version IS
  'Sprint A: sprint-a-v1。Sprint B 升級時改版,prompt 透過此欄位 dispatch';
COMMENT ON COLUMN blueprints.structure IS
  '三層階層:big_questions[].sub_questions[].answer_positions[]。每個 answer_position 有 pos_id / kind / expected。詳見 INTERFACE_CONTRACT §3.1';

-- 2. baseline_tests 加 nullable FK + snapshot
-- 注意:此 ALTER 是「加新欄位」不是「改既有欄位結構」,不違反 SPRINT_A_KICKOFF §1.3 禁區
ALTER TABLE baseline_tests
  ADD COLUMN IF NOT EXISTS blueprint_id       uuid REFERENCES blueprints(id),
  ADD COLUMN IF NOT EXISTS blueprint_snapshot jsonb;

COMMENT ON COLUMN baseline_tests.blueprint_id IS
  'Sprint A 加入。nullable FK 到 blueprints.id。NOT NULL 時 dispatch 走 prompt v2;NULL 時 dispatch 走 prompt v1。詳見 INTERFACE_CONTRACT §5.3';
COMMENT ON COLUMN baseline_tests.blueprint_snapshot IS
  'Sprint A 加入。run 時凍結 blueprint 完整內容,類比既有 answer_key_snapshot 機制,確保 rerun 比對公平';

-- 3. updated_at trigger(沿用既有 update_updated_at_column 函數,跟其他表一致)
CREATE TRIGGER trg_blueprints_updated_at
  BEFORE UPDATE ON blueprints
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 4. RLS(開發階段全開,跟其他表一致)
ALTER TABLE blueprints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all_blueprints" ON blueprints
  FOR ALL USING (true) WITH CHECK (true);

-- 5. Realtime(跟其他表一致)
ALTER TABLE blueprints REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'blueprints'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE blueprints;
  END IF;
END $$;
