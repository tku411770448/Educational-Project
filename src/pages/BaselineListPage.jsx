import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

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
const GRADING_MODE_LABELS = {
  with_questions: '含題目', answers_only: '僅答案', no_answer_key: '無答案卷',
}
const STATUS_META = {
  uploaded:        { label: '待執行',     bg: '#E5E7EB', fg: '#374151' },
  running:         { label: '批改中',     bg: '#DBEAFE', fg: '#1D4ED8' },
  awaiting_review: { label: '待複核',     bg: '#FEF3C7', fg: '#92400E' },
  reviewed:        { label: '已複核',     bg: '#D1FAE5', fg: '#065F46' },
  completed:       { label: '已完成(舊)', bg: '#E5E7EB', fg: '#6B7280' },
  failed:          { label: '失敗',       bg: '#FEE2E2', fg: '#991B1B' },
}

function FailureTags({ tags }) {
  if (!tags || tags.length === 0)
    return <span style={{ color: '#9CA3AF', fontSize: '0.82rem' }}>—</span>
  return tags.map(t => (
    <span key={t} className="ak-badge"
      style={{ background: TAG_COLORS[t] || '#9CA3AF', marginRight: 3, marginBottom: 2 }}>
      {FAILURE_MODE_LABELS[t] || t}
    </span>
  ))
}

function StatusBadge({ status }) {
  const m = STATUS_META[status] || STATUS_META.uploaded
  return (
    <span style={{ background: m.bg, color: m.fg, borderRadius: 99, padding: '2px 10px', fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
      {m.label}
    </span>
  )
}

function StatCard({ label, value }) {
  return (
    <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 10, padding: '10px 18px', minWidth: 90, textAlign: 'center' }}>
      <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{value ?? '—'}</div>
      <div style={{ fontSize: '0.72rem', color: '#6B7280', marginTop: 2 }}>{label}</div>
    </div>
  )
}

const TH = { padding: '8px 10px', fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap' }
const TD = { padding: '8px 10px', verticalAlign: 'middle' }
const SBTN = { padding: '3px 8px', fontSize: '0.8rem' }

function ActionCell({ t, onExecute, onView, executing }) {
  const busy = executing.has(t.id)
  if (t.status === 'uploaded') return (
    <span style={{ display: 'flex', gap: 4 }}>
      <button className="btn-primary" style={SBTN} disabled={busy} onClick={() => onExecute(t.id)}>
        {busy ? '…' : '▶ 執行'}
      </button>
      <button className="btn-back" style={SBTN} onClick={() => onView(t.id)}>👁 查看</button>
    </span>
  )
  if (t.status === 'running') return (
    <button className="btn-back" style={SBTN} disabled>⏳ 進行中</button>
  )
  if (t.status === 'awaiting_review') return (
    <span style={{ display: 'flex', gap: 4 }}>
      <button className="btn-primary" style={SBTN} onClick={() => onView(t.id)}>📝 複核</button>
      <button className="btn-back" style={SBTN} onClick={() => onView(t.id)}>👁 查看</button>
    </span>
  )
  if (t.status === 'reviewed') return (
    <span style={{ display: 'flex', gap: 4 }}>
      <button className="btn-back" style={SBTN} onClick={() => onView(t.id)}>👁 查看</button>
      <button className="btn-back" style={SBTN} disabled title="Sprint 0 不開放，以後 prompt v2 才用">🔄 重跑</button>
    </span>
  )
  if (t.status === 'completed') return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <button className="btn-back" style={SBTN} onClick={() => onView(t.id)}>👁 查看</button>
      <span style={{ fontSize: '0.7rem', color: '#92400E' }}>⚠️ 建議重做複核</span>
    </span>
  )
  if (t.status === 'failed') return (
    <span style={{ display: 'flex', gap: 4 }}>
      <button className="btn-back" style={SBTN} onClick={() => onView(t.id)}>👁 查看 error</button>
      <button className="btn-primary" style={SBTN} disabled={busy} onClick={() => onExecute(t.id)}>
        {busy ? '…' : '▶ 重試'}
      </button>
    </span>
  )
  return null
}

export default function BaselineListPage() {
  const navigate = useNavigate()
  const [tests,    setTests]    = useState([])
  const [stats,    setStats]    = useState(null)
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState(null)
  const [filterStatus,      setFilterStatus]      = useState('')
  const [filterFailureMode, setFilterFailureMode] = useState('')
  const [executing, setExecuting] = useState(new Set())

  const fetchList = useCallback(async () => {
    const params = new URLSearchParams()
    if (filterStatus)      params.set('status', filterStatus)
    if (filterFailureMode) params.set('failure_mode', filterFailureMode)
    try {
      const res  = await fetch(`/api/baseline?${params}`)
      const data = await res.json()
      if (!res.ok) { setError(data.error || '載入失敗'); return }
      setTests(data.tests || [])
      setStats(data.stats || null)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [filterStatus, filterFailureMode])

  useEffect(() => { fetchList() }, [fetchList])

  const hasRunning = tests.some(t => t.status === 'running')
  useEffect(() => {
    if (!hasRunning) return
    const timer = setInterval(fetchList, 3000)
    return () => clearInterval(timer)
  }, [hasRunning, fetchList])

  async function handleExecute(id) {
    setExecuting(prev => { const s = new Set(prev); s.add(id); return s })
    try {
      await fetch(`/api/baseline/${id}/run`, { method: 'POST' })
    } finally {
      setExecuting(prev => { const s = new Set(prev); s.delete(id); return s })
      fetchList()
    }
  }

  if (loading) return <div className="page teacher-page"><p style={{ padding: 20 }}>載入中…</p></div>

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>🧪 Baseline 樣本列表</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-back" onClick={() => navigate('/teacher/baseline/report')}>📊 查看報表</button>
          <button className="btn-back" onClick={() => navigate('/teacher/baseline/upload')}>＋ 上傳樣本</button>
          <button className="btn-back" onClick={() => navigate('/teacher')}>← 返回看板</button>
        </div>
      </div>

      {error && <p style={{ color: '#E74C3C', marginTop: 0 }}>錯誤:{error}</p>}

      {stats && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          <StatCard label="總樣本" value={stats.total} />
          <StatCard label="待複核" value={stats.awaiting_review_count} />
          <StatCard label="已複核" value={stats.reviewed_count} />
          <StatCard label="已完成(舊)" value={stats.completed} />
          <StatCard label="失敗" value={stats.failed} />
          <StatCard label="完全相符率"
            value={stats.perfect_match_rate != null ? `${stats.perfect_match_rate}%` : '—'} />
          <StatCard label="總花費 USD" value={`$${(stats.total_cost_usd_sum || 0).toFixed(4)}`} />
        </div>
      )}

      <div className="ak-filter-row">
        <div className="ak-form-group">
          <label>狀態</label>
          <select className="ak-input" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">全部</option>
            <option value="uploaded">待執行</option>
            <option value="running">批改中</option>
            <option value="awaiting_review">待複核</option>
            <option value="reviewed">已複核</option>
            <option value="completed">已完成(舊)</option>
            <option value="failed">失敗</option>
          </select>
        </div>
        <div className="ak-form-group">
          <label>失敗類型</label>
          <select className="ak-input" value={filterFailureMode} onChange={e => setFilterFailureMode(e.target.value)}>
            <option value="">全部</option>
            <option value="remainder">餘數</option>
            <option value="unit">單位</option>
            <option value="parenthesis">括號</option>
            <option value="example">範例題</option>
            <option value="unit_in_answer">答案需含單位</option>
            <option value="normal">一般</option>
          </select>
        </div>
      </div>

      {tests.length === 0 ? (
        <p style={{ color: '#9CA3AF' }}>沒有符合條件的樣本。</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: '#F3F4F6', textAlign: 'left' }}>
                <th style={TH}>樣本編號</th>
                <th style={TH}>年級</th>
                <th style={TH}>科目</th>
                <th style={TH}>失敗類型</th>
                <th style={TH}>批改模式</th>
                <th style={TH}>AI 分</th>
                <th style={TH}>真實分</th>
                <th style={TH}>完全相符</th>
                <th style={TH}>狀態</th>
                <th style={TH}>費用 USD</th>
                <th style={TH}>動作</th>
              </tr>
            </thead>
            <tbody>
              {tests.map(t => (
                <tr key={t.id} style={{ borderBottom: '1px solid #E5E7EB' }}>
                  <td style={TD}>
                    <button className="btn-back"
                      style={{ ...SBTN, textAlign: 'left', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      onClick={() => navigate(`/teacher/baseline/${t.id}`)}>
                      {t.sample_label || `#${t.id.slice(0, 8)}`}
                    </button>
                  </td>
                  <td style={TD}>{t.grade || '—'}</td>
                  <td style={TD}>{t.subject}</td>
                  <td style={TD}><FailureTags tags={t.failure_mode_tags} /></td>
                  <td style={TD}>{GRADING_MODE_LABELS[t.grading_mode] || t.grading_mode}</td>
                  <td style={TD}>{t.ai_score ?? '—'}</td>
                  <td style={TD}>
                    {t.human_truth_score != null ? (
                      t.human_truth_score
                    ) : (t.truth_score != null && (t.truth_source === 'redpen' || t.truth_source == null)) ? (
                      <span title="歷史紅筆解析,建議重做人類複核">
                        {t.truth_score} <span style={{ color: '#92400E' }}>⚠️</span>
                      </span>
                    ) : '—'}
                  </td>
                  <td style={TD}>{t.is_perfect_match == null ? '—' : t.is_perfect_match ? '✅' : '❌'}</td>
                  <td style={TD}><StatusBadge status={t.status} /></td>
                  <td style={TD}>{t.total_cost_usd != null ? `$${Number(t.total_cost_usd).toFixed(4)}` : '—'}</td>
                  <td style={TD}>
                    <ActionCell t={t}
                      onExecute={handleExecute}
                      onView={id => navigate(`/teacher/baseline/${id}`)}
                      executing={executing} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
