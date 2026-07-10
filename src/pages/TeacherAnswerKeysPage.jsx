import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherFetch, clearTeacherToken } from '../lib/teacherAuth'

const STATUS_BADGE = {
  pending:  { label: '解析中',   bg: '#95A5A6' },
  parsed:   { label: '待複核',   bg: '#3498DB' },
  reviewed: { label: '已複核',   bg: '#27AE60' },
  failed:   { label: '解析失敗', bg: '#E74C3C' },
}

const SUBJECTS = ['國語', '數學', '英文', '自然', '社會']
const SOURCES  = ['學校', '安親班']

function todayStr() { return new Date().toISOString().slice(0, 10) }

async function resizeToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = e => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => {
        const MAX = 2000
        let { width: w, height: h } = img
        if (w > MAX || h > MAX) {
          if (w >= h) { h = Math.round(h * MAX / w); w = MAX }
          else        { w = Math.round(w * MAX / h); h = MAX }
        }
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        canvas.getContext('2d').drawImage(img, 0, 0, w, h)
        canvas.toBlob(blob => {
          const r2 = new FileReader()
          r2.onerror = reject
          r2.onload  = e2 => resolve(e2.target.result.split(',')[1])
          r2.readAsDataURL(blob)
        }, 'image/jpeg', 0.85)
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })
}

export default function TeacherAnswerKeysPage() {
  const navigate = useNavigate()

  // ── Upload ──
  const [uploadDate,    setUploadDate]    = useState(todayStr())
  const [uploadSubject, setUploadSubject] = useState('')
  const [uploadSource,  setUploadSource]  = useState('學校')
  const [customSource,  setCustomSource]  = useState('')
  const [fileObj,       setFileObj]       = useState(null)
  const [previewUrl,    setPreviewUrl]    = useState(null)
  const [uploading,     setUploading]     = useState(false)
  const [uploadMsg,     setUploadMsg]     = useState(null) // { ok, text }
  const fileInputRef = useRef(null)

  // ── List ──
  const [filters, setFilters] = useState({ date: todayStr(), subject: '', source: '', include_inactive: false })
  const [keys,        setKeys]        = useState([])
  const [listLoading, setListLoading] = useState(false)
  const [listError,   setListError]   = useState(null)
  const [modalUrl,    setModalUrl]    = useState(null)

  const handle401 = useCallback(() => { navigate('/teacher/login') }, [navigate])

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setListLoading(true)
      setListError(null)
      try {
        const p = new URLSearchParams()
        if (filters.date)             p.set('date', filters.date)
        if (filters.subject)          p.set('subject', filters.subject)
        if (filters.source)           p.set('source', filters.source)
        if (filters.include_inactive) p.set('include_inactive', 'true')
        const res = await teacherFetch(`/api/teacher/answer-keys?${p}`)
        if (cancelled) return
        if (res.status === 401) { handle401(); return }
        const data = await res.json()
        if (!cancelled) setKeys(data.answer_keys || [])
      } catch {
        if (!cancelled) setListError('載入失敗，請重新整理')
      } finally {
        if (!cancelled) setListLoading(false)
      }
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [filters, handle401])

  function handleFileChange(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setFileObj(f)
    setPreviewUrl(URL.createObjectURL(f))
    setUploadMsg(null)
  }

  async function handleUpload(e) {
    e.preventDefault()
    if (!fileObj || !uploadDate || !uploadSubject.trim()) return
    const srcVal = uploadSource === 'custom' ? customSource.trim() : uploadSource
    if (!srcVal) return
    setUploading(true)
    setUploadMsg(null)
    try {
      const image_base64 = await resizeToBase64(fileObj)
      const res = await teacherFetch('/api/teacher/answer-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: uploadDate, subject: uploadSubject.trim(), source: srcVal, image_base64 }),
      })
      if (res.status === 401) { handle401(); return }
      const data = await res.json()
      if (res.ok) {
        const extras = data.warnings?.length ? `（${data.warnings.join('；')}）` : ''
        setUploadMsg({ ok: true, text: `已上傳，解析中${extras}` })
        setFileObj(null)
        setPreviewUrl(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        setFilters(f => ({ ...f }))   // trigger list refresh
      } else {
        setUploadMsg({ ok: false, text: data.error || '上傳失敗' })
      }
    } catch (err) {
      setUploadMsg({ ok: false, text: '網路錯誤：' + err.message })
    } finally {
      setUploading(false)
    }
  }

  const canUpload = !!fileObj && !!uploadDate && !!uploadSubject.trim() &&
                    (uploadSource !== 'custom' || !!customSource.trim())

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>📄 標準答案</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-back" onClick={() => navigate('/teacher')}>← 返回老師看板</button>
          <button className="btn-back" onClick={() => { clearTeacherToken(); navigate('/teacher/login') }}>登出</button>
        </div>
      </div>

      {/* ── 上傳區 ── */}
      <section>
        <h2>📤 上傳標準答案</h2>
        <form onSubmit={handleUpload}>
          <div className="ak-form-row">
            <div className="ak-form-group">
              <label>日期</label>
              <input type="date" value={uploadDate}
                onChange={e => setUploadDate(e.target.value)}
                disabled={uploading} className="ak-input"/>
            </div>
            <div className="ak-form-group">
              <label>科目</label>
              <input list="ak-subject-list" value={uploadSubject}
                onChange={e => setUploadSubject(e.target.value)}
                placeholder="國語、數學…" disabled={uploading} className="ak-input"/>
              <datalist id="ak-subject-list">
                {SUBJECTS.map(s => <option key={s} value={s}/>)}
              </datalist>
            </div>
            <div className="ak-form-group">
              <label>來源</label>
              <select value={uploadSource} onChange={e => setUploadSource(e.target.value)}
                disabled={uploading} className="ak-input">
                {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                <option value="custom">自訂...</option>
              </select>
            </div>
            {uploadSource === 'custom' && (
              <div className="ak-form-group">
                <label>自訂來源</label>
                <input value={customSource} onChange={e => setCustomSource(e.target.value)}
                  placeholder="請輸入來源" disabled={uploading} className="ak-input"/>
              </div>
            )}
          </div>

          <div className="ak-form-row" style={{ alignItems: 'center' }}>
            <div className="ak-form-group">
              <label>圖片</label>
              <input ref={fileInputRef} type="file" accept="image/*" capture="environment"
                onChange={handleFileChange} disabled={uploading}/>
            </div>
            {previewUrl && (
              <img src={previewUrl} alt="預覽" className="ak-preview"
                onClick={() => setModalUrl(previewUrl)}/>
            )}
          </div>

          <button type="submit" className="btn-primary" disabled={uploading || !canUpload}>
            {uploading ? '上傳中…' : '上傳並解析'}
          </button>

          {uploadMsg && (
            <p className={`ak-upload-msg ${uploadMsg.ok ? 'ak-msg-ok' : 'ak-msg-err'}`}>
              {uploadMsg.ok ? '✅ ' : '❌ '}{uploadMsg.text}
            </p>
          )}
        </form>
      </section>

      {/* ── 列表區 ── */}
      <section>
        <h2>📋 已上傳答案卷</h2>

        <div className="ak-filter-row">
          <div className="ak-form-group">
            <label>日期</label>
            <input type="date" value={filters.date}
              onChange={e => setFilters(f => ({ ...f, date: e.target.value }))}
              className="ak-input"/>
          </div>
          <div className="ak-form-group">
            <label>科目</label>
            <input list="ak-subject-list" value={filters.subject} placeholder="全部"
              onChange={e => setFilters(f => ({ ...f, subject: e.target.value }))}
              className="ak-input"/>
          </div>
          <div className="ak-form-group">
            <label>來源</label>
            <select value={filters.source}
              onChange={e => setFilters(f => ({ ...f, source: e.target.value }))}
              className="ak-input">
              <option value="">全部</option>
              {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <label className="ak-check-label">
            <input type="checkbox" checked={filters.include_inactive}
              onChange={e => setFilters(f => ({ ...f, include_inactive: e.target.checked }))}/>
            <span>顯示已停用</span>
          </label>
        </div>

        {listLoading && <p style={{ color: '#888' }}>載入中…</p>}
        {listError   && <p style={{ color: '#E74C3C' }}>{listError}</p>}
        {!listLoading && !listError && (
          <div className="pending-list">
            {keys.length === 0 && (
              <p style={{ padding: '16px', color: '#888' }}>沒有符合條件的答案卷</p>
            )}
            {keys.map(k => {
              const badge = STATUS_BADGE[k.parse_status] || { label: k.parse_status, bg: '#95A5A6' }
              return (
                <div key={k.id} className={`ak-card${!k.is_active ? ' ak-inactive' : ''}`}>
                  <img src={k.raw_image_url} alt="縮圖" className="ak-thumb"
                    onClick={() => setModalUrl(k.raw_image_url)}/>
                  <div className="ak-info">
                    <div className="ak-meta">{k.date} · {k.subject} · {k.source}</div>
                    <div>
                      <span className="ak-badge" style={{ background: badge.bg }}>{badge.label}</span>
                      {!k.is_active && (
                        <span className="ak-badge" style={{ background: '#999' }}>已停用</span>
                      )}
                    </div>
                  </div>
                  <div className="pending-actions">
                    <button onClick={() => navigate(`/teacher/answer-keys/${k.id}`)}>檢視</button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* ── 圖片放大 Modal ── */}
      {modalUrl && (
        <div className="ak-modal-overlay" onClick={() => setModalUrl(null)}>
          <img src={modalUrl} alt="放大圖" className="ak-modal-img"
            onClick={e => e.stopPropagation()}/>
        </div>
      )}
    </div>
  )
}
