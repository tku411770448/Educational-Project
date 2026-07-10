import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { teacherFetch } from '../lib/teacherAuth'

const QUESTION_TYPES = [
  { value: 'fill_blank',      label: '填空' },
  { value: 'short_answer',    label: '簡答' },
  { value: 'multiple_choice', label: '單選' },
  { value: 'circle_correct',  label: '圈選（多選）' },
  { value: 'calculation',     label: '計算' },
  { value: 'matching',        label: '配對' },
]

// 平均配分：n 題分 100 分，餘數塞給最後一題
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

function sumPoints(qs) {
  return qs.reduce((acc, q) => acc + (Number(q.points) || 0), 0)
}

// 切題型時：保留共用欄位、不適用欄位清空、correct_answer 做 string ⇄ array 轉換
// matching 不存 correct_answer key
function convertQuestionType(oldQ, newType) {
  const base = {
    number: oldQ.number ?? '',
    type: newType,
    question_text: oldQ.question_text ?? '',
    points: oldQ.points ?? 0,
    notes: oldQ.notes ?? '',
  }
  const oldAns = oldQ.correct_answer
  const asStr = Array.isArray(oldAns) ? (oldAns[0] ?? '') : (typeof oldAns === 'string' ? oldAns : '')
  const asArr = Array.isArray(oldAns) ? oldAns : (typeof oldAns === 'string' && oldAns ? [oldAns] : [])

  switch (newType) {
    case 'fill_blank':
    case 'short_answer':
      return { ...base, correct_answer: asStr }
    case 'multiple_choice':
      return { ...base, options: Array.isArray(oldQ.options) ? oldQ.options : [], correct_answer: asStr }
    case 'circle_correct':
      return { ...base, options: Array.isArray(oldQ.options) ? oldQ.options : [], correct_answer: asArr }
    case 'calculation':
      return { ...base, correct_answer: asStr, solution_steps: oldQ.solution_steps ?? '' }
    case 'matching':
      return { ...base, pairs: Array.isArray(oldQ.pairs) ? oldQ.pairs : [] }
    default:
      return { ...base, correct_answer: '' }
  }
}

function blankQuestion(number) {
  return { number: String(number), type: 'fill_blank', question_text: '', correct_answer: '', points: 0, notes: '' }
}

// 儲存前清理：依 type 重建每題，丟掉不適用欄位
// （載入時 Claude/舊資料可能帶來垃圾欄位；只有切過題型的題目才會自動乾淨，這裡兜底）
// 注意：correct_answer 不在 options/pairs 內的 mismatch 不在此處理，留給批改 prompt 階段
function sanitizeQuestionsForSave(questions) {
  return questions.map(q => {
    const base = {
      number: q.number,
      type: q.type,
      question_text: q.question_text ?? '',
      points: q.points ?? 0,
      notes: q.notes ?? ''
    }
    switch (q.type) {
      case 'fill_blank':
      case 'short_answer':
        return { ...base, correct_answer: q.correct_answer ?? '' }
      case 'multiple_choice':
        return { ...base, options: q.options ?? [], correct_answer: q.correct_answer ?? '' }
      case 'circle_correct':
        return { ...base, options: q.options ?? [], correct_answer: Array.isArray(q.correct_answer) ? q.correct_answer : [] }
      case 'calculation':
        return { ...base, correct_answer: q.correct_answer ?? '', solution_steps: q.solution_steps ?? '' }
      case 'matching':
        return { ...base, pairs: q.pairs ?? [] }
      default:
        return base
    }
  })
}

export default function TeacherAnswerKeyReviewPage() {
  const navigate = useNavigate()
  const { id } = useParams()

  const [data,        setData]        = useState(null)
  const [parsedJson,  setParsedJson]  = useState(null)
  const [loading,     setLoading]     = useState(true)
  const [loadError,   setLoadError]   = useState(null)
  const [isDirty,     setIsDirty]     = useState(false)
  const [saving,      setSaving]      = useState(false)
  const [reparsing,   setReparsing]   = useState(false)
  const [saveMsg,     setSaveMsg]     = useState(null)
  const [modalUrl,    setModalUrl]    = useState(null)

  const handle401 = useCallback(() => { navigate('/teacher/login') }, [navigate])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const res = await teacherFetch(`/api/teacher/answer-keys/${id}`)
        if (cancelled) return
        if (res.status === 401) { handle401(); return }
        if (res.status === 404) { setLoadError('找不到此標準答案'); return }
        const json = await res.json()
        if (!res.ok) { setLoadError(json.error || '載入失敗'); return }
        setData(json.answer_key)
        setParsedJson(json.answer_key.parsed_json ?? { schema_version: '1.0', metadata: {}, questions: [] })
      } catch (e) {
        if (!cancelled) setLoadError('網路錯誤：' + e.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [id, handle401])

  useEffect(() => {
    function onBeforeUnload(e) {
      if (!isDirty) return
      e.preventDefault()
      e.returnValue = '有未儲存變更'
      return '有未儲存變更'
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [isDirty])

  function mutate(updater) {
    setParsedJson(prev => updater(prev))
    setIsDirty(true)
    setSaveMsg(null)
  }

  function setFormat(newFormat) {
    mutate(p => ({ ...p, metadata: { ...(p?.metadata ?? {}), format: newFormat } }))
  }

  function updateQuestion(idx, patch) {
    mutate(p => {
      const qs = [...(p?.questions ?? [])]
      qs[idx] = { ...qs[idx], ...patch }
      return { ...p, questions: qs }
    })
  }

  function changeType(idx, newType) {
    mutate(p => {
      const qs = [...(p?.questions ?? [])]
      qs[idx] = convertQuestionType(qs[idx], newType)
      return { ...p, questions: qs }
    })
  }

  function addQuestion() {
    mutate(p => {
      const qs = [...(p?.questions ?? [])]
      qs.push(blankQuestion(qs.length + 1))
      return { ...p, questions: qs }
    })
  }

  function removeQuestion(idx) {
    if (!confirm('確定刪除此題？')) return
    mutate(p => {
      const qs = [...(p?.questions ?? [])]
      qs.splice(idx, 1)
      return { ...p, questions: qs }
    })
  }

  function moveQuestion(idx, delta) {
    mutate(p => {
      const qs = [...(p?.questions ?? [])]
      const target = idx + delta
      if (target < 0 || target >= qs.length) return p
      ;[qs[idx], qs[target]] = [qs[target], qs[idx]]
      return { ...p, questions: qs }
    })
  }

  function resetPointsEvenly() {
    if (!confirm('會覆蓋目前的配分數值，繼續嗎？')) return
    mutate(p => ({ ...p, questions: autoAssignPoints(p?.questions ?? []) }))
  }

  async function handleSave() {
    const qs = parsedJson?.questions ?? []
    const total = sumPoints(qs)
    if (total !== 100) {
      if (!confirm(`目前配分加總 ${total}，不是 100，仍要儲存嗎？`)) return
    }
    setSaving(true)
    setSaveMsg(null)
    try {
      const cleanQuestions = sanitizeQuestionsForSave(parsedJson.questions ?? [])
      const cleanParsedJson = { ...parsedJson, questions: cleanQuestions }
      const res = await teacherFetch(`/api/teacher/answer-keys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parsed_json: cleanParsedJson, mark_reviewed: true }),
      })
      if (res.status === 401) { handle401(); return }
      const json = await res.json()
      if (!res.ok) {
        setSaveMsg({ ok: false, text: json.error || '儲存失敗' })
      } else {
        setIsDirty(false)
        setSaveMsg({ ok: true, text: '複核已儲存' })
        setData(d => d ? { ...d, parse_status: json.status } : d)
      }
    } catch (e) {
      setSaveMsg({ ok: false, text: '網路錯誤：' + e.message })
    } finally {
      setSaving(false)
    }
  }

  async function handleReparse() {
    if (!confirm('重新解析會清除目前的複核內容，繼續嗎？')) return
    setReparsing(true)
    setSaveMsg(null)
    try {
      const res = await teacherFetch(`/api/teacher/answer-keys/${id}/reparse`, {
        method: 'POST',
      })
      if (res.status === 401) { handle401(); return }
      const json = await res.json()
      if (!res.ok) {
        setSaveMsg({ ok: false, text: json.error || '重新解析失敗' })
      } else {
        setIsDirty(false)
        navigate('/teacher/answer-keys')
      }
    } catch (e) {
      setSaveMsg({ ok: false, text: '網路錯誤：' + e.message })
    } finally {
      setReparsing(false)
    }
  }

  if (loading) return <div className="page teacher-page"><p>載入中…</p></div>
  if (loadError) return (
    <div className="page teacher-page">
      <button className="btn-back" onClick={() => navigate('/teacher/answer-keys')}>← 返回列表</button>
      <p className="ak-upload-msg ak-msg-err">❌ {loadError}</p>
    </div>
  )

  const qs = parsedJson?.questions ?? []
  const total = sumPoints(qs)
  const format = parsedJson?.metadata?.format ?? data?.format ?? ''

  return (
    <div className="page teacher-page akr-page">
      <div className="akr-header">
        <button className="btn-back" onClick={() => navigate('/teacher/answer-keys')}>← 返回</button>
        <h1>標準答案複核 - {data.date} {data.subject}・{data.source}</h1>
      </div>

      <div className="akr-status-bar">
        <span className={total === 100 ? 'akr-total-ok' : 'akr-total-bad'}>
          總配分: {total}/100 {total === 100 ? '✓' : `⚠ 差 ${100 - total} 分`}
        </span>
        <div className="akr-actions">
          <button className="btn-primary" onClick={handleSave} disabled={saving || reparsing}>
            {saving ? '儲存中…' : '儲存複核'}
          </button>
          <button className="akr-btn-warn" onClick={handleReparse} disabled={saving || reparsing}>
            {reparsing ? '處理中…' : '重新解析'}
          </button>
        </div>
      </div>

      {saveMsg && (
        <p className={`ak-upload-msg ${saveMsg.ok ? 'ak-msg-ok' : 'ak-msg-err'}`}>
          {saveMsg.ok ? '✅ ' : '❌ '}{saveMsg.text}
        </p>
      )}

      <div className="akr-format-toggle">
        <span className="akr-label">作答格式：</span>
        <button
          className={format === 'with_questions' ? 'akr-toggle-on' : 'akr-toggle-off'}
          onClick={() => setFormat('with_questions')}>含題目</button>
        <button
          className={format === 'answers_only' ? 'akr-toggle-on' : 'akr-toggle-off'}
          onClick={() => setFormat('answers_only')}>只有答案</button>
      </div>

      <div className="akr-layout">
        <div className="akr-image-col">
          <img src={data.raw_image_url} alt="標準答案原圖" className="akr-image"
            onClick={() => setModalUrl(data.raw_image_url)}/>
        </div>
        <div className="akr-questions-col">
          {qs.length === 0 && <p style={{ color: '#888' }}>沒有題目，可點下方「新增題目」</p>}
          {qs.map((q, idx) => (
            <QuestionCard
              key={idx}
              q={q}
              idx={idx}
              total={qs.length}
              onPatch={(patch) => updateQuestion(idx, patch)}
              onTypeChange={(t) => changeType(idx, t)}
              onRemove={() => removeQuestion(idx)}
              onMove={(delta) => moveQuestion(idx, delta)}
            />
          ))}
          <div className="akr-question-actions">
            <button className="akr-btn-ghost" onClick={addQuestion}>+ 新增題目</button>
            <button className="akr-btn-ghost" onClick={resetPointsEvenly}>重新平均配分</button>
          </div>
        </div>
      </div>

      {modalUrl && (
        <div className="ak-modal-overlay" onClick={() => setModalUrl(null)}>
          <img src={modalUrl} alt="放大圖" className="ak-modal-img"
            onClick={e => e.stopPropagation()}/>
        </div>
      )}
    </div>
  )
}

function QuestionCard({ q, idx, total, onPatch, onTypeChange, onRemove, onMove }) {
  return (
    <div className="akr-question-card">
      <div className="akr-q-header">
        <div className="ak-form-group">
          <label>題號</label>
          <input className="ak-input" style={{ width: 70 }} value={q.number ?? ''}
            onChange={e => onPatch({ number: e.target.value })}/>
        </div>
        <div className="ak-form-group">
          <label>題型</label>
          <select className="ak-input" value={q.type ?? 'fill_blank'}
            onChange={e => onTypeChange(e.target.value)}>
            {QUESTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="ak-form-group">
          <label>配分</label>
          <input type="number" className="ak-input" style={{ width: 80 }}
            value={q.points ?? 0}
            onChange={e => onPatch({ points: Number(e.target.value) || 0 })}/>
        </div>
        <div className="akr-q-actions">
          <button className="akr-btn-ghost" onClick={() => onMove(-1)} disabled={idx === 0}>↑</button>
          <button className="akr-btn-ghost" onClick={() => onMove(1)} disabled={idx === total - 1}>↓</button>
          <button className="akr-btn-danger" onClick={onRemove}>刪除</button>
        </div>
      </div>

      <QuestionBody q={q} onPatch={onPatch}/>

      <div className="ak-form-group" style={{ marginTop: 8 }}>
        <label>備註</label>
        <textarea className="ak-input" rows={2} value={q.notes ?? ''}
          onChange={e => onPatch({ notes: e.target.value })}/>
      </div>
    </div>
  )
}

function QuestionBody({ q, onPatch }) {
  switch (q.type) {
    case 'fill_blank':
    case 'short_answer':
      return (
        <>
          <Field label="題目文字">
            <textarea className="ak-input" rows={2} value={q.question_text ?? ''}
              onChange={e => onPatch({ question_text: e.target.value })}/>
          </Field>
          <Field label="正確答案">
            <input className="ak-input" value={q.correct_answer ?? ''}
              onChange={e => onPatch({ correct_answer: e.target.value })}/>
          </Field>
        </>
      )

    case 'multiple_choice': {
      const options = q.options ?? []
      return (
        <>
          <Field label="題目文字">
            <textarea className="ak-input" rows={2} value={q.question_text ?? ''}
              onChange={e => onPatch({ question_text: e.target.value })}/>
          </Field>
          <Field label="選項">
            <div className="akr-options">
              {options.map((opt, i) => (
                <div key={i} className="akr-option-row">
                  <input className="ak-input" value={opt}
                    onChange={e => {
                      const next = [...options]
                      next[i] = e.target.value
                      onPatch({ options: next })
                    }}/>
                  <button className="akr-btn-danger" onClick={() => {
                    onPatch({ options: options.filter((_, j) => j !== i) })
                  }}>刪除</button>
                </div>
              ))}
              <button className="akr-btn-ghost" onClick={() => onPatch({ options: [...options, ''] })}>+ 新增選項</button>
            </div>
          </Field>
          <Field label="正確答案">
            <select className="ak-input" value={q.correct_answer ?? ''}
              onChange={e => onPatch({ correct_answer: e.target.value })}>
              <option value="">— 選一個 —</option>
              {options.map((opt, i) => <option key={i} value={opt}>{opt || `(選項 ${i + 1})`}</option>)}
            </select>
          </Field>
        </>
      )
    }

    case 'circle_correct': {
      const options = q.options ?? []
      const answers = Array.isArray(q.correct_answer) ? q.correct_answer : []
      return (
        <>
          <Field label="題目文字">
            <textarea className="ak-input" rows={2} value={q.question_text ?? ''}
              onChange={e => onPatch({ question_text: e.target.value })}/>
          </Field>
          <Field label="選項">
            <div className="akr-options">
              {options.map((opt, i) => (
                <div key={i} className="akr-option-row">
                  <input className="ak-input" value={opt}
                    onChange={e => {
                      const next = [...options]
                      next[i] = e.target.value
                      onPatch({ options: next })
                    }}/>
                  <button className="akr-btn-danger" onClick={() => {
                    onPatch({
                      options: options.filter((_, j) => j !== i),
                      correct_answer: answers.filter(a => a !== opt),
                    })
                  }}>刪除</button>
                </div>
              ))}
              <button className="akr-btn-ghost" onClick={() => onPatch({ options: [...options, ''] })}>+ 新增選項</button>
            </div>
          </Field>
          <Field label="正確答案（可複選）">
            <div className="akr-options">
              {options.map((opt, i) => (
                <label key={i} className="akr-check-row">
                  <input type="checkbox" checked={answers.includes(opt)}
                    onChange={e => {
                      const next = e.target.checked
                        ? [...answers, opt]
                        : answers.filter(a => a !== opt)
                      onPatch({ correct_answer: next })
                    }}/>
                  <span>{opt || `(選項 ${i + 1})`}</span>
                </label>
              ))}
            </div>
          </Field>
        </>
      )
    }

    case 'calculation':
      return (
        <>
          <Field label="題目文字">
            <textarea className="ak-input" rows={2} value={q.question_text ?? ''}
              onChange={e => onPatch({ question_text: e.target.value })}/>
          </Field>
          <Field label="正確答案">
            <input className="ak-input" value={q.correct_answer ?? ''}
              onChange={e => onPatch({ correct_answer: e.target.value })}/>
          </Field>
          <Field label="解題步驟">
            <textarea className="ak-input" rows={3} value={q.solution_steps ?? ''}
              onChange={e => onPatch({ solution_steps: e.target.value })}/>
          </Field>
        </>
      )

    case 'matching': {
      const pairs = q.pairs ?? []
      return (
        <>
          <Field label="題目文字">
            <textarea className="ak-input" rows={2} value={q.question_text ?? ''}
              onChange={e => onPatch({ question_text: e.target.value })}/>
          </Field>
          <Field label="配對">
            <div className="akr-options">
              {pairs.map((pair, i) => (
                <div key={i} className="akr-pair-row">
                  <input className="ak-input" placeholder="左" value={pair?.left ?? ''}
                    onChange={e => {
                      const next = [...pairs]
                      next[i] = { ...next[i], left: e.target.value }
                      onPatch({ pairs: next })
                    }}/>
                  <span>↔</span>
                  <input className="ak-input" placeholder="右" value={pair?.right ?? ''}
                    onChange={e => {
                      const next = [...pairs]
                      next[i] = { ...next[i], right: e.target.value }
                      onPatch({ pairs: next })
                    }}/>
                  <button className="akr-btn-danger" onClick={() => {
                    onPatch({ pairs: pairs.filter((_, j) => j !== i) })
                  }}>刪除</button>
                </div>
              ))}
              <button className="akr-btn-ghost" onClick={() => onPatch({ pairs: [...pairs, { left: '', right: '' }] })}>+ 新增配對</button>
            </div>
          </Field>
        </>
      )
    }

    default:
      return <p className="ak-msg-err">未知題型：{q.type}</p>
  }
}

function Field({ label, children }) {
  return (
    <div className="ak-form-group" style={{ marginBottom: 10 }}>
      <label>{label}</label>
      {children}
    </div>
  )
}
