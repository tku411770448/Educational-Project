import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

const TAG_COLORS = {
  remainder:      '#8B5CF6',
  unit:           '#3B82F6',
  parenthesis:    '#10B981',
  example:        '#F59E0B',
  unit_in_answer: '#EF4444',
  normal:         '#9CA3AF',
}
const FAILURE_MODE_LABELS = {
  remainder: '餘數', unit: '單位', parenthesis: '括號',
  example: '範例題', unit_in_answer: '答案需含單位', normal: '一般',
}
const STATUS_META = {
  uploaded:        { label: '待執行',     bg: '#E5E7EB', fg: '#374151' },
  running:         { label: '批改中',     bg: '#DBEAFE', fg: '#1D4ED8' },
  awaiting_review: { label: '待複核',     bg: '#FEF3C7', fg: '#92400E' },
  reviewed:        { label: '已複核',     bg: '#D1FAE5', fg: '#065F46' },
  completed:       { label: '已完成(舊)', bg: '#E5E7EB', fg: '#6B7280' },
  failed:          { label: '失敗',       bg: '#FEE2E2', fg: '#991B1B' },
}
const TRUTH_SOURCE_LABELS = {
  redpen: '紅筆解析(歷史)',
  human_review: '人類複核',
}

function PhotoCard({ label, url, onOpen }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: '0.8rem', color: '#666', fontWeight: 600, marginBottom: 6 }}>{label}</div>
      {url ? (
        <img src={url} alt={label}
          style={{ width: '100%', maxHeight: 380, objectFit: 'contain', borderRadius: 8, border: '2px solid #E5E7EB', cursor: 'zoom-in', display: 'block' }}
          onClick={() => onOpen({ url, alt: label })} />
      ) : (
        <div style={{ width: '100%', height: 180, background: '#F3F4F6', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF' }}>
          無圖片
        </div>
      )}
    </div>
  )
}

// 從 ai_result.questions[i] 推導每題:q_no、AI 看到的學生答案、AI 判定 (correct|wrong)
// 欄位 fallback 來自 baseline-diff.js 的 self-test:題號可能叫 number,正誤可能用 is_correct / points_earned / score
function extractAiQuestions(aiResult) {
  const qs = aiResult?.questions ?? aiResult?.result?.questions ?? []
  return qs.map((q, i) => {
    const q_no = typeof q.q_no === 'number' ? q.q_no
              : (q.number != null ? Number(q.number) : i + 1)
    const isCorrect = q.is_correct || (q.points_earned ?? 0) > 0 || (q.score ?? 0) > 0
    return {
      q_no: Number.isFinite(q_no) ? q_no : i + 1,
      student_answer: q.student_answer ?? '—',
      ai_judgment: isCorrect ? 'correct' : 'wrong',
    }
  })
}

export default function BaselineDetailPage() {
  const { id }     = useParams()
  const navigate   = useNavigate()
  const [test,     setTest]     = useState(null)
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState(null)
  const [modalImg, setModalImg] = useState(null)
  const [running,  setRunning]  = useState(false)  // 觸發 run 的 button busy state

  // 複核 UI state
  const [verdicts, setVerdicts]   = useState({})  // { [q_no]: 'ai_correct'|'ai_wrong'|'uncertain' }
  const [notes,    setNotes]      = useState({})  // { [q_no]: string }
  const [missed,   setMissed]     = useState(0)
  const [saving,   setSaving]     = useState(false)
  const [saveMsg,  setSaveMsg]    = useState(null) // { ok, text }

  const fetchTest = useCallback(async () => {
    try {
      const res  = await fetch(`/api/baseline/${id}`)
      const data = await res.json()
      if (!res.ok) { setError(data.error || '載入失敗'); return }
      setTest(data.test)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { fetchTest() }, [fetchTest])

  // polling: running 時 3 秒拉一次,直到 awaiting_review/reviewed/failed/completed
  useEffect(() => {
    if (!test || test.status !== 'running') return
    const timer = setInterval(fetchTest, 3000)
    return () => clearInterval(timer)
  }, [test?.status, fetchTest])

  // 從 ai_result 抽出題目;若 server 回傳 human_review_questions 預填 verdicts/notes
  const aiQuestions = useMemo(() => extractAiQuestions(test?.ai_result), [test?.ai_result])

  useEffect(() => {
    if (!test) return
    const existing = test.human_review_questions
    if (Array.isArray(existing) && existing.length > 0) {
      const v = {}, n = {}
      for (const q of existing) {
        if (typeof q.q_no === 'number') {
          v[q.q_no] = q.human_verdict
          if (q.note) n[q.q_no] = q.note
        }
      }
      setVerdicts(v)
      setNotes(n)
    }
    if (test.missed_question_count != null) {
      setMissed(Number(test.missed_question_count) || 0)
    }
  }, [test?.id, test?.human_review_questions, test?.missed_question_count])

  async function handleRun() {
    setRunning(true)
    try {
      const res = await fetch(`/api/baseline/${id}/run`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || '執行失敗')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setRunning(false)
      // 立刻拉一次,讓 status 變 running 觸發 polling
      fetchTest()
    }
  }

  async function handleSaveReview() {
    // 收集 review body
    const human_review_questions = aiQuestions.map(q => ({
      q_no: q.q_no,
      ai_judgment: q.ai_judgment,
      human_verdict: verdicts[q.q_no],
      note: notes[q.q_no] || null,
    }))
    setSaving(true)
    setSaveMsg(null)
    try {
      const res = await fetch(`/api/baseline/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          human_review_questions,
          missed_question_count: Number(missed) || 0,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setSaveMsg({
          ok: true,
          text: `真實分數 ${data.human_truth_score} / AI 分數 ${test.ai_score} / 完全相符:${data.is_perfect_match ? '✅' : '❌'}`,
        })
        fetchTest()
      } else {
        setSaveMsg({ ok: false, text: data.error || '儲存失敗' })
      }
    } catch (e) {
      setSaveMsg({ ok: false, text: e.message })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="page teacher-page"><p style={{ padding: 20 }}>載入中…</p></div>

  if (error) return (
    <div className="page teacher-page">
      <p style={{ color: '#E74C3C' }}>錯誤:{error}</p>
      <button className="btn-back" onClick={() => navigate('/teacher/baseline/list')}>← 回列表</button>
    </div>
  )

  if (!test) return null

  const sm = STATUS_META[test.status] || STATUS_META.uploaded
  const showReviewUI = ['awaiting_review', 'reviewed', 'completed'].includes(test.status)
  const allVerdictsSet = aiQuestions.length > 0 && aiQuestions.every(q => !!verdicts[q.q_no])

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>🔍 Baseline 詳情</h1>
        <button className="btn-back" onClick={() => navigate('/teacher/baseline/list')}>← 回列表</button>
      </div>

      {/* Metadata */}
      <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 10, padding: '12px 16px', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
          <strong style={{ fontSize: '1rem' }}>{test.sample_label || `#${test.id.slice(0, 8)}`}</strong>
          <span style={{ background: sm.bg, color: sm.fg, borderRadius: 99, padding: '2px 10px', fontSize: '0.8rem', fontWeight: 700 }}>
            {sm.label}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: '0.85rem', color: '#555' }}>
          <span>年級:{test.grade || '—'}</span>
          <span>科目:{test.subject}</span>
          <span>批改模式:{test.grading_mode}</span>
          <span>真實資料來源:{TRUTH_SOURCE_LABELS[test.truth_source] || '—'}</span>
          {test.total_cost_usd != null && (
            <span>費用:${Number(test.total_cost_usd).toFixed(4)} USD</span>
          )}
        </div>
        {test.failure_mode_tags?.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {test.failure_mode_tags.map(t => (
              <span key={t} className="ak-badge" style={{ background: TAG_COLORS[t] || '#9CA3AF', marginRight: 4 }}>
                {FAILURE_MODE_LABELS[t] || t}
              </span>
            ))}
          </div>
        )}
        {test.notes && (
          <div style={{ marginTop: 6, fontSize: '0.85rem', color: '#666' }}>備註:{test.notes}</div>
        )}
      </div>

      {/* 舊紅筆樣本警告 */}
      {test.truth_source === 'redpen' && (
        <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 10, padding: '12px 16px', marginBottom: 16, color: '#92400E' }}>
          ⚠️ 此份原本以紅筆解析得出 truth_score=
          <strong>{test.truth_score ?? '—'}</strong>,該機制已廢止。
          請在下方重新做人類逐題複核,結果會覆蓋舊紅筆數據。
        </div>
      )}

      {/* status=uploaded: 顯示執行批改大按鈕 */}
      {test.status === 'uploaded' && (
        <div style={{ background: '#EFF6FF', border: '1px solid #DBEAFE', borderRadius: 10, padding: '20px', marginBottom: 16, textAlign: 'center' }}>
          <p style={{ marginTop: 0, color: '#1E40AF' }}>樣本已上傳,尚未跑 AI 批改。</p>
          <button className="btn-primary" disabled={running} onClick={handleRun}>
            {running ? '送出中…' : '▶ 執行 AI 批改'}
          </button>
        </div>
      )}

      {/* status=running */}
      {test.status === 'running' && (
        <div style={{ background: '#DBEAFE', border: '1px solid #93C5FD', borderRadius: 10, padding: '16px', marginBottom: 16, color: '#1D4ED8' }}>
          ⏳ AI 批改中,約 30 秒…(本頁會自動更新)
        </div>
      )}

      {/* status=failed */}
      {test.status === 'failed' && (
        <div style={{ background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 16px', marginBottom: 16, color: '#991B1B' }}>
          <p style={{ marginTop: 0 }}><strong>錯誤訊息:</strong> {test.error_message || '(無訊息)'}</p>
          <button className="btn-primary" disabled={running} onClick={handleRun}>
            {running ? '送出中…' : '▶ 重試'}
          </button>
        </div>
      )}

      {/* 照片區:raw 一律顯示(讓 uploaded/running 階段也看得到上傳的照片) */}
      {test.raw_image_url && (
        <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
          <PhotoCard label="原版作業" url={test.raw_image_url} onOpen={setModalImg} />
          {test.marked_image_url && (
            <PhotoCard label="歷史紅筆樣本(僅供參考)" url={test.marked_image_url} onOpen={setModalImg} />
          )}
        </div>
      )}

      {/* 逐題複核 UI */}
      {showReviewUI && aiQuestions.length > 0 && (
        <section style={{ marginBottom: 20 }}>
          <h3 style={{ marginTop: 0, marginBottom: 10 }}>逐題複核</h3>
          <p style={{ fontSize: '0.85rem', color: '#6B7280', marginTop: 0 }}>
            針對 AI 批改的每一題勾選你的判定。
            「AI 判對了」= AI 在這題上判得對(無論學生實際對或錯);
            「AI 判錯了」= AI 判錯了;
            「我看不出來」= 從照片上無法確定,該題從分母扣除。
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {aiQuestions.map(q => {
              const v = verdicts[q.q_no] || ''
              return (
                <div key={q.q_no}
                  style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 8, padding: '10px 14px' }}>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong style={{ minWidth: 50 }}>題 {q.q_no}</strong>
                    <span style={{ fontSize: '0.88rem', color: '#374151' }}>
                      AI 看到的學生答案:<code style={{ background: '#F3F4F6', padding: '1px 5px', borderRadius: 3 }}>{q.student_answer || '—'}</code>
                    </span>
                    <span style={{ fontSize: '0.88rem', color: '#374151' }}>
                      AI 判定:{q.ai_judgment === 'correct' ? '✅ correct' : '❌ wrong'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 16, marginTop: 6, flexWrap: 'wrap' }}>
                    {[
                      { val: 'ai_correct', label: '✅ AI 判對了' },
                      { val: 'ai_wrong',   label: '❌ AI 判錯了' },
                      { val: 'uncertain',  label: '⚠️ 我看不出來' },
                    ].map(opt => (
                      <label key={opt.val} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.88rem', cursor: 'pointer' }}>
                        <input type="radio"
                          name={`verdict-${q.q_no}`}
                          value={opt.val}
                          checked={v === opt.val}
                          onChange={() => setVerdicts(prev => ({ ...prev, [q.q_no]: opt.val }))}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <input type="text"
                      placeholder="備註(可選)"
                      value={notes[q.q_no] || ''}
                      onChange={e => setNotes(prev => ({ ...prev, [q.q_no]: e.target.value }))}
                      className="ak-input"
                      style={{ fontSize: '0.85rem' }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.88rem' }}>AI 漏判題目數:</span>
              <input type="number" min={0} value={missed}
                onChange={e => setMissed(e.target.value)}
                className="ak-input"
                style={{ width: 80 }}
              />
            </label>
            <button className="btn-primary"
              disabled={saving || !allVerdictsSet}
              title={!allVerdictsSet ? '請完成所有題目' : ''}
              onClick={handleSaveReview}>
              {saving ? '儲存中…' : '💾 儲存複核'}
            </button>
            {saveMsg && (
              <span style={{
                fontSize: '0.85rem',
                background: saveMsg.ok ? '#D1FAE5' : '#FEE2E2',
                color: saveMsg.ok ? '#065F46' : '#991B1B',
                padding: '4px 10px',
                borderRadius: 6,
              }}>
                {saveMsg.ok ? '✅ ' : '❌ '}{saveMsg.text}
              </span>
            )}
          </div>
        </section>
      )}

      {/* 沒有 ai_result.questions 的提示 */}
      {showReviewUI && aiQuestions.length === 0 && (
        <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 10, padding: '12px 16px', marginBottom: 16, color: '#92400E' }}>
          ⚠️ AI 批改結果未含 questions 陣列,無法逐題複核。請看 raw ai_result 或重跑批改。
        </div>
      )}

      {/* Token usage */}
      {test.total_input_tokens != null && (
        <p style={{ fontSize: '0.84rem', color: '#9CA3AF', marginBottom: 12 }}>
          Token 用量 — 輸入:{test.total_input_tokens} / 輸出:{test.total_output_tokens ?? '—'} / 費用:${Number(test.total_cost_usd || 0).toFixed(6)} USD
        </p>
      )}

      <button className="btn-back" onClick={() => navigate('/teacher/baseline/list')}>← 回列表</button>

      {/* Modal */}
      {modalImg && (
        <div className="ak-modal-overlay" onClick={() => setModalImg(null)}>
          <img src={modalImg.url} alt={modalImg.alt} className="ak-modal-img"
            onClick={() => setModalImg(null)} />
        </div>
      )}
    </div>
  )
}
