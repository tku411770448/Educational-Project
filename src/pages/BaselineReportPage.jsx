import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

const GRADING_MODE_LABELS = {
  with_questions: '含題目', answers_only: '僅答案', no_answer_key: '無答案卷',
}
const FAILURE_MODE_LABELS = {
  remainder: '餘數', unit: '單位', parenthesis: '括號',
  example: '範例題', unit_in_answer: '答案需含單位', normal: '一般',
}

function StatCard({ label, value }) {
  return (
    <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 10, padding: '10px 18px', minWidth: 100, textAlign: 'center' }}>
      <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{value ?? '—'}</div>
      <div style={{ fontSize: '0.72rem', color: '#6B7280', marginTop: 2 }}>{label}</div>
    </div>
  )
}

function BucketChart({ data, labelMap }) {
  const entries = Object.entries(data || {})
  if (entries.length === 0) return <p style={{ color: '#9CA3AF', fontSize: '0.88rem' }}>無資料</p>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {entries.map(([key, v]) => (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 140, fontSize: '0.84rem', color: '#374151', fontWeight: 600, flexShrink: 0, textAlign: 'right' }}>
            {labelMap?.[key] || key}
          </div>
          <div style={{ flex: 1, background: '#E5E7EB', borderRadius: 99, height: 18, overflow: 'hidden' }}>
            <div style={{ width: `${v.accuracy || 0}%`, height: '100%', background: '#3B82F6', borderRadius: 99 }} />
          </div>
          <div style={{ width: 140, fontSize: '0.82rem', color: '#6B7280', flexShrink: 0 }}>
            {v.accuracy}% ({v.perfect_match}/{v.samples} 樣本)
          </div>
        </div>
      ))}
    </div>
  )
}

const TH = { padding: '8px 10px', fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap' }
const TD = { padding: '8px 10px', verticalAlign: 'middle' }

export default function BaselineReportPage() {
  const navigate   = useNavigate()
  const [report,  setReport]  = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/baseline/report')
      .then(r => r.json().then(d => ({ ok: r.ok, data: d })))
      .then(({ ok, data }) => {
        if (cancelled) return
        if (!ok) { setError(data.error || '載入失敗'); return }
        setReport(data)
      })
      .catch(e => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  if (loading) return <div className="page teacher-page"><p style={{ padding: 20 }}>載入中…</p></div>

  const o            = report?.overall          || {}
  const byFailure    = report?.by_failure_mode  || {}
  const byGrading    = report?.by_grading_mode  || {}
  const bySubject    = report?.by_subject       || {}
  const byTruthSrc   = report?.by_truth_source  || {}
  const worstCases   = report?.worst_cases      || []

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>📊 Baseline 報表</h1>
        <button className="btn-back" onClick={() => navigate('/teacher/baseline/list')}>← 回列表</button>
      </div>

      {error && <p style={{ color: '#E74C3C' }}>錯誤:{error}</p>}

      {/* Overall stats */}
      <section style={{ marginBottom: 24 }}>
        <h2 style={{ marginTop: 0 }}>整體統計</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <StatCard label="總樣本"      value={o.total_samples} />
          <StatCard label="已複核(可信)" value={o.reviewed_count} />
          <StatCard label="待複核"      value={o.awaiting_review_count} />
          <StatCard label="已完成(舊)"  value={o.completed} />
          <StatCard label="失敗"        value={o.failed_count} />
          <StatCard label="完全相符率"
            value={o.accuracy_percent != null ? `${o.accuracy_percent}%` : '—'} />
          <StatCard label="逐題準確度"
            value={o.question_level_accuracy != null ? `${o.question_level_accuracy}%` : '—'} />
          <StatCard label="總花費 USD"
            value={o.total_cost_usd != null ? `$${Number(o.total_cost_usd).toFixed(4)}` : '—'} />
        </div>
      </section>

      {/* By truth source (路線 C 核心對照) */}
      <section style={{ marginBottom: 24 }}>
        <h2 style={{ marginTop: 0 }}>真實資料來源對照 <span style={{ fontSize: '0.7em', color: '#6B7280', fontWeight: 400 }}>(紅筆解析 vs 人類複核)</span></h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            { key: 'human_review', label: '人類複核', color: '#10B981' },
            { key: 'redpen',       label: '紅筆解析(舊)', color: '#9CA3AF' },
          ].map(row => {
            const v = byTruthSrc[row.key] || { count: 0, perfect_match_rate: null, question_accuracy_percent: null }
            const pct = v.perfect_match_rate ?? 0
            return (
              <div key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 140, fontSize: '0.84rem', color: '#374151', fontWeight: 600, flexShrink: 0, textAlign: 'right' }}>
                  {row.label}
                </div>
                <div style={{ flex: 1, background: '#E5E7EB', borderRadius: 99, height: 18, overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: row.color, borderRadius: 99 }} />
                </div>
                <div style={{ width: 280, fontSize: '0.82rem', color: '#6B7280', flexShrink: 0 }}>
                  {v.count} 樣本 · 完全相符 {v.perfect_match_rate != null ? `${v.perfect_match_rate}%` : '—'} · 逐題 {v.question_accuracy_percent != null ? `${v.question_accuracy_percent}%` : '—'}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* By failure mode */}
      {Object.keys(byFailure).length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ marginTop: 0 }}>失敗類型分組</h2>
          <BucketChart data={byFailure} labelMap={FAILURE_MODE_LABELS} />
        </section>
      )}

      {/* By grading mode */}
      {Object.keys(byGrading).length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ marginTop: 0 }}>批改模式分組</h2>
          <BucketChart data={byGrading} labelMap={GRADING_MODE_LABELS} />
        </section>
      )}

      {/* By subject */}
      {Object.keys(bySubject).length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ marginTop: 0 }}>科目分組</h2>
          <BucketChart data={bySubject} />
        </section>
      )}

      {/* Worst cases */}
      {worstCases.length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ marginTop: 0 }}>最嚴重錯誤 Top {worstCases.length}</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ background: '#F3F4F6', textAlign: 'left' }}>
                <th style={TH}>樣本</th>
                <th style={TH}>科目</th>
                <th style={TH}>AI 分</th>
                <th style={TH}>真實分</th>
                <th style={TH}>來源</th>
                <th style={TH}>分數差</th>
              </tr>
            </thead>
            <tbody>
              {worstCases.map(wc => (
                <tr key={wc.id} style={{ borderBottom: '1px solid #E5E7EB' }}>
                  <td style={TD}>
                    <button className="btn-back" style={{ padding: '2px 6px', fontSize: '0.85rem' }}
                      onClick={() => navigate(`/teacher/baseline/${wc.id}`)}>
                      {wc.sample_label || `#${wc.id.slice(0, 8)}`}
                    </button>
                  </td>
                  <td style={TD}>{wc.subject}</td>
                  <td style={TD}>{wc.ai_score ?? '—'}</td>
                  <td style={TD}>{wc.effective_truth_score ?? '—'}</td>
                  <td style={TD}>{wc.truth_source === 'human_review' ? '人類' : wc.truth_source === 'redpen' ? '紅筆' : '—'}</td>
                  <td style={{ ...TD, color: '#DC2626', fontWeight: 700 }}>
                    {wc.diff ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <button className="btn-back" onClick={() => navigate('/teacher/baseline/list')}>← 回列表</button>
    </div>
  )
}
