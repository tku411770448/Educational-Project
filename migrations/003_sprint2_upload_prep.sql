-- Sprint 2: 改造 /api/upload 前的 schema 準備
-- 1. 修 status 欄位 default 拼字錯誤 'WAITTING' → 'WAITING'
-- 2. 補回 created_at 欄位（schema.sql 寫了但 DB 沒建）
-- 3. result 欄位 text → jsonb，舊資料包成 {"text": "...", "legacy": true}
-- 4. 通知 PostgREST 重新載 schema cache
--
-- 影響範圍：homework_status 表 (live 上目前 2 row：1 DONE plain_text + 1 WAITING NULL)
-- 注意：DROP COLUMN result 是不可逆的，建議跑前先在 Supabase Backups 確認最近有自動備份

-- ── 1. 修 status default typo ──
ALTER TABLE homework_status
  ALTER COLUMN status SET DEFAULT 'WAITING';

-- ── 2. 補 created_at（既有 row 用 now() 回填） ──
ALTER TABLE homework_status
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();

-- ── 3. result text → jsonb ──
-- 加新 column、wrap 舊 text、drop 舊 column、rename 新 column
ALTER TABLE homework_status
  ADD COLUMN result_new jsonb;

UPDATE homework_status
  SET result_new = jsonb_build_object('text', result, 'legacy', true)
  WHERE result IS NOT NULL;

ALTER TABLE homework_status DROP COLUMN result;
ALTER TABLE homework_status RENAME COLUMN result_new TO result;

-- ── 4. 通知 PostgREST 重新載 schema cache ──
NOTIFY pgrst, 'reload schema';
