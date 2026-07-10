// scripts/seed/link_mixed_to_blueprint.mjs
//
// Sprint A Happy Path Step 1d — 把 4 筆新上傳的 baseline_tests row
// 綁定到 pivot-23-paper blueprint
//
// 對齊:
//   - SPRINT_A_INTERFACE_CONTRACT.md §5.3
//     (blueprint_id NOT NULL → 後續 /api/baseline/:id/run dispatch 走 v2 path)
//   - scripts/seed/link_pivot01_to_blueprint.mjs(本檔的範本,單筆版)
//
// 設計:
//   - blueprint UUID + 4 個 baseline test UUID 寫在檔頭常數
//   - Pre-SELECT 全 4 筆守門:必須全部 blueprint_id=NULL 且 status='uploaded',否則 abort
//   - UPDATE 逐筆動 blueprint_id(其他欄位不動)
//   - Post-SELECT 全 4 筆驗證
//
// 紀律:
//   - 不動 blueprints 表
//   - 不動 baseline_tests 其他欄位
//   - 不順手觸發 baseline run
//   - 任一 row 守門失敗 → 整個 abort,不局部 UPDATE

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

// 對應 row #17 同一個 blueprint UUID(blueprint_id='pivot-23-paper')
const BLUEPRINT_UUID = 'f47abefd-8a8c-45a5-8358-c22e6ed5d63b'

// 4 筆新上傳的 baseline_tests row
const TARGETS = [
  { label: 'mixed-01', id: '26282913-7d64-4273-93a2-6f16b08d1b6c' },
  { label: 'mixed-02', id: 'c74ba66a-2e40-4285-8465-9941a9e76a0b' },
  { label: 'mixed-03', id: '66087d81-aa53-4481-b4de-ff27aab6adaa' },
  { label: 'mixed-04', id: '42e1a490-71aa-4254-9b23-a748b5a815b1' },
]

// 守門:這兩種 status 不該重綁(會覆蓋既有結果)
const FORBIDDEN_STATUSES = ['completed', 'reviewed', 'awaiting_review', 'running']

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// ─── 1. Pre-SELECT 全 4 筆守門 ───
console.log('=== Pre-UPDATE 守門 ===')
const preRows = []
for (const t of TARGETS) {
  const { data, error } = await supabase
    .from('baseline_tests')
    .select('id, sample_label, blueprint_id, status')
    .eq('id', t.id)
    .maybeSingle()
  if (error) {
    console.error(`✗ Pre-SELECT ${t.label} (${t.id}) 失敗: ${error.message}`)
    process.exit(1)
  }
  if (!data) {
    console.error(`✗ abort: ${t.label} id=${t.id} 不存在`)
    process.exit(1)
  }
  console.log(JSON.stringify({
    expected_label: t.label,
    actual_label: data.sample_label,
    id: data.id,
    blueprint_id: data.blueprint_id,
    status: data.status,
  }, null, 2))
  preRows.push(data)
}

// 統一驗證:全部 blueprint_id=NULL + 全部 status='uploaded'
const violations = []
for (const r of preRows) {
  if (r.blueprint_id !== null) {
    violations.push(`${r.sample_label || r.id}: blueprint_id 已是 ${r.blueprint_id},非 NULL`)
  }
  if (r.status !== 'uploaded') {
    violations.push(`${r.sample_label || r.id}: status=${r.status},不是 uploaded`)
  }
  if (FORBIDDEN_STATUSES.includes(r.status)) {
    violations.push(`${r.sample_label || r.id}: status=${r.status} 在禁區`)
  }
}
if (violations.length > 0) {
  console.error('\n✗ 守門失敗,abort(不局部 UPDATE):')
  for (const v of violations) console.error(`  - ${v}`)
  process.exit(1)
}
console.log('\n✓ 守門通過,進 UPDATE')

// ─── 2. UPDATE 逐筆(只動 blueprint_id) ───
console.log('\n=== UPDATE ===')
for (const t of TARGETS) {
  const { error } = await supabase
    .from('baseline_tests')
    .update({ blueprint_id: BLUEPRINT_UUID })
    .eq('id', t.id)
  if (error) {
    console.error(`✗ UPDATE ${t.label} (${t.id}) 失敗: ${error.message}`)
    process.exit(1)
  }
  console.log(`✓ ${t.label} → blueprint_id=${BLUEPRINT_UUID}`)
}

// ─── 3. Post-SELECT 全 4 筆驗證 ───
console.log('\n=== Post-UPDATE 驗證 ===')
for (const t of TARGETS) {
  const { data, error } = await supabase
    .from('baseline_tests')
    .select('id, sample_label, blueprint_id, status')
    .eq('id', t.id)
    .maybeSingle()
  if (error) {
    console.error(`✗ Post-SELECT ${t.label} 失敗: ${error.message}`)
    process.exit(1)
  }
  console.log(JSON.stringify(data, null, 2))
  if (data.blueprint_id !== BLUEPRINT_UUID) {
    console.error(`✗ ${t.label} blueprint_id 沒對齊預期`)
    process.exit(1)
  }
}

console.log('\n✓ 全 4 筆 blueprint_id link 完成')
