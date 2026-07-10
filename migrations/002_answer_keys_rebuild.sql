-- Sprint 2: 重建 answer_keys 表（選項 A - 乾淨重建，假設表內無資料）
-- 舊表欄位命名跟目標 schema 不符（photo_url→raw_image_url, status→parse_status, 多餘欄位）

-- 1. 先移除 homework_status 對 answer_keys 的 FK constraint（DROP CASCADE 會移除，但明確做更安全）
ALTER TABLE homework_status
  DROP CONSTRAINT IF EXISTS homework_status_answer_key_id_fkey;

-- 2. 刪除舊表（及所有依賴的 index / trigger / policy）
DROP TABLE IF EXISTS answer_keys;

-- 3. 重建新表
CREATE TABLE answer_keys (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  date          date        NOT NULL,
  subject       text        NOT NULL,
  source        text        NOT NULL,
  format        text,
  is_active     boolean     NOT NULL DEFAULT true,
  parsed_json   jsonb,
  raw_image_url text        NOT NULL,
  parse_status  text        NOT NULL DEFAULT 'pending',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 4. Indexes
CREATE UNIQUE INDEX idx_answer_keys_active_unique
  ON answer_keys(date, subject, source) WHERE is_active = true;

CREATE INDEX idx_answer_keys_lookup
  ON answer_keys(date, subject, source, is_active);

-- 5. 補回 homework_status FK
ALTER TABLE homework_status
  ADD CONSTRAINT homework_status_answer_key_id_fkey
  FOREIGN KEY (answer_key_id) REFERENCES answer_keys(id);

-- 6. Realtime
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

-- 7. RLS（開發階段全開，跟其他表一致）
ALTER TABLE answer_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all_answer_keys" ON answer_keys
  FOR ALL USING (true) WITH CHECK (true);

-- 8. updated_at trigger（重用既有函數）
CREATE OR REPLACE TRIGGER trg_answer_keys_updated_at
  BEFORE UPDATE ON answer_keys
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
