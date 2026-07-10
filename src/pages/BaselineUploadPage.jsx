import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { clearTeacherToken } from '../lib/teacherAuth'

const SUBJECTS = ['國語', '數學', '英文', '自然', '社會']

const GRADING_MODES = [
  { value: 'with_questions', label: '含題目掃描' },
  { value: 'answers_only',   label: '僅答案區'   },
  { value: 'no_answer_key',  label: '無標準答案' },
]

// 對應 migration 004 註解內的 failure_mode_tags 集合
const FAILURE_MODES = [
  { value: 'remainder',      label: '餘數' },
  { value: 'unit',           label: '單位' },
  { value: 'parenthesis',    label: '括號' },
  { value: 'example',        label: '範例題' },
  { value: 'unit_in_answer', label: '答案需含單位' },
  { value: 'normal',         label: '一般' },
]

function formatAnswerKeyOption(k) {
  // paper_label 預留欄位,目前 server 一律回 null
  const paper = k.paper_label ? ` (${k.paper_label})` : ''
  return `${k.date} · ${k.subject} · ${k.source}${paper}`
}

export default function BaselineUploadPage() {
  const navigate = useNavigate()

  const [sampleLabel,        setSampleLabel]        = useState('')
  const [grade,              setGrade]              = useState('')
  const [subject,            setSubject]            = useState('')
  const [failureModes,       setFailureModes]       = useState([])
  const [gradingMode,        setGradingMode]        = useState('with_questions')
  const [linkedAnswerKeyId,  setLinkedAnswerKeyId]  = useState('')
  const [notes,              setNotes]              = useState('')

  const [rawImage,    setRawImage]    = useState(null)
  const [markedImage, setMarkedImage] = useState(null)
  const [rawPreview,    setRawPreview]    = useState(null)
  const [markedPreview, setMarkedPreview] = useState(null)
  const rawInputRef    = useRef(null)
  const markedInputRef = useRef(null)

  const [availableKeys, setAvailableKeys] = useState([])
  const [keysLoading,   setKeysLoading]   = useState(true)
  const [keysError,     setKeysError]     = useState(null)

  const [submitting,  setSubmitting]  = useState(false)
  const [submitMsg,   setSubmitMsg]   = useState(null)  // { ok, text }

  useEffect(() => {
    let cancelled = false
    fetch('/api/baseline/available-answer-keys')
      .then(r => r.json().then(d => ({ ok: r.ok, data: d })))
      .then(({ ok, data }) => {
        if (cancelled) return
        if (!ok) { setKeysError(data.error || '載入失敗'); return }
        setAvailableKeys(data.answer_keys || [])
      })
      .catch(err => { if (!cancelled) setKeysError(err.message) })
      .finally(() => { if (!cancelled) setKeysLoading(false) })
    return () => { cancelled = true }
  }, [])

  function handleGradingModeChange(e) {
    const v = e.target.value
    setGradingMode(v)
    // 切到無標準答案時把連結清掉,避免送出殘留值
    if (v === 'no_answer_key') setLinkedAnswerKeyId('')
  }

  function handleRawChange(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (rawPreview) URL.revokeObjectURL(rawPreview)
    setRawImage(f)
    setRawPreview(URL.createObjectURL(f))
    setSubmitMsg(null)
  }
  function handleMarkedChange(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (markedPreview) URL.revokeObjectURL(markedPreview)
    setMarkedImage(f)
    setMarkedPreview(URL.createObjectURL(f))
    setSubmitMsg(null)
  }
  function toggleFailureMode(v) {
    setFailureModes(prev =>
      prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v]
    )
  }

  function resetForm() {
    setSampleLabel(''); setGrade(''); setSubject('')
    setFailureModes([]); setGradingMode('with_questions')
    setLinkedAnswerKeyId(''); setNotes('')
    if (rawPreview)    URL.revokeObjectURL(rawPreview)
    if (markedPreview) URL.revokeObjectURL(markedPreview)
    setRawImage(null); setMarkedImage(null)
    setRawPreview(null); setMarkedPreview(null)
    if (rawInputRef.current)    rawInputRef.current.value = ''
    if (markedInputRef.current) markedInputRef.current.value = ''
  }

  const linkedRequired = gradingMode !== 'no_answer_key'
  const linkedDisabled = gradingMode === 'no_answer_key'

  // 路線 C (2026-05-20):markedImage 不再必填,新樣本只需 raw
  const canSubmit =
    !!subject.trim() &&
    !!rawImage &&
    (!linkedRequired || !!linkedAnswerKeyId)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    setSubmitMsg(null)
    try {
      const fd = new FormData()
      fd.append('raw_image',    rawImage)
      if (markedImage) fd.append('marked_image', markedImage)
      if (sampleLabel.trim()) fd.append('sample_label', sampleLabel.trim())
      if (grade)              fd.append('grade', String(grade))
      fd.append('subject',      subject.trim())
      fd.append('grading_mode', gradingMode)
      if (notes.trim())       fd.append('notes', notes.trim())
      if (linkedAnswerKeyId)  fd.append('linked_answer_key_id', linkedAnswerKeyId)
      // server 預期 JSON-encoded array string
      fd.append('failure_mode_tags', JSON.stringify(failureModes))

      const res  = await fetch('/api/baseline/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (res.ok) {
        navigate(`/teacher/baseline/${data.id}`)
        return
      } else {
        setSubmitMsg({ ok: false, text: data.error || '上傳失敗' })
      }
    } catch (err) {
      setSubmitMsg({ ok: false, text: '網路錯誤:' + err.message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>🧪 Baseline 測試樣本上傳</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-back" onClick={() => navigate('/teacher')}>← 返回老師看板</button>
          <button className="btn-back" onClick={() => { clearTeacherToken(); navigate('/teacher/login') }}>登出</button>
        </div>
      </div>

      <section>
        <p style={{ color: '#666', fontSize: '0.9rem', marginTop: 0 }}>
          上傳「原版作業」+「紅筆改過版」配對樣本,作為 AI 批改準確度的測試素材。
          標準答案不在此處上傳,而是從正式系統已建立的答案卷中挑選連結。
        </p>

        <form onSubmit={handleSubmit}>
          {/* ── 基本資訊 ── */}
          <div className="ak-form-row">
            <div className="ak-form-group">
              <label>樣本編號 / 備註</label>
              <input value={sampleLabel} onChange={e => setSampleLabel(e.target.value)}
                placeholder="例:三年級數學-餘數題-A" disabled={submitting} className="ak-input"/>
            </div>
            <div className="ak-form-group">
              <label>年級</label>
              <select value={grade} onChange={e => setGrade(e.target.value)}
                disabled={submitting} className="ak-input">
                <option value="">(未指定)</option>
                {[1,2,3,4,5,6].map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="ak-form-group">
              <label>科目 *</label>
              <input list="bl-subject-list" value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="國語、數學…" disabled={submitting} className="ak-input" required/>
              <datalist id="bl-subject-list">
                {SUBJECTS.map(s => <option key={s} value={s}/>)}
              </datalist>
            </div>
          </div>

          {/* ── Failure mode tags ── */}
          <div className="ak-form-group" style={{ marginTop: '0.75rem' }}>
            <label>失敗類型標籤(可複選)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              {FAILURE_MODES.map(fm => (
                <label key={fm.value} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.9rem' }}>
                  <input type="checkbox" checked={failureModes.includes(fm.value)}
                    onChange={() => toggleFailureMode(fm.value)}
                    disabled={submitting}/>
                  <span>{fm.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* ── 批改模式 + 連結答案卷 ── */}
          <div className="ak-form-row" style={{ marginTop: '0.75rem' }}>
            <div className="ak-form-group">
              <label>批改模式 *</label>
              <select value={gradingMode} onChange={handleGradingModeChange}
                disabled={submitting} className="ak-input">
                {GRADING_MODES.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div className="ak-form-group" style={{ flex: 2 }}>
              <label>
                對應的標準答案
                {linkedRequired && ' *'}
                {linkedDisabled && '(無標準答案模式,不需選)'}
              </label>
              <select value={linkedAnswerKeyId}
                onChange={e => setLinkedAnswerKeyId(e.target.value)}
                disabled={submitting || linkedDisabled || keysLoading}
                required={linkedRequired}
                className="ak-input">
                <option value="">
                  {keysLoading ? '載入中…' : '— 請選擇 —'}
                </option>
                {availableKeys.map(k => (
                  <option key={k.id} value={k.id}>{formatAnswerKeyOption(k)}</option>
                ))}
              </select>
              {keysError && (
                <span style={{ color: '#E74C3C', fontSize: '0.8rem' }}>載入答案卷失敗:{keysError}</span>
              )}
              {!keysLoading && !keysError && availableKeys.length === 0 && (
                <span style={{ color: '#888', fontSize: '0.8rem' }}>
                  目前沒有已解析的答案卷,請先到「標準答案」頁建立。
                </span>
              )}
            </div>
          </div>

          {/* ── 兩張照片 ── */}
          <div className="ak-form-row" style={{ marginTop: '0.75rem', alignItems: 'flex-start' }}>
            <div className="ak-form-group">
              <label>原版作業照片 *</label>
              <input ref={rawInputRef} type="file" accept="image/*" capture="environment"
                onChange={handleRawChange} disabled={submitting}/>
              {rawPreview && <img src={rawPreview} alt="原版預覽" className="ak-preview"/>}
            </div>
            <div className="ak-form-group">
              <label>紅筆改過照片(可選)</label>
              <input ref={markedInputRef} type="file" accept="image/*" capture="environment"
                onChange={handleMarkedChange} disabled={submitting}/>
              <span style={{ fontSize: '0.78rem', color: '#888' }}>
                2026-05-20 起新樣本不需要紅筆照片,只需上傳原版作業即可。AI 批改後將在詳情頁逐題人工複核。
              </span>
              {markedPreview && <img src={markedPreview} alt="紅筆預覽" className="ak-preview"/>}
            </div>
          </div>

          {/* ── 備註 ── */}
          <div className="ak-form-group" style={{ marginTop: '0.75rem' }}>
            <label>備註</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)}
              disabled={submitting} className="ak-input" rows={2}
              placeholder="任何想留給自己看的說明"/>
          </div>

          <button type="submit" className="btn-primary"
            disabled={submitting || !canSubmit}
            style={{ marginTop: '1rem' }}>
            {submitting ? '上傳中…' : '建立 baseline 樣本'}
          </button>

          {submitMsg && (
            <p className={`ak-upload-msg ${submitMsg.ok ? 'ak-msg-ok' : 'ak-msg-err'}`}>
              {submitMsg.ok ? '✅ ' : '❌ '}{submitMsg.text}
            </p>
          )}
        </form>
      </section>
    </div>
  )
}
