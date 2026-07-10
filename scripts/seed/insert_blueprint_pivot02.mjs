// scripts/seed/insert_blueprint_pivot02.mjs
//
// Sprint A — pivot-02 blueprint 種子腳本(對齊 SPRINT_A_DAY3_KICKOFF.md B1-full Step 3)
//
// 把 supabase/seed/blueprint_pivot02.json 內容 upsert 到 blueprints 表變成 1 筆 row。
//
// 用法(從 repo 根目錄):
//   node scripts/seed/insert_blueprint_pivot02.mjs
//
// 對齊:
//   - SPRINT_A_INTERFACE_CONTRACT.md §4.1(blueprints 表欄位)
//   - supabase/migrations/008_sprint_a_blueprints.sql(blueprints DDL + baseline_tests ALTER)
//
// 設計:
//   - upsert + onConflict:'blueprint_id' + ignoreDuplicates:true
//     → 等同 ON CONFLICT (blueprint_id) DO NOTHING,可重跑、不爆 unique constraint
//   - 不刪 seed JSON、不改 schema、不動其他表
//
// 禁區提醒:不動 v1 / /api/upload / homework_status / 其他表 / 不順手建其他 row。

import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const JSON_PATH = 'supabase/seed/blueprint_pivot02.json'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

// ─── 1. 讀 + parse JSON ───
let raw
try {
  raw = readFileSync(JSON_PATH, 'utf-8')
} catch (err) {
  console.error(`讀 ${JSON_PATH} 失敗:`, err.message)
  process.exit(1)
}

let blueprintJson
try {
  blueprintJson = JSON.parse(raw)
} catch (err) {
  console.error('JSON parse 失敗:', err.message)
  process.exit(1)
}

// ─── 2. 拼出對齊 blueprints 表的 row ───
const row = {
  blueprint_id:   blueprintJson.blueprint_id,
  schema_version: blueprintJson.schema_version,
  metadata:       blueprintJson.metadata ?? {},
  structure:      blueprintJson.structure,
  notes:          null,
}

console.log('=== 準備 upsert 的 row(jsonb 內容只列 keys)===')
console.log(JSON.stringify({
  blueprint_id:   row.blueprint_id,
  schema_version: row.schema_version,
  notes:          row.notes,
  metadata_keys:  Object.keys(row.metadata),
  structure_keys: Object.keys(row.structure ?? {}),
}, null, 2))

// ─── 3. upsert(DO NOTHING semantics) ───
const { error: upsertErr } = await supabase
  .from('blueprints')
  .upsert([row], { onConflict: 'blueprint_id', ignoreDuplicates: true })

if (upsertErr) {
  console.error('upsert 失敗:', upsertErr.message)
  process.exit(1)
}

// ─── 4. SELECT 印 blueprints 表現況 ───
const { data: rows, error: selErr } = await supabase
  .from('blueprints')
  .select('id, blueprint_id, schema_version, created_at')
  .order('created_at', { ascending: true })

if (selErr) {
  console.error('SELECT 失敗:', selErr.message)
  process.exit(1)
}

console.log('\n=== blueprints 表 SELECT 結果(upsert 後)===')
console.log(JSON.stringify(rows, null, 2))
