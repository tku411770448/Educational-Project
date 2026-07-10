-- Sprint 1: 在既有 students 表上加老師子系統需要的欄位
-- 安全：只 ADD COLUMN，不改既有欄位、不破壞遊戲系統

-- 1. students 加 class_name + is_active
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS class_name text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_students_active
  ON students(is_active) WHERE is_active = true;

-- 2. 新增 answer_keys 表（給 Sprint 2 用，先建好）
CREATE TABLE IF NOT EXISTS answer_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  subject text NOT NULL,
  source text NOT NULL DEFAULT '學校',
  photo_url text NOT NULL,
  status text NOT NULL DEFAULT 'parsing',
  parsed_data jsonb,
  teacher_edited_data jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_answer_keys_active_unique
  ON answer_keys(date, subject, source) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_answer_keys_lookup
  ON answer_keys(date, subject, source, is_active);

-- 3. homework_status 加 source + answer_key_id + is_uncalibrated
ALTER TABLE homework_status
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS answer_key_id uuid REFERENCES answer_keys(id),
  ADD COLUMN IF NOT EXISTS is_uncalibrated boolean NOT NULL DEFAULT false;

-- 4. answer_keys 啟用 Realtime
ALTER TABLE answer_keys REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'answer_keys'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE answer_keys;
  END IF;
END $$;

-- 5. answer_keys RLS（開發階段全開，跟其他表一致）
ALTER TABLE answer_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all_answer_keys" ON answer_keys
  FOR ALL USING (true) WITH CHECK (true);

-- 6. answer_keys updated_at trigger（重用既有的 update_updated_at_column 函數）
CREATE OR REPLACE TRIGGER trg_answer_keys_updated_at
  BEFORE UPDATE ON answer_keys
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
