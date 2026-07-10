-- =====================================================
-- 學生作業批改系統 - Supabase 完整建表 SQL
-- 請在 Supabase SQL Editor 中執行此檔案
-- =====================================================

-- 啟用 UUID 擴充
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================
-- 1. students 表
-- =====================================================
CREATE TABLE IF NOT EXISTS students (
  id                  text          PRIMARY KEY,
  current_game        text          NOT NULL DEFAULT 'pet',
  current_character   text          NOT NULL DEFAULT 'cat',
  current_gender      text          NOT NULL DEFAULT 'male',
  game_points         int4          NOT NULL DEFAULT 0,
  total_rebirth_count int4          NOT NULL DEFAULT 0,
  early_rebirth_count int4          NOT NULL DEFAULT 0,
  rebirth_pending     bool          NOT NULL DEFAULT false,
  rebirth_approved    bool          NOT NULL DEFAULT false,
  rebirth_type        text,
  hero_roster         jsonb         NOT NULL DEFAULT '[]',
  inventory           jsonb         NOT NULL DEFAULT '{}',
  unlocked_myth       jsonb         NOT NULL DEFAULT '{}',
  titles              jsonb         NOT NULL DEFAULT '[]',
  gacha_count_today   int4          NOT NULL DEFAULT 0,
  gacha_premium_today int4          NOT NULL DEFAULT 0,
  double_points_next  bool          NOT NULL DEFAULT false,
  last_gacha_reset    date,
  created_at          timestamptz   NOT NULL DEFAULT now()
);

-- =====================================================
-- 2. homework_status 表
-- =====================================================
CREATE TABLE IF NOT EXISTS homework_status (
  id            uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    text          NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status        text          NOT NULL DEFAULT 'WAITING',
  result        text,
  score         int4          NOT NULL DEFAULT 0,
  points_earned int4          NOT NULL DEFAULT 0,
  created_at    timestamptz   NOT NULL DEFAULT now(),
  updated_at    timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_homework_status_student_id ON homework_status(student_id);
CREATE INDEX IF NOT EXISTS idx_homework_status_updated_at ON homework_status(updated_at DESC);

-- =====================================================
-- 3. gacha_log 表
-- =====================================================
CREATE TABLE IF NOT EXISTS gacha_log (
  id            uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    text          NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  gacha_type    text          NOT NULL,
  result_rarity text          NOT NULL,
  result_item   text          NOT NULL,
  points_spent  int4          NOT NULL DEFAULT 0,
  created_at    timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gacha_log_student_id ON gacha_log(student_id);

-- =====================================================
-- 4. weekly_event 表
-- =====================================================
CREATE TABLE IF NOT EXISTS weekly_event (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  week_date      date          NOT NULL,
  enemy_type     text          NOT NULL DEFAULT 'imp',
  questions      jsonb         NOT NULL DEFAULT '[]',
  is_active      bool          NOT NULL DEFAULT false,
  current_hp     int4          NOT NULL DEFAULT 100,
  max_hp         int4          NOT NULL DEFAULT 100,
  correct_count  int4          NOT NULL DEFAULT 0,
  reward_points  int4          NOT NULL DEFAULT 0,
  event_result   text,
  created_at     timestamptz   NOT NULL DEFAULT now(),
  updated_at     timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_weekly_event_week_date ON weekly_event(week_date DESC);

-- =====================================================
-- 5. Realtime：啟用所有表的即時訂閱
-- =====================================================
ALTER TABLE students        REPLICA IDENTITY FULL;
ALTER TABLE homework_status REPLICA IDENTITY FULL;
ALTER TABLE weekly_event    REPLICA IDENTITY FULL;

-- 將表加入 realtime publication（若尚未加入）
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'students'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE students;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'homework_status'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE homework_status;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'weekly_event'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE weekly_event;
  END IF;
END $$;

-- =====================================================
-- 6. 插入初始學生資料
-- =====================================================
INSERT INTO students (id, current_game, current_character, current_gender)
VALUES
  ('小明', 'pet',    'cat',     'male'),
  ('小華', 'pet',    'dog',     'male'),
  ('小美', 'pet',    'sheep',   'female'),
  ('小強', 'battle', 'warrior', 'male'),
  ('小玲', 'pet',    'mage',    'female')
ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- 7. 自動更新 updated_at 的 Trigger 函數
-- =====================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_homework_status_updated_at
  BEFORE UPDATE ON homework_status
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_weekly_event_updated_at
  BEFORE UPDATE ON weekly_event
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 8. Row Level Security（RLS）
--    開發階段先全開，上線前再收緊
-- =====================================================
ALTER TABLE students        ENABLE ROW LEVEL SECURITY;
ALTER TABLE homework_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE gacha_log       ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_event    ENABLE ROW LEVEL SECURITY;

-- 開發用全開 policy（允許 anon 讀寫）
CREATE POLICY "allow_all_students"        ON students        FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_homework_status" ON homework_status FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_gacha_log"       ON gacha_log       FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_weekly_event"    ON weekly_event    FOR ALL USING (true) WITH CHECK (true);
