import express from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'
import Anthropic from '@anthropic-ai/sdk'
import path from 'path'
import { fileURLToPath } from 'url'
import 'dotenv/config'
import { randomUUID } from 'crypto'
import teacherAuth from './middleware/teacherAuth.js'
import { callGradingAPI } from './lib/grading-prompt.js'
import { callGradingAPIv2, validateV2Output } from './lib/grading-prompt-v2.js'
// callGroundTruthAPI 已 deprecated (2026-05-20 路線 C),不再 import。
// 詳見 server/lib/baseline-ground-truth-prompt.js 與 docs/PROJECT_HISTORY.md §7.3。
import { computeHumanTruthScore } from './lib/baseline-diff.js'
// Sprint B Day 2 — B1 Pass 1/2 (對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.5)
import { PASS1_PROMPT_VERSION, PASS1_MODEL_CONFIG, callPass1API } from './lib/pass1-prompt.js'
import { PASS2_PROMPT_VERSION, PASS2_MODEL_CONFIG, callPass2API } from './lib/pass2-prompt.js'
import { validatePass1Output, canonicalizePass1Totals, applyC1cFlags, hasFullC1cEndorsement } from './lib/pass1-validate.js'
import { validatePass2Output, canonicalizePass2Coverage } from './lib/pass2-validate.js'
import { transformPass1Flags, transformPass2Flags, appendFlagsToFile, flagFilePath } from './lib/flag-store.js'
import { buildRunRecord, logRunRecord } from './lib/run-logger.js'
import reviewRouter from './routes/review.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const PORT = parseInt(process.env.PORT || '3000', 10)
const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const MAKE_WEBHOOK_URL = process.env.MAKE_WEBHOOK_URL
const TZ_OFFSET = '+08:00'  // 台灣時區，retrigger 日期範圍查詢用

console.log('[startup] SUPABASE_URL:', SUPABASE_URL ? 'set' : 'NOT SET')
console.log('[startup] SUPABASE_SERVICE_ROLE_KEY:', SUPABASE_SERVICE_ROLE_KEY ? 'set' : 'NOT SET')
console.log('[startup] MAKE_WEBHOOK_URL:', MAKE_WEBHOOK_URL ? 'set' : 'NOT SET')
console.log('[startup] INTERNAL_API_SECRET:', process.env.INTERNAL_API_SECRET ? 'set' : 'NOT SET')
console.log('[startup] ANTHROPIC_API_KEY:', process.env.ANTHROPIC_API_KEY ? 'set' : 'NOT SET')

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
console.log('[startup] supabase client created')

// Anthropic SDK 用於 Sprint 0 baseline 批改 + ground-truth 解析
// 若 ANTHROPIC_API_KEY 未設,sdk 仍可建立(實際 messages.create 才會 401),
// 由 /api/baseline/:id/run 自己 catch 並寫進 error_message。
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Sonnet 4.6 公開定價 (USD per 1M tokens) — 換 model 時記得改
const SONNET_INPUT_PRICE_PER_MTOK  = 3
const SONNET_OUTPUT_PRICE_PER_MTOK = 15

const app = express()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } })

app.use(express.json({ limit: '20mb' }))

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

// ───────────────────────────────────────────────
// 圖片壓縮：保證輸出 < 4MB（給 Anthropic 5MB 限制留 1MB 安全邊際）
// ───────────────────────────────────────────────
async function compressImage(inputBuffer) {
  const TARGET_BYTES = 4 * 1024 * 1024  // 4MB 上限

  // 第一輪：縮到最長邊 2000px、品質 85（多數情況夠用）
  let buffer = await sharp(inputBuffer)
    .rotate()  // 自動依 EXIF 修正方向
    .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer()

  // 如果還是太大，逐步降品質
  let quality = 85
  while (buffer.length > TARGET_BYTES && quality > 50) {
    quality -= 10
    buffer = await sharp(inputBuffer)
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer()
  }

  // 還是太大就再縮邊長
  let maxSide = 2000
  while (buffer.length > TARGET_BYTES && maxSide > 1000) {
    maxSide -= 200
    buffer = await sharp(inputBuffer)
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 75, mozjpeg: true })
      .toBuffer()
  }

  return buffer
}

// ───────────────────────────────────────────────
// Sprint B Day 2 — 兩頁垂直拼接(Pass 1 用)
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.5 §4.1
// 拼好後再過 compressImage 確保 < 4MB
// ───────────────────────────────────────────────
async function stitchTwoPagesVertically(buf1, buf2) {
  // 先 normalize EXIF 方向 + 統一寬度
  const meta1 = await sharp(buf1).rotate().metadata()
  const meta2 = await sharp(buf2).rotate().metadata()
  const targetWidth = Math.max(meta1.width || 0, meta2.width || 0)
  if (!targetWidth) {
    throw new Error('stitchTwoPagesVertically: both inputs have invalid width')
  }

  const norm1 = meta1.width === targetWidth
    ? await sharp(buf1).rotate().toBuffer()
    : await sharp(buf1).rotate().resize({ width: targetWidth }).toBuffer()
  const norm2 = meta2.width === targetWidth
    ? await sharp(buf2).rotate().toBuffer()
    : await sharp(buf2).rotate().resize({ width: targetWidth }).toBuffer()

  const m1 = await sharp(norm1).metadata()
  const m2 = await sharp(norm2).metadata()

  return await sharp({
    create: {
      width: targetWidth,
      height: m1.height + m2.height,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .composite([
      { input: norm1, top: 0, left: 0 },
      { input: norm2, top: m1.height, left: 0 },
    ])
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer()
}

// ───────────────────────────────────────────────
// 觸發 Make.com Webhook（背景執行，不擋使用者）
// ───────────────────────────────────────────────
async function triggerMakeWebhook(payload) {
  if (!MAKE_WEBHOOK_URL) {
    console.warn('[webhook] MAKE_WEBHOOK_URL 未設定，跳過觸發')
    return { ok: false, reason: 'not_configured' }
  }

  try {
    const response = await fetch(MAKE_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })

    if (!response.ok) {
      const text = await response.text()
      console.error('[webhook] Make.com 回應錯誤:', response.status, text)
      return { ok: false, reason: `http_${response.status}` }
    }

    console.log('[webhook] 已觸發 Make.com:', payload.student_id)
    return { ok: true }
  } catch (err) {
    console.error('[webhook] 呼叫失敗:', err.message)
    return { ok: false, reason: err.message }
  }
}

app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: '沒有檔案' })
    const studentId = (req.body.studentId || '').trim()
    if (!studentId) return res.status(400).json({ error: '缺少學生 ID' })
    const source = (req.body.source || '').trim()
    if (!source) return res.status(400).json({ error: '缺少 source' })

    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const safeId = Buffer.from(studentId).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)
    const today = now.toISOString().slice(0, 10)

    // 壓縮後一律存成 .jpg
    const fileName = `${safeId}_${stamp}.jpg`

    console.log('[upload] 原始大小:', (req.file.size / 1024 / 1024).toFixed(2), 'MB')
    let compressedBuffer
    try {
      compressedBuffer = await compressImage(req.file.buffer)
      console.log('[upload] 壓縮後:', (compressedBuffer.length / 1024 / 1024).toFixed(2), 'MB')
    } catch (compressErr) {
      console.error('[upload] 壓縮失敗:', compressErr.message)
      return res.status(500).json({ error: '圖片處理失敗：' + compressErr.message })
    }

    console.log('[upload] uploading', fileName)
    const { error } = await supabase.storage
      .from('homework-photos')
      .upload(fileName, compressedBuffer, { contentType: 'image/jpeg', upsert: false })
    if (error) return res.status(500).json({ error: error.message })

    const { data: urlData } = supabase.storage.from('homework-photos').getPublicUrl(fileName)
    console.log('[upload] success:', urlData.publicUrl)

    // 查 candidate answer_keys：今日 + 同 source + active
    const { data: candidates, error: candErr } = await supabase
      .from('answer_keys')
      .select('id, subject, format, parsed_json')
      .eq('date', today)
      .eq('source', source)
      .eq('is_active', true)
      .order('subject', { ascending: true })
    if (candErr) {
      console.error('[upload] candidates 查詢失敗:', candErr.message)
      return res.status(500).json({ error: candErr.message })
    }
    const candidateCount = candidates?.length ?? 0
    const hwStatus = candidateCount === 0 ? 'WAITING_FOR_ANSWER_KEY' : 'WAITING'
    console.log(`[upload] candidates=${candidateCount} source=${source} date=${today} → status=${hwStatus}`)

    const { data: row, error: insertErr } = await supabase
      .from('homework_status')
      .insert({
        student_id: studentId,
        status: hwStatus,
        source,
        photo_url: urlData.publicUrl,
        updated_at: new Date().toISOString()
      })
      .select('id')
      .single()
    if (insertErr) return res.status(500).json({ error: insertErr.message })

    // 0 candidate：不觸發 webhook，回 warning
    if (candidateCount === 0) {
      return res.json({
        success: true,
        fileName,
        url: urlData.publicUrl,
        candidate_count: 0,
        warning: '今日尚未有對應的標準答案，待老師上傳後手動觸發批改'
      })
    }

    // ≥1 candidate：先回前端、再背景觸發 Make.com
    res.json({
      success: true,
      fileName,
      url: urlData.publicUrl,
      candidate_count: candidateCount
    })

    triggerMakeWebhook({
      student_id: studentId,
      homework_id: row.id,
      homework_image_url: urlData.publicUrl,
      source,
      date: today,
      candidate_answer_keys: candidates
    }).then(async (result) => {
      await supabase
        .from('homework_status')
        .update({ webhook_status: result.ok ? 'sent' : `failed:${result.reason}` })
        .eq('id', row.id)
    }).catch((err) => {
      console.error('[webhook] 背景任務錯誤:', err.message)
    })

  } catch (e) {
    console.error('[upload] error:', e.message)
    if (!res.headersSent) {
      res.status(500).json({ error: e.message })
    }
  }
})

// ───────────────────────────────────────────────
// Public endpoints（不需要 auth）
// ───────────────────────────────────────────────

app.get('/api/public/students', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('students')
      .select('id, class_name')
      .eq('is_active', true)
      .order('class_name', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
    if (error) return res.status(500).json({ error: error.message })
    res.json({ students: data || [] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ───────────────────────────────────────────────
// Teacher endpoints
// ───────────────────────────────────────────────

app.post('/api/teacher/login', (req, res) => {
  const { password } = req.body || {}
  if (!password) return res.status(400).json({ error: 'password_required' })
  if (password !== process.env.TEACHER_PASSWORD) return res.status(401).json({ error: 'wrong_password' })
  res.json({ ok: true, token: password })
})

app.get('/api/students', teacherAuth, async (req, res) => {
  try {
    const includeInactive = req.query.include_inactive === 'true'
    let query = supabase
      .from('students')
      .select('id, class_name, is_active, game_points, total_rebirth_count')
      .order('id', { ascending: true })
    if (!includeInactive) query = query.eq('is_active', true)
    const { data, error } = await query
    if (error) return res.status(500).json({ error: error.message })
    res.json({ students: data || [] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.post('/api/students', teacherAuth, async (req, res) => {
  try {
    const name = (req.body?.name || '').trim()
    if (!name) return res.status(400).json({ error: 'name is required' })
    const class_name = req.body?.class_name?.trim() ?? null

    const { data: existing } = await supabase
      .from('students')
      .select('id, is_active')
      .eq('id', name)
      .maybeSingle()

    if (existing) {
      if (existing.is_active) return res.status(409).json({ error: 'student_exists' })
      const { data, error } = await supabase
        .from('students')
        .update({ is_active: true, class_name })
        .eq('id', name)
        .select('id, class_name, is_active, game_points, total_rebirth_count')
        .single()
      if (error) return res.status(500).json({ error: error.message })
      return res.status(201).json({ student: data, was_revived: true })
    }

    const { data, error } = await supabase
      .from('students')
      .insert({ id: name, class_name })
      .select('id, class_name, is_active, game_points, total_rebirth_count')
      .single()
    if (error) return res.status(500).json({ error: error.message })
    res.status(201).json({ student: data, was_revived: false })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.patch('/api/students/:id', teacherAuth, async (req, res) => {
  try {
    if ('name' in (req.body || {})) return res.status(400).json({ error: 'rename_not_supported_in_v1' })
    const { class_name } = req.body || {}
    if (class_name === undefined) return res.status(400).json({ error: 'at least one field (class_name) required' })

    const { data: existing } = await supabase
      .from('students')
      .select('id')
      .eq('id', req.params.id)
      .maybeSingle()
    if (!existing) return res.status(404).json({ error: 'student not found' })

    const { data, error } = await supabase
      .from('students')
      .update({ class_name: class_name?.trim() ?? null })
      .eq('id', req.params.id)
      .select('id, class_name, is_active, game_points, total_rebirth_count')
      .single()
    if (error) return res.status(500).json({ error: error.message })
    res.json({ student: data })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.delete('/api/students/:id', teacherAuth, async (req, res) => {
  try {
    const { data: existing } = await supabase
      .from('students')
      .select('id')
      .eq('id', req.params.id)
      .maybeSingle()
    if (!existing) return res.status(404).json({ error: 'student not found' })

    const { error } = await supabase
      .from('students')
      .update({ is_active: false })
      .eq('id', req.params.id)
    if (error) return res.status(500).json({ error: error.message })
    res.json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ───────────────────────────────────────────────
// Answer key endpoints
// ───────────────────────────────────────────────

// 老師上傳新標準答案後，把今日同 source 的「等答案」作業重新派發到批改流程
// 全部錯誤吞掉只 log，不影響 caller
async function retriggerWaitingHomeworks(source, date) {
  try {
    // date 是台灣當天，用 TZ_OFFSET 算出 UTC 範圍，避免漏掉清晨上傳的作業
    const dayStart = new Date(`${date}T00:00:00${TZ_OFFSET}`).toISOString()
    const dayEnd   = new Date(`${date}T23:59:59${TZ_OFFSET}`).toISOString()

    const { data: waitingList, error: listErr } = await supabase
      .from('homework_status')
      .select('id, student_id, photo_url')
      .eq('status', 'WAITING_FOR_ANSWER_KEY')
      .eq('source', source)
      .gte('created_at', dayStart)
      .lte('created_at', dayEnd)
    if (listErr) {
      console.error('[teacher/answer-keys] retrigger 查詢 waiting 失敗:', listErr.message)
      return
    }
    if (!waitingList?.length) return

    // 查當天所有 active candidates（包含剛 INSERT 的這份）
    const { data: candidates, error: candErr } = await supabase
      .from('answer_keys')
      .select('id, subject, format, parsed_json')
      .eq('date', date)
      .eq('source', source)
      .eq('is_active', true)
      .order('subject', { ascending: true })
    if (candErr) {
      console.error('[teacher/answer-keys] retrigger 查詢 candidates 失敗:', candErr.message)
      return
    }

    for (const hw of waitingList) {
      try {
        const { error: updErr } = await supabase
          .from('homework_status')
          .update({ status: 'WAITING', updated_at: new Date().toISOString() })
          .eq('id', hw.id)
        if (updErr) {
          console.error(`[teacher/answer-keys] retrigger update hw=${hw.id} 失敗:`, updErr.message)
          continue
        }
        const result = await triggerMakeWebhook({
          student_id: hw.student_id,
          homework_id: hw.id,
          homework_image_url: hw.photo_url,
          source,
          date,
          candidate_answer_keys: candidates
        })
        await supabase
          .from('homework_status')
          .update({ webhook_status: result.ok ? 'sent' : `failed:${result.reason}` })
          .eq('id', hw.id)
      } catch (innerErr) {
        console.error(`[teacher/answer-keys] retrigger hw=${hw.id} 失敗:`, innerErr.message)
      }
    }
    console.log(`[teacher/answer-keys] retriggered ${waitingList.length} waiting homeworks`)
  } catch (e) {
    console.error('[teacher/answer-keys] retriggerWaitingHomeworks error:', e.message)
  }
}

app.post('/api/teacher/answer-keys', teacherAuth, async (req, res) => {
  try {
    const { date, subject, source, image_base64 } = req.body || {}
    if (!date)         return res.status(400).json({ error: 'date is required' })
    if (!subject)      return res.status(400).json({ error: 'subject is required' })
    if (!source)       return res.status(400).json({ error: 'source is required' })
    if (!image_base64) return res.status(400).json({ error: 'image_base64 is required' })

    // 解碼 base64 → 壓縮成 JPEG
    let imageBuffer
    try {
      const raw = Buffer.from(image_base64, 'base64')
      imageBuffer = await compressImage(raw)
    } catch (err) {
      return res.status(400).json({ error: '圖片處理失敗：' + err.message })
    }

    // 上傳到 answer-keys bucket
    const filePath = `${date}/${randomUUID()}.jpg`
    const { error: uploadError } = await supabase.storage
      .from('answer-keys')
      .upload(filePath, imageBuffer, { contentType: 'image/jpeg', upsert: false })
    if (uploadError) return res.status(500).json({ error: uploadError.message })

    const { data: urlData } = supabase.storage.from('answer-keys').getPublicUrl(filePath)
    const raw_image_url = urlData.publicUrl

    const warnings = []

    // 查同 (date, subject, source) 是否已有 active 版本
    const { data: existing } = await supabase
      .from('answer_keys')
      .select('id')
      .eq('date', date).eq('subject', subject).eq('source', source).eq('is_active', true)
      .maybeSingle()
    if (existing) {
      await supabase.from('answer_keys').update({ is_active: false }).eq('id', existing.id)
      warnings.push(`已有舊版本，自動停用 (id: ${existing.id})`)
    }

    // INSERT 新紀錄
    const { data: record, error: insertError } = await supabase
      .from('answer_keys')
      .insert({ date, subject, source, raw_image_url, parse_status: 'pending' })
      .select('id, parse_status')
      .single()
    if (insertError) return res.status(500).json({ error: insertError.message })

    // 觸發 Make.com 解析 webhook
    const MAKE_PARSE_WEBHOOK_URL = process.env.MAKE_PARSE_WEBHOOK_URL
    if (!MAKE_PARSE_WEBHOOK_URL) {
      warnings.push('webhook 未設定，需手動觸發解析')
    } else {
      try {
        const ac = new AbortController()
        const timer = setTimeout(() => ac.abort(), 10000)
        const webhookRes = await fetch(MAKE_PARSE_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer_key_id: record.id, image_url: raw_image_url }),
          signal: ac.signal,
        })
        clearTimeout(timer)
        if (!webhookRes.ok) warnings.push(`webhook 觸發失敗: HTTP ${webhookRes.status}`)
      } catch (err) {
        warnings.push(`webhook 觸發失敗: ${err.message}`)
      }
    }

    // 重派今日同 source 等候中的作業（fire-and-forget，錯誤吞掉只 log）
    retriggerWaitingHomeworks(source, date).catch(err =>
      console.error('[teacher/answer-keys] retrigger 背景錯誤:', err.message))

    res.status(201).json({ id: record.id, parse_status: record.parse_status, warnings })
  } catch (e) {
    console.error('[answer-keys POST] error:', e.message)
    if (!res.headersSent) res.status(500).json({ error: e.message })
  }
})

app.get('/api/teacher/answer-keys', teacherAuth, async (req, res) => {
  try {
    const { date, subject, source, include_inactive } = req.query
    let query = supabase
      .from('answer_keys')
      .select('id, date, subject, source, format, is_active, parse_status, raw_image_url, created_at')
      .order('date',       { ascending: false })
      .order('created_at', { ascending: false })
    if (date)    query = query.eq('date',    date)
    if (subject) query = query.eq('subject', subject)
    if (source)  query = query.eq('source',  source)
    if (include_inactive !== 'true') query = query.eq('is_active', true)
    const { data, error } = await query
    if (error) return res.status(500).json({ error: error.message })
    res.json({ answer_keys: data || [] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.get('/api/teacher/answer-keys/:id', teacherAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('answer_keys')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle()
    if (error) return res.status(500).json({ error: error.message })
    if (!data) return res.status(404).json({ error: 'answer_key not found' })
    res.json({ answer_key: data })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.patch('/api/teacher/answer-keys/:id', teacherAuth, async (req, res) => {
  try {
    const id = req.params.id
    const { parsed_json, mark_reviewed = true } = req.body || {}
    if (typeof parsed_json !== 'object' || parsed_json === null || Array.isArray(parsed_json)) {
      return res.status(400).json({ error: 'parsed_json must be an object' })
    }

    const { data: existing, error: selErr } = await supabase
      .from('answer_keys')
      .select('id, parse_status')
      .eq('id', id)
      .maybeSingle()
    if (selErr) return res.status(500).json({ error: selErr.message })
    if (!existing) return res.status(404).json({ error: 'answer_key not found' })

    const patch = { parsed_json, updated_at: new Date().toISOString() }
    if (mark_reviewed) patch.parse_status = 'reviewed'
    const newStatus = mark_reviewed ? 'reviewed' : existing.parse_status

    const { error: updErr } = await supabase
      .from('answer_keys')
      .update(patch)
      .eq('id', id)
    if (updErr) return res.status(500).json({ error: updErr.message })

    res.json({ ok: true, status: newStatus })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.post('/api/teacher/answer-keys/:id/reparse', teacherAuth, async (req, res) => {
  try {
    const id = req.params.id
    const { data: row, error: selErr } = await supabase
      .from('answer_keys')
      .select('id, raw_image_url')
      .eq('id', id)
      .maybeSingle()
    if (selErr) return res.status(500).json({ error: selErr.message })
    if (!row) return res.status(404).json({ error: 'answer_key not found' })

    const { error: updErr } = await supabase
      .from('answer_keys')
      .update({
        parse_status: 'pending',
        parsed_json: null,
        format: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
    if (updErr) return res.status(500).json({ error: updErr.message })

    const warnings = []
    const MAKE_PARSE_WEBHOOK_URL = process.env.MAKE_PARSE_WEBHOOK_URL
    if (!MAKE_PARSE_WEBHOOK_URL) {
      warnings.push('webhook 未設定，需手動觸發解析')
    } else {
      try {
        const ac = new AbortController()
        const timer = setTimeout(() => ac.abort(), 10000)
        const webhookRes = await fetch(MAKE_PARSE_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer_key_id: id, image_url: row.raw_image_url }),
          signal: ac.signal,
        })
        clearTimeout(timer)
        if (!webhookRes.ok) warnings.push(`webhook 觸發失敗: HTTP ${webhookRes.status}`)
      } catch (err) {
        warnings.push(`webhook 觸發失敗: ${err.message}`)
      }
    }

    res.json({ ok: true, warnings })
  } catch (e) {
    console.error('[answer-keys reparse] error:', e.message)
    if (!res.headersSent) res.status(500).json({ error: e.message })
  }
})

// ───────────────────────────────────────────────
// Internal endpoint：Make.com 解析回寫（用 x-internal-secret 驗證）
// ───────────────────────────────────────────────

// 自動配分：n 題平均分配 100 分，餘數塞給最後一題；保留原順序、不 mutate
function autoAssignPoints(questions) {
  const n = questions.length
  if (n === 0) return []
  const base = Math.floor(100 / n)
  const remainder = 100 - base * n
  return questions.map((q, i) => ({
    ...q,
    points: i === n - 1 ? base + remainder : base
  }))
}

app.post('/api/internal/answer-keys/:id/parsed', async (req, res) => {
  const { id } = req.params
  console.log(`[internal/parsed] received id=${id}`)

  const expected = process.env.INTERNAL_API_SECRET
  if (!expected) {
    return res.status(500).json({ error: 'INTERNAL_API_SECRET not configured' })
  }
  if (req.header('x-internal-secret') !== expected) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  try {
    const { data: row, error: selectErr } = await supabase
      .from('answer_keys')
      .select('id, subject, source, date')
      .eq('id', id)
      .maybeSingle()
    if (selectErr) return res.status(500).json({ error: selectErr.message })
    if (!row) return res.status(404).json({ error: 'answer_key not found' })

    const body = req.body || {}
    const parsed_json = body.parsed_json ?? {}

    // 解析失敗（Claude 認為圖不是答案紙）：原樣保留 parsed_json，狀態設 failed
    if (parsed_json.error) {
      const { error: updErr } = await supabase
        .from('answer_keys')
        .update({
          parse_status: 'failed',
          parsed_json,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
      if (updErr) return res.status(500).json({ error: updErr.message })
      console.log(`[internal/parsed] id=${id} status=failed`)
      return res.json({ ok: true, status: 'failed' })
    }

    const scored = autoAssignPoints(parsed_json.questions ?? [])
    const finalJson = {
      ...parsed_json,
      metadata: {
        ...(parsed_json.metadata ?? {}),
        // 注意：故意用 DB 的 subject/source/date 覆蓋 Claude 可能多回的同名欄位（DB 為準）
        subject: row.subject,
        source: row.source,
        date: row.date,
        total_points: 100
      },
      questions: scored
    }
    const finalFormat = body.format ?? parsed_json?.metadata?.format ?? null

    const { error: updErr } = await supabase
      .from('answer_keys')
      .update({
        parsed_json: finalJson,
        format: finalFormat,
        parse_status: 'parsed',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
    if (updErr) return res.status(500).json({ error: updErr.message })

    console.log(`[internal/parsed] id=${id} status=parsed questions=${scored.length}`)
    return res.json({ ok: true, status: 'parsed' })
  } catch (e) {
    console.error('[internal/parsed] error:', e.message)
    if (!res.headersSent) res.status(500).json({ error: e.message })
  }
})

// ───────────────────────────────────────────────
// Sprint 0 — Baseline 準確度測試 endpoints
// 完全獨立於正式系統(homework_status / answer_keys 不會被觸及)
// bucket: baseline-photos / 表: baseline_tests + baseline_test_runs
// 階段 2a:照片上傳 + CRUD + 報表;階段 2b 才接 Anthropic API 觸發批改
// ───────────────────────────────────────────────

const baselineUpload = upload.fields([
  { name: 'raw_image',    maxCount: 1 },
  { name: 'marked_image', maxCount: 1 },
])

app.post('/api/baseline/upload', baselineUpload, async (req, res) => {
  try {
    const raw    = req.files?.raw_image?.[0]
    const marked = req.files?.marked_image?.[0]  // 路線 C (2026-05-20):optional,新樣本不需紅筆照片
    if (!raw) return res.status(400).json({ error: 'raw_image is required' })

    const sample_label = (req.body?.sample_label || '').trim() || null
    const grade        = req.body?.grade ? parseInt(req.body.grade, 10) : null
    const subject      = (req.body?.subject || '').trim()
    const grading_mode = (req.body?.grading_mode || '').trim()
    const notes        = (req.body?.notes || '').trim() || null
    if (!subject) return res.status(400).json({ error: 'subject is required' })
    if (!['with_questions', 'answers_only', 'no_answer_key'].includes(grading_mode)) {
      return res.status(400).json({ error: "grading_mode must be 'with_questions' | 'answers_only' | 'no_answer_key'" })
    }

    // linked_answer_key_id:對應正式系統 answer_keys.id 的軟連結
    // grading_mode != 'no_answer_key' 時必填,run 時會抓 parsed_json 做 snapshot
    const linked_answer_key_id = (req.body?.linked_answer_key_id || '').trim() || null
    if (grading_mode !== 'no_answer_key' && !linked_answer_key_id) {
      return res.status(400).json({ error: `linked_answer_key_id is required when grading_mode='${grading_mode}'` })
    }
    if (linked_answer_key_id) {
      // 驗證連結對象存在且已解析完成(只 SELECT,不寫)
      const { data: existing, error: lookupErr } = await supabase
        .from('answer_keys')
        .select('id, parse_status, is_active')
        .eq('id', linked_answer_key_id)
        .maybeSingle()
      if (lookupErr) return res.status(500).json({ error: lookupErr.message })
      if (!existing)  return res.status(400).json({ error: 'linked_answer_key_id not found in answer_keys' })
      if (!['parsed', 'reviewed'].includes(existing.parse_status)) {
        return res.status(400).json({ error: `linked answer_key parse_status='${existing.parse_status}', must be parsed or reviewed` })
      }
    }

    // failure_mode_tags 預期是 JSON-encoded 陣列字串
    let failure_mode_tags = []
    if (req.body?.failure_mode_tags) {
      try { failure_mode_tags = JSON.parse(req.body.failure_mode_tags) }
      catch { return res.status(400).json({ error: 'failure_mode_tags must be JSON array string' }) }
      if (!Array.isArray(failure_mode_tags)) {
        return res.status(400).json({ error: 'failure_mode_tags must be JSON array' })
      }
    }

    // 壓縮並上傳每張照片到 baseline-photos bucket
    async function uploadOne(file, kind) {
      const compressed = await compressImage(file.buffer)
      const fileName   = `${kind}_${randomUUID()}.jpg`
      const { error } = await supabase.storage
        .from('baseline-photos')
        .upload(fileName, compressed, { contentType: 'image/jpeg', upsert: false })
      if (error) throw new Error(`upload ${kind} failed: ${error.message}`)
      const { data: urlData } = supabase.storage.from('baseline-photos').getPublicUrl(fileName)
      return urlData.publicUrl
    }

    const raw_image_url    = await uploadOne(raw, 'raw')
    const marked_image_url = marked ? await uploadOne(marked, 'marked') : null

    const { data: row, error: insertErr } = await supabase
      .from('baseline_tests')
      .insert({
        sample_label, grade, subject, failure_mode_tags,
        raw_image_url, marked_image_url,
        linked_answer_key_id,
        grading_mode, notes,
        status: 'uploaded',
      })
      .select('id, status')
      .single()
    if (insertErr) return res.status(500).json({ error: insertErr.message })

    // 階段 2a:不觸發 AI 批改;階段 2b 才實作 POST /api/baseline/:id/run
    res.json({ id: row.id, status: row.status })
  } catch (e) {
    console.error('[baseline/upload] error:', e.message)
    if (!res.headersSent) res.status(500).json({ error: e.message })
  }
})

app.get('/api/baseline', async (req, res) => {
  try {
    const { status, failure_mode, subject } = req.query
    let query = supabase
      .from('baseline_tests')
      .select('id, sample_label, grade, subject, failure_mode_tags, grading_mode, ai_score, truth_score, is_perfect_match, status, total_cost_usd, created_at, truth_source, human_truth_score, human_reviewed_at')
      .order('created_at', { ascending: false })
    if (status && status !== 'all') query = query.eq('status', status)
    if (subject)      query = query.eq('subject', subject)
    if (failure_mode) query = query.contains('failure_mode_tags', [failure_mode])

    const { data, error } = await query
    if (error) return res.status(500).json({ error: error.message })

    const tests = data || []
    const completed       = tests.filter(t => t.status === 'completed')       // 舊紅筆樣本
    const awaitingReview  = tests.filter(t => t.status === 'awaiting_review')
    const reviewed        = tests.filter(t => t.status === 'reviewed')
    const failed          = tests.filter(t => t.status === 'failed').length

    // 舊 avg_accuracy:基於 status='completed' 的 is_perfect_match(紅筆語義)
    const perfectMatches = completed.filter(t => t.is_perfect_match).length
    const avg_accuracy = completed.length
      ? Math.round((perfectMatches / completed.length) * 1000) / 10
      : null

    // 新 perfect_match_rate:reviewed + 舊 completed 一起算
    const reviewable     = [...reviewed, ...completed]
    const reviewablePM   = reviewable.filter(t => t.is_perfect_match).length
    const perfect_match_rate = reviewable.length
      ? Math.round((reviewablePM / reviewable.length) * 1000) / 10
      : null

    const total_cost_usd_sum = tests.reduce((acc, t) => acc + (t.total_cost_usd ? Number(t.total_cost_usd) : 0), 0)

    res.json({
      tests,
      stats: {
        // 既有舊鍵(保留 frontend 兼容)
        total: tests.length,
        completed: completed.length,
        failed,
        avg_accuracy,
        total_cost_usd_sum,
        // 新鍵(路線 C)
        awaiting_review_count: awaitingReview.length,
        reviewed_count: reviewed.length,
        perfect_match_rate,
      },
    })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// 注意:此 route 必須在 /api/baseline/:id 之前註冊,
//      否則 Express 會把 'report' 當成 :id 參數
app.get('/api/baseline/report', async (req, res) => {
  try {
    const { data: all, error } = await supabase
      .from('baseline_tests')
      .select('id, sample_label, subject, grading_mode, failure_mode_tags, ai_score, truth_score, diff_summary, is_perfect_match, status, total_cost_usd, truth_source, human_truth_score, human_reviewed_at')
    if (error) return res.status(500).json({ error: error.message })

    // 路線 C:用 effective_truth_score (human 優先, fallback truth) 重算 is_perfect_match
    // 因為舊紅筆樣本的 DB is_perfect_match 是基於錯誤的紅筆 truth_score 算的
    const enriched = (all || []).map(t => {
      const effective = t.human_truth_score ?? t.truth_score
      const eff_perfect = (effective != null && t.ai_score != null && effective === t.ai_score)
      return { ...t, effective_truth_score: effective, effective_is_perfect_match: eff_perfect }
    })

    const total = enriched.length
    // reviewable = 已 reviewed(可信) + 舊 completed(紅筆,效力存疑但有資料)
    const reviewable = enriched.filter(t => t.status === 'reviewed' || t.status === 'completed')
    const reviewableCount = reviewable.length
    const perfectMatchCount = reviewable.filter(t => t.effective_is_perfect_match).length
    const accuracy_percent = reviewableCount
      ? Math.round((perfectMatchCount / reviewableCount) * 1000) / 10
      : null

    // 逐題準確度:reviewed 樣本從 human_review_questions + missed 推導;
    //              completed 舊紅筆樣本沿用 diff_summary
    let totalQuestions     = 0
    let aiCorrectQuestions = 0
    for (const t of reviewable) {
      if (t.status === 'reviewed') {
        // human_truth_score 不一定能還原逐題,但 diff_summary 若有(理論上沒有,因為 review 不寫)就用;
        // 若沒有,就用 ai_score (因為 reviewed 樣本走的是人類複核,逐題對錯 server 沒記)→ 跳過
        // 保守作法:reviewed 樣本只貢獻 perfect_match,不貢獻逐題準確度
        continue
      }
      const ds = t.diff_summary || {}
      totalQuestions     += (ds.total_questions  || 0)
      aiCorrectQuestions += (ds.ai_correct_count || 0)
    }
    const question_level_accuracy = totalQuestions
      ? Math.round((aiCorrectQuestions / totalQuestions) * 1000) / 10
      : null

    // 分組工具:用 effective_is_perfect_match 算
    function bucketise(samples, keyFn) {
      const buckets = {}
      for (const t of samples) {
        const keys = keyFn(t)
        for (const k of (Array.isArray(keys) ? keys : [keys])) {
          if (!k) continue
          buckets[k] = buckets[k] || { samples: 0, perfect_match: 0 }
          buckets[k].samples += 1
          if (t.effective_is_perfect_match) buckets[k].perfect_match += 1
        }
      }
      const out = {}
      for (const [k, v] of Object.entries(buckets)) {
        out[k] = {
          samples: v.samples,
          perfect_match: v.perfect_match,
          accuracy: v.samples ? Math.round((v.perfect_match / v.samples) * 1000) / 10 : 0,
        }
      }
      return out
    }

    const by_failure_mode = bucketise(reviewable, t => t.failure_mode_tags || [])
    const by_grading_mode = bucketise(reviewable, t => t.grading_mode)
    const by_subject      = bucketise(reviewable, t => t.subject)

    // by_truth_source: 路線 C 核心對照
    function buildBySource(srcSamples) {
      const count = srcSamples.length
      if (count === 0) return { count: 0, perfect_match_rate: null, question_accuracy_percent: null }
      const pmCount = srcSamples.filter(t => t.effective_is_perfect_match).length
      const perfect_match_rate = Math.round((pmCount / count) * 1000) / 10
      // 逐題:redpen 用 diff_summary;human_review 跳過(沒逐題對錯)
      let qTotal = 0, qCorrect = 0
      for (const t of srcSamples) {
        if (t.truth_source === 'human_review') continue
        const ds = t.diff_summary || {}
        qTotal   += (ds.total_questions  || 0)
        qCorrect += (ds.ai_correct_count || 0)
      }
      const question_accuracy_percent = qTotal
        ? Math.round((qCorrect / qTotal) * 1000) / 10
        : null
      return { count, perfect_match_rate, question_accuracy_percent }
    }
    const by_truth_source = {
      redpen:       buildBySource(reviewable.filter(t => t.truth_source === 'redpen' || t.truth_source == null)),
      human_review: buildBySource(reviewable.filter(t => t.truth_source === 'human_review')),
    }

    // worst_cases:|effective - ai| 最大的 5 個,跳過 effective=null
    const worst_cases = reviewable
      .filter(t => t.effective_truth_score != null && t.ai_score != null && !t.effective_is_perfect_match)
      .map(t => ({
        id: t.id,
        sample_label: t.sample_label,
        subject: t.subject,
        ai_score: t.ai_score,
        effective_truth_score: t.effective_truth_score,
        truth_source: t.truth_source,
        diff: Math.abs(t.ai_score - t.effective_truth_score),
      }))
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 5)

    const awaitingReviewCount = enriched.filter(t => t.status === 'awaiting_review').length
    const reviewedCount       = enriched.filter(t => t.status === 'reviewed').length
    const failedCount         = enriched.filter(t => t.status === 'failed').length
    const completedCount      = enriched.filter(t => t.status === 'completed').length
    const totalCostUsd        = enriched.reduce((acc, t) => acc + (t.total_cost_usd ? Number(t.total_cost_usd) : 0), 0)

    res.json({
      overall: {
        // 既有(保留)
        total_samples: total,
        completed: completedCount,
        failed_count: failedCount,
        perfect_match_count: perfectMatchCount,
        accuracy_percent,
        total_questions_tested: totalQuestions,
        ai_correct_questions: aiCorrectQuestions,
        question_level_accuracy,
        total_cost_usd: Math.round(totalCostUsd * 1e6) / 1e6,
        // 新增
        awaiting_review_count: awaitingReviewCount,
        reviewed_count: reviewedCount,
      },
      by_failure_mode,
      by_grading_mode,
      by_subject,
      by_truth_source,
      worst_cases,
    })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// 給 BaselineUploadPage 的下拉選單用:列出可批改的標準答案
// 唯讀 SELECT 正式表(不 INSERT/UPDATE/DELETE),不違反隔離原則
// paper_label 是未來多份 A/B/C 卷功能會加的欄位,目前先回 null 預留 schema
app.get('/api/baseline/available-answer-keys', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('answer_keys')
      .select('id, date, subject, source, parse_status')
      .in('parse_status', ['parsed', 'reviewed'])
      .eq('is_active', true)
      .order('date',    { ascending: false })
      .order('subject', { ascending: true })
    if (error) return res.status(500).json({ error: error.message })
    const items = (data || []).map(row => ({ ...row, paper_label: null }))
    res.json({ answer_keys: items })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// 從 Supabase Storage public URL 抓圖,轉 base64 並做 5MB 防呆
async function fetchImageAsBase64(url) {
  const resp = await fetch(url)
  if (!resp.ok) throw new Error(`fetch image failed: HTTP ${resp.status}`)
  const buf = Buffer.from(await resp.arrayBuffer())
  if (buf.length > 5 * 1024 * 1024) {
    throw new Error(`image too large (${buf.length} bytes > 5MB)`)
  }
  return buf.toString('base64')
}

// 路線 C (2026-05-20):觸發 AI 批改 → status='awaiting_review' 等人類複核
// 流程: 鎖 status → snapshot → 下載 raw → grading → cost → awaiting_review
// 任一步失敗 → status=failed + error_message
//
// (歷史) 在 4bf683b 之前還會跑 callGroundTruthAPI 解析紅筆並 computeDiff,
//       但紅筆解析機制已廢止,改在 detail 頁逐題人工複核(POST /api/baseline/:id/review)
app.post('/api/baseline/:id/run', async (req, res) => {
  const id = req.params.id
  try {
    // 1. SELECT
    const { data: test, error: selErr } = await supabase
      .from('baseline_tests')
      .select('*')
      .eq('id', id)
      .maybeSingle()
    if (selErr) return res.status(500).json({ error: selErr.message })
    if (!test)  return res.status(404).json({ error: 'baseline_test not found' })

    // 2-3. status 守門
    if (test.status === 'completed' || test.status === 'reviewed' || test.status === 'awaiting_review') {
      return res.status(409).json({ error: `此樣本 status=${test.status},不允許重跑批改` })
    }
    if (test.status === 'running') {
      return res.status(409).json({ error: '進行中' })
    }

    // 4. 鎖 status=running、清舊 error_message
    const { error: lockErr } = await supabase
      .from('baseline_tests')
      .update({ status: 'running', error_message: null })
      .eq('id', id)
    if (lockErr) return res.status(500).json({ error: lockErr.message })

    try {
      // Dispatch by blueprint_id (Sprint A §5.3): NOT NULL → v2, NULL → v1
      if (test.blueprint_id) {
        // v2 path: blueprint-anchored grading
        //
        // 5v2. blueprint_snapshot 取/建(對齊 INTERFACE_CONTRACT §4.2)
        //      — 已有 sealed snapshot 就沿用(rerun 公平性);空的才從 blueprints 表載入
        let blueprintSnapshot = test.blueprint_snapshot
        if (!blueprintSnapshot) {
          const { data: bp, error: bpErr } = await supabase
            .from('blueprints')
            .select('blueprint_id, schema_version, metadata, structure')
            .eq('id', test.blueprint_id)
            .maybeSingle()
          if (bpErr) throw new Error(`load blueprint failed: ${bpErr.message}`)
          if (!bp)   throw new Error('blueprint not found')
          blueprintSnapshot = bp
          const { error: snapErr } = await supabase
            .from('baseline_tests')
            .update({ blueprint_snapshot: blueprintSnapshot })
            .eq('id', id)
          if (snapErr) throw new Error(`save blueprint_snapshot failed: ${snapErr.message}`)
        }

        // 6v2. 下載原版照片
        const rawBase64 = await fetchImageAsBase64(test.raw_image_url)

        // 7v2. AI 批改 — 用 sealed 進 snapshot 的 blueprint,確保 rerun 比對的是同一份
        const grading = await callGradingAPIv2(anthropic, rawBase64, 'image/jpeg', blueprintSnapshot)
        let aiResult = grading.parsed
        let aiInTok  = grading.usage?.input_tokens  || 0
        let aiOutTok = grading.usage?.output_tokens || 0

        // 段 3b validation + retry(對齊 PROMPT_V2_DRAFT §4.3)
        // structure_mismatch → 不 retry;其他三 kind(length / pos_id / expected_answer)→ retry 1 次
        let validationError = validateV2Output(aiResult, blueprintSnapshot)
        if (validationError && validationError.kind !== 'structure_mismatch') {
          const retry = await callGradingAPIv2(anthropic, rawBase64, 'image/jpeg', blueprintSnapshot)
          aiResult  = retry.parsed
          aiInTok  += retry.usage?.input_tokens  || 0
          aiOutTok += retry.usage?.output_tokens || 0
          validationError = validateV2Output(aiResult, blueprintSnapshot)
        }

        const aiScore = aiResult?.score ?? null
        {
          // grading_mode='blueprint_anchored' 覆寫上傳時的 v1 marker —
          // 反映實際走的 path,對齊 INTERFACE_CONTRACT §5.3 結果 marker 語意(Sprint B 接手者注意)
          // §4.3 統一規則:無論 validation 過/敗都寫入 ai_result(保留 AI 回應給 Day 3 / Sprint B 複核)
          const { error: aiErr } = await supabase
            .from('baseline_tests')
            .update({
              ai_result: aiResult,
              ai_score:  aiScore,
              ai_run_at: new Date().toISOString(),
              ai_prompt_version: 'v2',
              grading_mode: 'blueprint_anchored',
            })
            .eq('id', id)
          if (aiErr) throw new Error(`save v2 ai_result failed: ${aiErr.message}`)
        }

        // 段 3b 失敗 case:對稱保留 cost(對齊 ai_result 保留語意,§4.3 統一規則)
        // 不動 status,留給 inner catch 翻 'failed';error_message 帶 kind tag 方便 Day 3 分四類
        if (validationError) {
          const totalCostUsd = Number((
            (aiInTok  * SONNET_INPUT_PRICE_PER_MTOK +
             aiOutTok * SONNET_OUTPUT_PRICE_PER_MTOK) / 1_000_000
          ).toFixed(6))
          const { error: costErr } = await supabase
            .from('baseline_tests')
            .update({
              total_input_tokens:  aiInTok,
              total_output_tokens: aiOutTok,
              total_cost_usd:      totalCostUsd,
            })
            .eq('id', id)
          if (costErr) throw new Error(`save v2 cost (on validation fail) failed: ${costErr.message}`)

          const phase = validationError.kind === 'structure_mismatch' ? '(no retry)' : '(after retry)'
          throw new Error(`v2 validation failed ${phase}: [${validationError.kind}] ${validationError.message}`)
        }

        // 8v2. cost + 收尾:跟 v1 同邏輯,回應加 ai_prompt_version 標記
        const totalCostUsd = Number((
          (aiInTok  * SONNET_INPUT_PRICE_PER_MTOK +
           aiOutTok * SONNET_OUTPUT_PRICE_PER_MTOK) / 1_000_000
        ).toFixed(6))

        const { error: doneErr } = await supabase
          .from('baseline_tests')
          .update({
            total_input_tokens:  aiInTok,
            total_output_tokens: aiOutTok,
            total_cost_usd:      totalCostUsd,
            status:              'awaiting_review',
          })
          .eq('id', id)
        if (doneErr) throw new Error(`save v2 final state failed: ${doneErr.message}`)

        return res.json({
          id,
          status: 'awaiting_review',
          ai_prompt_version: 'v2',
          ai_score:           aiScore,
          total_cost_usd:     totalCostUsd,
          total_input_tokens: aiInTok,
          total_output_tokens: aiOutTok,
        })
      }

      // 5. 取/建 snapshot — rerun 時若已有 snapshot 就沿用,凍結確保比對公平
      let snapshot = test.answer_key_snapshot
      if (!snapshot && test.linked_answer_key_id) {
        const { data: ak, error: akErr } = await supabase
          .from('answer_keys')
          .select('id, subject, format, parsed_json')
          .eq('id', test.linked_answer_key_id)
          .maybeSingle()
        if (akErr) throw new Error(`load linked answer_key failed: ${akErr.message}`)
        if (!ak)   throw new Error('linked answer_key not found')
        snapshot = { id: ak.id, subject: ak.subject, format: ak.format, parsed_json: ak.parsed_json }
        const { error: snapErr } = await supabase
          .from('baseline_tests')
          .update({ answer_key_snapshot: snapshot })
          .eq('id', id)
        if (snapErr) throw new Error(`save snapshot failed: ${snapErr.message}`)
      }

      // 6. 下載原版照片(Storage 內一律 JPEG);路線 C 不再下載紅筆照片
      const rawBase64 = await fetchImageAsBase64(test.raw_image_url)

      // 7. AI 批改
      const candidateAnswerKeys = snapshot ? [snapshot] : []
      const grading = await callGradingAPI(anthropic, rawBase64, 'image/jpeg', candidateAnswerKeys)
      const aiResult = grading.parsed
      const aiScore  = aiResult?.score ?? null
      const aiInTok  = grading.usage?.input_tokens  || 0
      const aiOutTok = grading.usage?.output_tokens || 0
      {
        const { error: aiErr } = await supabase
          .from('baseline_tests')
          .update({
            ai_result: aiResult,
            ai_score:  aiScore,
            ai_run_at: new Date().toISOString(),
            ai_prompt_version: 'v1',
          })
          .eq('id', id)
        if (aiErr) throw new Error(`save ai_result failed: ${aiErr.message}`)
      }

      // 8. cost + 收尾:只算 AI 批改的 token,status=awaiting_review 等人類複核
      const totalCostUsd = Number((
        (aiInTok  * SONNET_INPUT_PRICE_PER_MTOK +
         aiOutTok * SONNET_OUTPUT_PRICE_PER_MTOK) / 1_000_000
      ).toFixed(6))

      const { error: doneErr } = await supabase
        .from('baseline_tests')
        .update({
          total_input_tokens:  aiInTok,
          total_output_tokens: aiOutTok,
          total_cost_usd:      totalCostUsd,
          status:              'awaiting_review',
          // is_perfect_match 不寫,留 NULL,等 review API 才算
        })
        .eq('id', id)
      if (doneErr) throw new Error(`save final state failed: ${doneErr.message}`)

      return res.json({
        id,
        status: 'awaiting_review',
        ai_score:           aiScore,
        total_cost_usd:     totalCostUsd,
        total_input_tokens: aiInTok,
        total_output_tokens: aiOutTok,
      })
    } catch (innerErr) {
      console.error('[baseline/run] failed:', innerErr.message)
      await supabase
        .from('baseline_tests')
        .update({ status: 'failed', error_message: innerErr.message })
        .eq('id', id)
      if (!res.headersSent) res.status(500).json({ error: innerErr.message })
    }
  } catch (outerErr) {
    console.error('[baseline/run] outer error:', outerErr.message)
    if (!res.headersSent) res.status(500).json({ error: outerErr.message })
  }
})

// 路線 C (2026-05-20):人類逐題複核
// 動作:驗證 body → 撈樣本 → 算 human_truth_score → UPDATE
// 對已 reviewed 的樣本視為覆蓋更新(允許)
app.post('/api/baseline/:id/review', async (req, res) => {
  const id = req.params.id
  try {
    const { human_review_questions, missed_question_count } = req.body || {}

    // 驗證 human_review_questions
    if (!Array.isArray(human_review_questions) || human_review_questions.length === 0) {
      return res.status(400).json({ error: 'human_review_questions must be a non-empty array' })
    }
    for (const q of human_review_questions) {
      if (q == null || typeof q !== 'object') {
        return res.status(400).json({ error: 'each human_review_questions item must be an object' })
      }
      if (typeof q.q_no !== 'number') {
        return res.status(400).json({ error: 'q_no must be a number' })
      }
      if (q.ai_judgment !== 'correct' && q.ai_judgment !== 'wrong') {
        return res.status(400).json({ error: "ai_judgment must be 'correct' or 'wrong'" })
      }
      if (!['ai_correct', 'ai_wrong', 'uncertain'].includes(q.human_verdict)) {
        return res.status(400).json({ error: "human_verdict must be 'ai_correct' | 'ai_wrong' | 'uncertain'" })
      }
    }

    // 驗證 missed_question_count
    const missed = Number(missed_question_count)
    if (!Number.isInteger(missed) || missed < 0) {
      return res.status(400).json({ error: 'missed_question_count must be a non-negative integer' })
    }

    // 撈樣本確認存在
    const { data: test, error: selErr } = await supabase
      .from('baseline_tests')
      .select('id, status, ai_score')
      .eq('id', id)
      .maybeSingle()
    if (selErr) return res.status(500).json({ error: selErr.message })
    if (!test)  return res.status(404).json({ error: 'baseline_test not found' })

    // 守門:只允許在 awaiting_review / reviewed / completed(舊紅筆)做複核
    if (!['awaiting_review', 'reviewed', 'completed'].includes(test.status)) {
      return res.status(400).json({ error: `此樣本 status=${test.status},尚未完成 AI 批改,無法複核` })
    }

    // 算 human_truth_score
    const human_truth_score = computeHumanTruthScore({
      human_review_questions,
      missed_question_count: missed,
    })

    const is_perfect_match = (human_truth_score !== null
      && test.ai_score !== null
      && human_truth_score === test.ai_score)

    // UPDATE
    const { error: updErr } = await supabase
      .from('baseline_tests')
      .update({
        human_review_questions,
        missed_question_count: missed,
        human_truth_score,
        truth_source: 'human_review',
        human_reviewed_at: new Date().toISOString(),
        status: 'reviewed',
        is_perfect_match,
      })
      .eq('id', id)
    if (updErr) return res.status(500).json({ error: updErr.message })

    res.json({
      id,
      human_truth_score,
      is_perfect_match,
      status: 'reviewed',
      truth_source: 'human_review',
    })
  } catch (e) {
    console.error('[baseline/review] error:', e.message)
    if (!res.headersSent) res.status(500).json({ error: e.message })
  }
})

app.get('/api/baseline/:id', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('baseline_tests')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle()
    if (error) return res.status(500).json({ error: error.message })
    if (!data) return res.status(404).json({ error: 'baseline_test not found' })

    const { data: runs, error: runsErr } = await supabase
      .from('baseline_test_runs')
      .select('*')
      .eq('test_id', req.params.id)
      .order('run_at', { ascending: false })
    if (runsErr) return res.status(500).json({ error: runsErr.message })

    res.json({ test: data, runs: runs || [] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// ═══════════════════════════════════════════════════════════════════════
// Sprint B Day 2 — B1 Pass 1 / Pass 2 (blueprint extraction)
// 對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md v0.5
//
// 設計鎖點(對齊使用者 Day 2 Phase 6 拍板):
//   - 寫 DB 順序:**先 upsert assessment → 再 insert/update blueprint**(FK)
//   - assessments.publisher_total **恆 100**(CHECK 強制);實際 sum 由 validation_status 追
//   - assessments.expected_pages NOT NULL(本卷第 38 回 = 2)
//   - blueprints.assessment_id 是 FK REFERENCES assessments(assessment_id)
//   - 009 已套,絕不重跑
//   - retry 1(validator fail);ai_error(BLUR / NOT_*)不 retry
//   - flag 落 §4.5 row schema 到 JSON 檔(logs/sprint-b-b1-flags-*.json)
//   - run record 落 §4.4 JSONL(logs/sprint-b-b1-runs.jsonl;含 prompt_version + blueprint_id)
//   - 不碰 /api/upload / grading-prompt.js (v1) / homework_status
// ═══════════════════════════════════════════════════════════════════════

const sprintBUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
})

/**
 * Pass 1 / Pass 2 共用 retry-1 框架(對齊 v0.5 §1.4 / §2.4 retry 1)
 * validator fail 重試一次;ai_error 不重試;每次嘗試各寫一筆 run record。
 */
async function runWithRetry({ callApi, validate, passName, promptVersion, blueprintId, model }) {
  const attempts = []
  for (let attemptIdx = 1; attemptIdx <= 2; attemptIdx++) {
    const startedAt = new Date()
    let parsed, usage, apiError = null
    try {
      const r = await callApi()
      parsed = r.parsed
      usage = r.usage
    } catch (err) {
      apiError = err
    }
    const finishedAt = new Date()

    if (apiError) {
      logRunRecord(buildRunRecord({
        passName, promptVersion, blueprintId, attemptIdx,
        startedAt, finishedAt, model,
        usage: usage || {},
        resultStatus: 'api_error',
        validatorFailure: null,
      }))
      attempts.push({ attemptIdx, status: 'api_error', error: apiError.message })
      return { success: false, attempts, error: apiError.message } // api_error 不 retry
    }

    const validation = validate(parsed)
    if (validation === null) {
      const status = attemptIdx === 1 ? 'success' : 'retry_success'
      logRunRecord(buildRunRecord({
        passName, promptVersion, blueprintId, attemptIdx,
        startedAt, finishedAt, model, usage,
        resultStatus: status,
        validatorFailure: null,
      }))
      attempts.push({ attemptIdx, status })
      return { success: true, parsed, usage, attempts }
    }

    const isAiError = validation.kind === 'ai_error'
    // v0.3 spec Phase F: G8 student_paper_mismatch_suspected 不 retry (對齊 §4.3 kind 註 + §7.4 mismatch case)
    // — retry 沒用, AI 仍會 fit pos_id 到實際圖片; 多 retry 一次浪費 NT$3-6
    const isMismatch = validation.kind === 'student_paper_mismatch_suspected'
    const isNoRetry = isAiError || isMismatch
    const finalThisAttempt = isNoRetry || attemptIdx === 2
    logRunRecord(buildRunRecord({
      passName, promptVersion, blueprintId, attemptIdx,
      startedAt, finishedAt, model, usage,
      resultStatus: isAiError ? 'api_error' : 'validator_fail',
      validatorFailure: validation.kind,
    }))
    attempts.push({ attemptIdx, status: isAiError ? 'api_error' : 'validator_fail', validation })

    if (finalThisAttempt) {
      return { success: false, parsed, usage, validation, attempts }
    }
  }
  // unreachable;loop 內已 return
}

// POST /api/sprint-b/blueprints/pass1
// multipart files: page1, page2
// body: assessment_id, blueprint_id, expected_pages, notes?
app.post('/api/sprint-b/blueprints/pass1',
  sprintBUpload.fields([
    { name: 'page1', maxCount: 1 },
    { name: 'page2', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const page1File = req.files?.page1?.[0]
      const page2File = req.files?.page2?.[0]
      if (!page1File || !page2File) {
        return res.status(400).json({ error: 'missing page1 or page2 file' })
      }
      const { assessment_id, blueprint_id, expected_pages, notes } = req.body
      const expectedPagesInt = parseInt(expected_pages, 10)
      if (!assessment_id || !blueprint_id || !expectedPagesInt) {
        return res.status(400).json({ error: 'missing assessment_id / blueprint_id / expected_pages' })
      }
      if (expectedPagesInt < 1 || expectedPagesInt > 4) {
        return res.status(400).json({ error: 'expected_pages 必為 1..4(對齊 009 CHECK)' })
      }

      console.log('[sprint-b/pass1] stitching 2 pages...', { assessment_id, blueprint_id, expectedPagesInt })
      const stitchedRaw = await stitchTwoPagesVertically(page1File.buffer, page2File.buffer)
      const finalBuf = await compressImage(stitchedRaw)
      const imageBase64 = finalBuf.toString('base64')

      console.log('[sprint-b/pass1] calling Pass 1 API...')
      const result = await runWithRetry({
        callApi: () => callPass1API(anthropic, imageBase64, 'image/jpeg'),
        validate: (parsed) => validatePass1Output(parsed),
        passName: 'pass_1_pos_extraction',
        promptVersion: PASS1_PROMPT_VERSION,
        blueprintId: blueprint_id,
        model: PASS1_MODEL_CONFIG.model,
      })

      // v0.7.1 driver fallback — 只在 C1 self_check fail + leaf 完整 + C1c 全結構背書時觸發
      // (對齊 docs/SPRINT_B_B1_PROMPT_DRAFT.md §1.5 v0.7.1)
      let fallbackTriggered = false
      if (!result.success) {
        const isC1SelfCheck = result.validation?.kind === 'self_check_inconsistent'
        const parsedReady = result.parsed?.structure?.big_questions?.length > 0
        const fallbackOk = isC1SelfCheck && parsedReady && hasFullC1cEndorsement(result.parsed)
        if (!fallbackOk) {
          return res.status(500).json({
            ok: false, phase: 'pass1',
            attempts: result.attempts,
            validation: result.validation,
            error: result.error,
          })
        }
        // fallback 觸發:push driver_fallback_self_check flag + 多 log 一筆 fallback_success record
        // 後續 canonicalize / applyC1cFlags / DB / flag store / return 共用 success path
        fallbackTriggered = true
        const detected = result.parsed.phase_1_structure?.detected || {}
        const totals = result.parsed.structure?.totals || {}
        let leafPos = 0, leafSubQ = 0
        for (const bq of result.parsed.structure.big_questions) {
          leafSubQ += (bq.sub_questions || []).length
          for (const sq of (bq.sub_questions || [])) leafPos += (sq.answer_positions || []).length
        }
        console.log(`[sprint-b/pass1] ⚠️ v0.7.1 fallback triggered: C1 self_check fail x${result.attempts.length}, leaf 完整 + C1c 全背書`)

        if (!result.parsed.extraction_notes) result.parsed.extraction_notes = { summary: '', flagged_items: [] }
        if (!Array.isArray(result.parsed.extraction_notes.flagged_items)) result.parsed.extraction_notes.flagged_items = []
        result.parsed.extraction_notes.flagged_items.push({
          scope: 'structure',
          sub_q_id: null,
          pos_id: null,
          reason: 'driver_fallback_self_check',
          detail: `v0.7.1 driver fallback: C1 self_check_inconsistent fail x${result.attempts.length}; ` +
                  `AI detected={bq:${detected.big_questions},sq:${detected.sub_questions},pos:${detected.answer_positions}} vs ` +
                  `totals={bq:${totals.big_questions},sq:${totals.sub_questions},pos:${totals.answer_positions}} vs ` +
                  `leaf={sq:${leafSubQ},pos:${leafPos}}; ` +
                  `canonicalize 後 totals/detected ← leaf; C1c 全結構背書乾淨,result_status=fallback_success。`,
        })

        const fallbackTs = new Date()
        logRunRecord(buildRunRecord({
          passName: 'pass_1_pos_extraction',
          promptVersion: PASS1_PROMPT_VERSION,
          blueprintId: blueprint_id,
          attemptIdx: result.attempts.length + 1,
          startedAt: fallbackTs,
          finishedAt: fallbackTs,
          model: PASS1_MODEL_CONFIG.model,
          usage: result.usage || {},
          resultStatus: 'fallback_success',
          validatorFailure: 'self_check_inconsistent',
        }))
      }

      // v0.6 C1b — 自動 canonicalize totals + detected,加 system flag(FLAG 不 BLOCK)
      const c1bFlag = canonicalizePass1Totals(result.parsed)
      if (c1bFlag) {
        if (!result.parsed.extraction_notes) {
          result.parsed.extraction_notes = { summary: '', flagged_items: [] }
        }
        if (!Array.isArray(result.parsed.extraction_notes.flagged_items)) {
          result.parsed.extraction_notes.flagged_items = []
        }
        result.parsed.extraction_notes.flagged_items.push(c1bFlag)
        console.log('[sprint-b/pass1] C1b canonicalize triggered:', c1bFlag.detail)
      }

      // v0.7 C1c — 用 big_question.scoring 反推 pos/sub_q 比對 leaf;FLAG 不 BLOCK 不 canonicalize
      const c1cFlagCount = applyC1cFlags(result.parsed)
      if (c1cFlagCount > 0) {
        console.log(`[sprint-b/pass1] ⚠️ C1c triggered ${c1cFlagCount} flag(s) — see extraction_notes.flagged_items`)
      }

      // FK 順序:先 upsert assessment,再 insert blueprint
      const { error: aErr } = await supabase
        .from('assessments')
        .upsert({
          assessment_id,
          schema_version: 'sprint-b-v1',
          publisher_total: 100,                // CHECK 強制 = 100
          expected_pages: expectedPagesInt,
          validation_status: 'pending',         // Day 3 人工複核後更新
          metadata: {},
          notes: notes || null,
        }, { onConflict: 'assessment_id' })
      if (aErr) {
        return res.status(500).json({
          ok: false, phase: 'pass1_db_upsert_assessment', error: aErr.message,
          attempts: result.attempts,
        })
      }

      // page_number = null (對齊 v0.5 §4.3「1 row 含 2 page」);
      // 真實 page 在 structure.big_questions[].page_number 內
      const { data: bData, error: bErr } = await supabase
        .from('blueprints')
        .insert({
          blueprint_id,
          schema_version: 'sprint-b-v1',
          assessment_id,                        // FK
          page_number: null,
          structure: result.parsed,             // Pass 1 完整輸出
          metadata: {
            source: 'sprint_b_b1_pass1',
            prompt_version: PASS1_PROMPT_VERSION,
            attempts: result.attempts,
          },
          notes: notes || '(B1 Pass 1; combined 2-page row)',
        })
        .select()
        .single()
      if (bErr) {
        return res.status(500).json({
          ok: false, phase: 'pass1_db_insert_blueprint', error: bErr.message,
          hint: bErr.code === '23505' ? 'blueprint_id 已存在;先 DELETE 或換 ID' : undefined,
          attempts: result.attempts,
        })
      }

      const flags = transformPass1Flags(result.parsed, blueprint_id)
      appendFlagsToFile(flagFilePath(blueprint_id), flags)

      res.json({
        ok: true, phase: 'pass1',
        blueprint: bData,
        flags_count: flags.length,
        attempts: result.attempts,
        usage: result.usage,
        fallback_triggered: fallbackTriggered,  // v0.7.1
        result_status: fallbackTriggered ? 'fallback_success' : undefined,
      })
    } catch (err) {
      console.error('[sprint-b/pass1] error:', err)
      if (!res.headersSent) res.status(500).json({ error: err.message })
    }
  }
)

// POST /api/sprint-b/blueprints/pass2
// multipart files: answer_key
// body: blueprint_id
app.post('/api/sprint-b/blueprints/pass2',
  sprintBUpload.single('answer_key'),
  async (req, res) => {
    try {
      const akFile = req.file
      if (!akFile) return res.status(400).json({ error: 'missing answer_key file' })
      const { blueprint_id } = req.body
      if (!blueprint_id) return res.status(400).json({ error: 'missing blueprint_id' })

      const { data: bp, error: bpErr } = await supabase
        .from('blueprints')
        .select('id, blueprint_id, schema_version, structure, assessment_id, metadata')
        .eq('blueprint_id', blueprint_id)
        .maybeSingle()
      if (bpErr) return res.status(500).json({ error: bpErr.message })
      if (!bp) return res.status(404).json({ error: `blueprint_id="${blueprint_id}" 不存在;先跑 Pass 1` })

      const pass1Structure = bp.structure
      if (!pass1Structure?.structure?.big_questions) {
        return res.status(400).json({
          error: 'blueprint.structure 不是 Pass 1 格式(缺 structure.big_questions);可能未跑 Pass 1 或被覆寫',
        })
      }

      console.log('[sprint-b/pass2] compressing answer key...', { blueprint_id })
      const finalBuf = await compressImage(akFile.buffer)
      const imageBase64 = finalBuf.toString('base64')

      console.log('[sprint-b/pass2] calling Pass 2 API...')
      const result = await runWithRetry({
        callApi: () => callPass2API(anthropic, imageBase64, 'image/jpeg', pass1Structure),
        validate: (parsed) => validatePass2Output(parsed, pass1Structure),
        passName: 'pass_2_expected_extraction',
        promptVersion: PASS2_PROMPT_VERSION,
        blueprintId: blueprint_id,
        model: PASS2_MODEL_CONFIG.model,
      })

      if (!result.success) {
        return res.status(500).json({
          ok: false, phase: 'pass2',
          attempts: result.attempts,
          validation: result.validation,
          error: result.error,
        })
      }

      // v0.6 C7b — 自動 canonicalize covered/missing pos count,加 system flag(FLAG 不 BLOCK)
      const c7bFlag = canonicalizePass2Coverage(result.parsed)
      if (c7bFlag) {
        if (!result.parsed.extraction_notes) {
          result.parsed.extraction_notes = { summary: '', flagged_positions: [] }
        }
        if (!Array.isArray(result.parsed.extraction_notes.flagged_positions)) {
          result.parsed.extraction_notes.flagged_positions = []
        }
        result.parsed.extraction_notes.flagged_positions.push(c7bFlag)
        console.log('[sprint-b/pass2] C7b canonicalize triggered:', c7bFlag.detail)
      }

      const newMetadata = {
        ...(bp.metadata || {}),
        pass2_run: {
          source: 'sprint_b_b1_pass2',
          prompt_version: PASS2_PROMPT_VERSION,
          attempts: result.attempts,
          completed_at: new Date().toISOString(),
        },
      }
      const { data: updData, error: updErr } = await supabase
        .from('blueprints')
        .update({
          structure: result.parsed,           // Pass 2 完整輸出(含 Pass 1 全結構 + expected)
          metadata: newMetadata,
        })
        .eq('blueprint_id', blueprint_id)
        .select()
        .single()
      if (updErr) {
        return res.status(500).json({
          ok: false, phase: 'pass2_db_update_blueprint', error: updErr.message,
          attempts: result.attempts,
        })
      }

      const flags = transformPass2Flags(result.parsed, blueprint_id, pass1Structure)
      appendFlagsToFile(flagFilePath(blueprint_id), flags)

      res.json({
        ok: true, phase: 'pass2',
        blueprint: updData,
        flags_count: flags.length,
        attempts: result.attempts,
        usage: result.usage,
      })
    } catch (err) {
      console.error('[sprint-b/pass2] error:', err)
      if (!res.headersSent) res.status(500).json({ error: err.message })
    }
  }
)

app.use('/api/review', reviewRouter)

const distPath = path.resolve(__dirname, '..', 'dist')
app.use(express.static(distPath))
app.use((req, res, next) => {
  if (req.method !== 'GET') return next()
  if (req.path.startsWith('/api/')) return next()
  res.sendFile(path.join(distPath, 'index.html'), (err) => { if (err) next() })
})

app.listen(PORT, '0.0.0.0', () => {
  console.log('[startup] server running on port', PORT)
})
