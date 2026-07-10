// scripts/seed/link_pivot01_to_blueprint.mjs
//
// Sprint A — 把 pivot-01 全對版本 baseline 綁到 pivot-23-paper blueprint
// (對齊 SPRINT_A_DAY3_KICKOFF.md B1-full Step 5)
//
// 用法(從 repo 根目錄):
//   node scripts/seed/link_pivot01_to_blueprint.mjs
//
// 對齊:
//   - SPRINT_A_INTERFACE_CONTRACT.md §5.3
//     (blueprint_id NOT NULL → 後續 /api/baseline/:id/run dispatch 走 v2 path)
//   - supabase/migrations/008_sprint_a_blueprints.sql
//     (baseline_tests.blueprint_id FK)
//
// 設計:
//   - 兩個 uuid 放檔頭常數,讀者一眼看出綁定關係
//   - UPDATE 前做 sanity SELECT 確認可安全綁定;任一條件不符即 abort
//   - UPDATE 後再 SELECT 驗證,印 id / sample_label / blueprint_id / status / ai_result
//
// 禁區:
//   - 不動 blueprints 表
//   - 不動 baseline_tests 其他欄位(只動 blueprint_id)
//   - 不順手觸發 baseline run / 不呼叫 /api/baseline/:id/run

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const BLUEPRINT_UUID = 'f47abefd-8a8c-45a5-8358-c22e6ed5d63b'  // blueprints.id, blueprint_id='pivot-23-paper'
const BASELINE_TEST_UUID = '6a5af9da-545f-4b8f-acf8-db24c1ea5611'  // baseline_tests.id, sample_label='pivot-23-paper-allcorrect-01'

const FORBIDDEN_STATUSES = ['completed', 'reviewed']  // 已批改過 / 已人類複核完;這兩種 status 不該重綁,會覆蓋既有結果

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// ─── 1. Pre-SELECT sanity check ───
const { data: preRow, error: preErr } = await supabase
  .from('baseline_tests')
  .select('id, sample_label, blueprint_id, status, ai_result')
  .eq('id', BASELINE_TEST_UUID)
  .maybeSingle()

if (preErr) {
  console.error('Pre-SELECT 失敗:', preErr.message)
  process.exit(1)
}

if (!preRow) {
  console.error(`abort: baseline_tests id=${BASELINE_TEST_UUID} 不存在`)
  process.exit(1)
}

console.log('=== Pre-UPDATE 狀態 ===')
console.log(JSON.stringify({
  id: preRow.id,
  sample_label: preRow.sample_label,
  blueprint_id: preRow.blueprint_id,
  status: preRow.status,
  ai_result_is_null: preRow.ai_result === null,
}, null, 2))

if (preRow.blueprint_id !== null) {
  console.error(`abort: blueprint_id 已是 ${preRow.blueprint_id},非 NULL`)
  process.exit(1)
}

if (FORBIDDEN_STATUSES.includes(preRow.status)) {
  console.error(`abort: status=${preRow.status},這筆已批改過,不該再綁新 blueprint(會覆蓋既有 ai_result)`)
  process.exit(1)
}

// ─── 2. UPDATE blueprint_id(只動這一欄) ───
const { error: updErr } = await supabase
  .from('baseline_tests')
  .update({ blueprint_id: BLUEPRINT_UUID })
  .eq('id', BASELINE_TEST_UUID)

if (updErr) {
  console.error('UPDATE 失敗:', updErr.message)
  process.exit(1)
}

// ─── 3. Post-SELECT 驗證 ───
const { data: postRow, error: postErr } = await supabase
  .from('baseline_tests')
  .select('id, sample_label, blueprint_id, status, ai_result')
  .eq('id', BASELINE_TEST_UUID)
  .maybeSingle()

if (postErr) {
  console.error('Post-SELECT 失敗:', postErr.message)
  process.exit(1)
}

console.log('\n=== Post-UPDATE 狀態 ===')
console.log(JSON.stringify({
  id: postRow.id,
  sample_label: postRow.sample_label,
  blueprint_id: postRow.blueprint_id,
  status: postRow.status,
  ai_result: postRow.ai_result,
}, null, 2))
