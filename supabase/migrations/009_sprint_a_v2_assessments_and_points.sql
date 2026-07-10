-- ============================================================================
-- 009_sprint_a_v2_assessments_and_points.sql
-- ============================================================================
-- Sprint A Day 4 W2: Schema bump 到 sprint-a-v2
-- 對齊文件: docs/SPRINT_A_INTERFACE_CONTRACT.md §10
--           docs/BLUEPRINT_POINTS_AND_ROUND_DESIGN.md
-- 建立日期: 2026-05-27
-- 前置 migration: 008_sprint_a_blueprints.sql (Day 1 commit 0246104 落地)
--
-- 本 migration 引入的核心概念:
--   1. assessments 表 = 評量回合 (round),學生交一份作業的最小單位
--   2. blueprints 加 assessment_id + page_number,代表「該回合的第 N 頁」
--   3. blueprints 加 derived_page_points,該頁所有 pos.points 的加總 (衍生量)
--   4. structure jsonb 內加 publisher_points / points / points_source (Pass 3 後處理填)
--
-- 鎖定決策對齊:
--   - 鎖定 #3「總分 100,最後一題吃餘數」→ assessments.publisher_total = 100,
--     fallback 公式在 server 端跑 (而非 prompt 內)
--   - 鎖定 #4「老師可手動調配分」→ points_source = "manual_override" 來源
--   - 鎖定 #16「點數公式對題數/總題數×base_points」→ 不受影響 (本 migration 修批改分數,
--     不修 game_points)
--   - 鎖定 #17「v1 prompt 不上 production」→ 不動 server/lib/grading-prompt.js (v1)
--
-- 不在本 migration 範圍內:
--   - prompt v2 改造 (Day 5 W5)
--   - 跑回 pivot-23-paper Pass 3 (Day 4 W4)
--   - UNIQUE (assessment_id, page_number) 約束 (Day 5 backfill 完才補)
--
-- 向後相容:
--   - 既有 pivot-23-paper (sprint-a-v1) 紀錄不破壞
--   - 三個新欄位都 nullable,v1 紀錄為 NULL 合法
--   - sprint-a-v1 / sprint-a-v2 Sprint A 內共存
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. 新增 assessments 表 (評量回合)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS assessments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id     text UNIQUE NOT NULL,         -- 人類友善 ID,e.g. "round-pivot-23"
  schema_version    text NOT NULL,                -- 'sprint-a-v2'
  publisher_total   int4 NOT NULL DEFAULT 100,    -- 鎖定 #3「總分 100」
  expected_pages    int4 NOT NULL,                -- 預期幾頁 (2 / 1 / 3-4)
  metadata          jsonb NOT NULL DEFAULT '{}'::jsonb,
                                                  -- 出版社、年級、單元、回數等
  validation_status text NOT NULL DEFAULT 'pending',
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- validation_status 合法值 check (對齊 INTERFACE_CONTRACT §10.4 表)
ALTER TABLE assessments
  ADD CONSTRAINT chk_assessments_validation_status
  CHECK (validation_status IN (
    'pending',
    'incomplete',
    'page_1_missing',
    'page_2_missing',
    'page_3_missing',
    'page_4_missing',
    'valid',
    'invalid_sum',
    'manual_override'
  ));

-- expected_pages 必為正整數 (合理上限 4,Sprint A 不擴)
ALTER TABLE assessments
  ADD CONSTRAINT chk_assessments_expected_pages_range
  CHECK (expected_pages >= 1 AND expected_pages <= 4);

-- publisher_total 鎖定為 100 (對齊鎖定 #3)
ALTER TABLE assessments
  ADD CONSTRAINT chk_assessments_publisher_total
  CHECK (publisher_total = 100);

CREATE INDEX IF NOT EXISTS idx_assessments_assessment_id
  ON assessments(assessment_id);
CREATE INDEX IF NOT EXISTS idx_assessments_validation_status
  ON assessments(validation_status);

COMMENT ON TABLE assessments IS
  '評量回合 (round) = 學生交一份作業的最小單位。一個 assessment 含 N 個 blueprints (pages)。鎖定 #3「總分 100」存在這層。Sprint A Day 4 引入。';

COMMENT ON COLUMN assessments.assessment_id IS
  '人類友善 ID,例 "round-pivot-23"。Sprint B 規模化時可改為 publisher+grade+unit 組成的規約。';

COMMENT ON COLUMN assessments.publisher_total IS
  '鎖定 #3「總分 100」。所有 pages 的 pos.points 加總應 === 此值。';

COMMENT ON COLUMN assessments.expected_pages IS
  '一份回合預期幾頁 (整數 1-4)。所有 page_number 應佔滿 [1..expected_pages]。';

COMMENT ON COLUMN assessments.validation_status IS
  'pending: 剛建/等 pages 進來
   incomplete: 部分 pages 進來
   page_X_missing: 明確指出哪頁缺 (e.g. pivot-23-paper Page 2 沒空白卷)
   valid: 全頁入庫且 sum(pos.points)===publisher_total
   invalid_sum: 全頁入庫但加總錯,擋下 production 使用
   manual_override: 老師手動調過 (對齊鎖定 #4)';


-- ----------------------------------------------------------------------------
-- 2. ALTER blueprints 表加三個新欄位
-- ----------------------------------------------------------------------------

ALTER TABLE blueprints
  ADD COLUMN IF NOT EXISTS assessment_id       text REFERENCES assessments(assessment_id),
  ADD COLUMN IF NOT EXISTS page_number         int4,
  ADD COLUMN IF NOT EXISTS derived_page_points int4;

-- page_number 必為正整數 (若不為 NULL)
ALTER TABLE blueprints
  ADD CONSTRAINT chk_blueprints_page_number_range
  CHECK (page_number IS NULL OR (page_number >= 1 AND page_number <= 4));

-- derived_page_points 必為非負 (若不為 NULL)
ALTER TABLE blueprints
  ADD CONSTRAINT chk_blueprints_derived_page_points_non_negative
  CHECK (derived_page_points IS NULL OR derived_page_points >= 0);

CREATE INDEX IF NOT EXISTS idx_blueprints_assessment_id
  ON blueprints(assessment_id);

COMMENT ON COLUMN blueprints.assessment_id IS
  '指向所屬的 assessment (round)。sprint-a-v1 紀錄為 NULL (向後相容);sprint-a-v2 必填。';

COMMENT ON COLUMN blueprints.page_number IS
  '本 blueprint 是該 round 的第幾頁 (1..assessment.expected_pages)。sprint-a-v1 紀錄為 NULL。';

COMMENT ON COLUMN blueprints.derived_page_points IS
  '該頁所有 pos.points 加總,server Pass 3 後處理寫入。衍生量,純 audit / UI 用。可能 ≠ 100 (頁是回合的一部分)。';


-- ----------------------------------------------------------------------------
-- 3. 不執行的事項 (有意保留,寫成註解)
-- ----------------------------------------------------------------------------

-- (a) UNIQUE (assessment_id, page_number) 約束:
--     不在本 migration 加,因為 Day 4 W4 還要 backfill pivot-23-paper,
--     先加 UNIQUE 會擋下 backfill。Day 5 backfill 完才補:
-- ALTER TABLE blueprints
--   ADD CONSTRAINT uniq_round_page UNIQUE (assessment_id, page_number);

-- (b) sprint-a-v2 必填約束 (assessment_id NOT NULL when schema_version='sprint-a-v2'):
--     PostgreSQL 不支援條件式 NOT NULL,要用 trigger 或 partial unique。
--     Sprint A MVP 階段靠 app-level 驗證 (server/lib/blueprint-loader.js,Day 5 W5 加),
--     不寫進 DB schema。

-- (c) RLS / 權限:
--     blueprints 表現用 service_role 直連 (沿用 Sprint A Day 1 設定)。
--     assessments 表同樣 service_role 直連。
--     Sprint B 規模化時設計完整 RLS。

-- ----------------------------------------------------------------------------
-- 4. Day 4 W4 預期的 backfill (本 migration 不執行,僅留註解供 W4 參考)
-- ----------------------------------------------------------------------------

-- Day 4 W4 流程 (Claude Code 在 W3 完成後手動跑):
--
--   -- Step 1: 建 round-pivot-23 assessment
--   INSERT INTO assessments (assessment_id, schema_version, publisher_total,
--                            expected_pages, validation_status, notes)
--   VALUES ('round-pivot-23', 'sprint-a-v2', 100, 2, 'page_2_missing',
--           'Sprint A MVP 階段 Page 2 空白卷未拍到,只建 Page 1 藍圖驗證');
--
--   -- Step 2: 跑 Pass 3 抽 pivot-23-paper 配分 (Claude Code 跑 prompt + server post-process)
--   -- (詳見 BLUEPRINT_PASS3_PROMPT.md)
--
--   -- Step 3: 用 Pass 3 結果更新 pivot-23-paper
--   UPDATE blueprints
--     SET assessment_id = 'round-pivot-23',
--         page_number = 1,
--         schema_version = 'sprint-a-v2',
--         structure = <Pass 3 後處理過的 structure jsonb>,  -- 含 publisher_points / pos.points
--         derived_page_points = <該頁 pos.points 加總,假設 60>
--     WHERE blueprint_id = 'pivot-23-paper';

-- ----------------------------------------------------------------------------
-- 5. Rollback 註記 (供操作參考,不在 migration 內執行)
-- ----------------------------------------------------------------------------

-- 若需 rollback 本 migration:
--
--   -- 注意:rollback 不會把 sprint-a-v2 升級過的 blueprint structure jsonb 還原
--   --       要 rollback 前先備份 blueprints.structure
--
--   ALTER TABLE blueprints
--     DROP CONSTRAINT IF EXISTS chk_blueprints_derived_page_points_non_negative,
--     DROP CONSTRAINT IF EXISTS chk_blueprints_page_number_range,
--     DROP COLUMN IF EXISTS derived_page_points,
--     DROP COLUMN IF EXISTS page_number,
--     DROP COLUMN IF EXISTS assessment_id;
--
--   DROP INDEX IF EXISTS idx_blueprints_assessment_id;
--   DROP TABLE IF EXISTS assessments CASCADE;

COMMIT;

-- ============================================================================
-- End of 009_sprint_a_v2_assessments_and_points.sql
-- ============================================================================
