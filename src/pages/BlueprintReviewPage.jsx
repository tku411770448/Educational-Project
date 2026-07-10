import { useEffect, useState, useCallback, useRef } from 'react'

// ── 小工具 ───────────────────────────────────────────────────
function StatusToggle({ ok, onChange }) {
  return (
    <button
      onClick={() => onChange(!ok)}
      style={{
        background: ok ? '#22c55e' : '#ef4444',
        color: '#fff', border: 'none', borderRadius: 4,
        padding: '2px 10px', cursor: 'pointer', fontWeight: 700, minWidth: 36,
      }}
    >
      {ok ? '✓' : '✗'}
    </button>
  )
}

function FieldRow({ label, value, fieldKey, errors, onToggle, onNote }) {
  const isError = !!errors[fieldKey]
  return (
    <tr style={{ background: isError ? '#fff1f1' : undefined }}>
      <td style={{ padding: '4px 8px', color: '#666', whiteSpace: 'nowrap' }}>{label}</td>
      <td style={{ padding: '4px 8px', fontFamily: 'monospace', fontSize: 12, maxWidth: 400, wordBreak: 'break-all' }}>
        {value === null || value === undefined ? <span style={{ color: '#aaa' }}>null</span> : String(value)}
      </td>
      <td style={{ padding: '4px 8px' }}>
        <StatusToggle ok={!isError} onChange={v => onToggle(fieldKey, !v)} />
      </td>
      <td style={{ padding: '4px 8px' }}>
        {isError && (
          <input
            placeholder="說明錯誤..."
            value={errors[fieldKey]?.note || ''}
            onChange={e => onNote(fieldKey, e.target.value)}
            style={{ width: 200, fontSize: 12, padding: '2px 6px', border: '1px solid #f87171', borderRadius: 3 }}
          />
        )}
      </td>
    </tr>
  )
}

// ── 說明框 ───────────────────────────────────────────────────
function InfoBox({ children }) {
  return (
    <div style={{
      background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6,
      padding: '8px 12px', marginBottom: 10, fontSize: 12, color: '#1e3a8a', lineHeight: 1.7,
    }}>
      {children}
    </div>
  )
}

// ── Pass 1 區塊 ───────────────────────────────────────────────
function Pass1Section({ pass1, errors, onToggle, onNote }) {
  const bqs = pass1?.structure?.big_questions
  if (!bqs) return <p style={{ color: '#aaa' }}>無 Pass 1 資料</p>
  return (
    <>
    <InfoBox>
      ℹ️ 確認 AI 辨識的<strong>題目結構</strong>是否正確。<br/>
      · 小題數量或答案格數有誤 → 點 ✗ 並說明（例如：「此小題不存在」、「應有 2 格不是 1 格」）<br/>
      · 確認無誤 → 保持 ✓，不需填說明
    </InfoBox>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ background: '#f1f5f9' }}>
          <th style={{ padding: '4px 8px', textAlign: 'left', width: 80 }}>題號</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>AI 辨識內容</th>
          <th style={{ padding: '4px 8px', width: 48 }}>正確</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>說明（有誤才填）</th>
        </tr>
      </thead>
      <tbody>
        {bqs.map(bq => (
          <>
            {/* 大題標頭列 */}
            <tr key={`${bq.big_q_id}-hdr`} style={{ background: '#e8f0fe' }}>
              <td style={{ padding: '4px 8px', fontWeight: 700 }}>{bq.big_q_id}</td>
              <td style={{ padding: '4px 8px', fontWeight: 700 }} colSpan={3}>
                {bq.label ?? '—'}　（第 {bq.page_number} 頁）
              </td>
            </tr>
            {/* 小題列 */}
            {(bq.sub_questions ?? []).map(sq => (
              <FieldRow key={sq.sub_q_id}
                label={`　${sq.sub_q_id}`}
                value={`${sq.label ?? sq.sub_q_id}　共 ${(sq.answer_positions ?? []).length} 格`}
                fieldKey={`p1_${sq.sub_q_id}`}
                errors={errors} onToggle={onToggle} onNote={onNote} />
            ))}
          </>
        ))}
      </tbody>
    </table>
    </>
  )
}

// 把 expected 物件轉成老師看得懂的中文
function formatExpected(expected) {
  if (!expected) return '（答案卷未涵蓋此格）'
  if (expected.mode === 'exact')       return `標準答案：${expected.value}`
  if (expected.mode === 'acceptable')  return `標準答案（任一）：${(expected.values ?? []).join(' 或 ')}`
  if (expected.mode === 'checkbox')    return expected.expected === 'checked' ? '☑ 需勾選' : '☐ 不勾選'
  return JSON.stringify(expected)
}

// ── Pass 2 區塊 ───────────────────────────────────────────────
function Pass2Section({ pass2, errors, onToggle, onNote }) {
  const bqs = pass2?.structure?.big_questions
  if (!bqs) return <p style={{ color: '#aaa' }}>無 Pass 2 資料</p>
  const rows = []
  for (const bq of bqs) {

    // 大題標頭
    rows.push(
      <tr key={`${bq.big_q_id}-hdr`} style={{ background: '#e8f0fe' }}>
        <td style={{ padding: '4px 8px', fontWeight: 700 }}>{bq.big_q_id}</td>
        <td style={{ padding: '4px 8px', fontWeight: 700 }} colSpan={3}>{bq.label ?? '—'}</td>
      </tr>
    )
    for (const sq of bq.sub_questions ?? []) {
      for (const pos of sq.answer_positions ?? []) {
        const isNull = !pos.expected
        rows.push(
          <tr key={pos.pos_id} style={{ background: errors[`p2_${pos.pos_id}`] ? '#fff1f1' : isNull ? '#fffbeb' : undefined }}>
            <td style={{ padding: '4px 8px', color: '#666', whiteSpace: 'nowrap' }}>
              {sq.label ?? sq.sub_q_id}
              {isNull && (
                <span title="答案卷未印此格答案。請對照空白卷：&#10;・空白卷有此格（答案卷只是沒印）→ ✓ 不用填說明&#10;・空白卷也沒有此格（AI 多算了一格）→ ✗ 填「此格不存在」"
                  style={{ marginLeft: 6, fontSize: 11, color: '#b45309', background: '#fef3c7', padding: '1px 4px', borderRadius: 3, cursor: 'help', borderBottom: '1px dashed #b45309' }}>
                  未抽到 ❓
                </span>
              )}
            </td>
            <td style={{ padding: '4px 8px', fontSize: 12 }}>{formatExpected(pos.expected)}</td>
            <td style={{ padding: '4px 8px' }}>
              <StatusToggle ok={!errors[`p2_${pos.pos_id}`]} onChange={v => onToggle(`p2_${pos.pos_id}`, !v)} />
            </td>
            <td style={{ padding: '4px 8px' }}>
              {errors[`p2_${pos.pos_id}`] && (
                <input placeholder="正確答案是..."
                  value={errors[`p2_${pos.pos_id}`]?.note || ''}
                  onChange={e => onNote(`p2_${pos.pos_id}`, e.target.value)}
                  style={{ width: 200, fontSize: 12, padding: '2px 6px', border: '1px solid #f87171', borderRadius: 3 }} />
              )}
            </td>
          </tr>
        )
      }
    }
  }
  return (
    <>
    <InfoBox>
      ℹ️ 確認 AI 從答案卷抽出的<strong>標準答案</strong>是否正確。<br/>
      · 答案正確 → ✓，不需填說明<br/>
      · 答案有誤 → ✗，說明欄填入正確答案<br/>
      · 🟡 <strong>未抽到 ❓</strong>（滑鼠移上去看說明）= 答案卷未印此格答案。請對照空白卷：<br/>
      　　空白卷有此格（答案卷只是沒印）→ ✓ 不需填說明<br/>
      　　空白卷也沒有此格（AI 多算了）→ ✗ 填「此格不存在」
    </InfoBox>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ background: '#f1f5f9' }}>
          <th style={{ padding: '4px 8px', textAlign: 'left', width: 120 }}>題目</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>AI 抽出的標準答案</th>
          <th style={{ padding: '4px 8px', width: 48 }}>正確</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>說明（有誤才填）</th>
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
    </>
  )
}

// Pass 3 來源說明
function formatP3Source(source, confidence) {
  if (confidence === 'none' || source == null) return null
  if (source === 'publisher_explicit') return '出版社明確標示'
  if (source === 'publisher_derived')  return '大題均分推算（AI）'
  if (source === 'auto_derived')       return '大題均分推算（系統補算）'
  if (source === 'inferred')           return 'AI 推斷'
  return null
}

// ── Pass 3 區塊 ───────────────────────────────────────────────
function Pass3Section({ pass3, errors, onToggle, onNote }) {
  if (!pass3) return <p style={{ color: '#aaa' }}>無 Pass 3 資料</p>
  return (
    <>
    <InfoBox>
      ℹ️ 確認 AI 判讀的<strong>每題配分</strong>是否正確。<br/>
      · 「<strong>出版社明確標示</strong>」= 考卷上有印分數，可信度高，通常不需修改<br/>
      · 「<strong>大題均分推算</strong>」= 從大題總分除以小題數推算，請確認是否合理<br/>
      · ⚠️ 「<strong>AI 無法判斷</strong>」= 考卷找不到配分，請查實體考卷後填入正確分數<br/>
      · 「<strong>AI誤判 ❓</strong>」= AI 高信心但你認為有誤，已標記為高信心誤判
    </InfoBox>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr style={{ background: '#f1f5f9' }}>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>題目</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>配分 / 說明</th>
          <th style={{ padding: '4px 8px', width: 48 }}>正確</th>
          <th style={{ padding: '4px 8px', textAlign: 'left' }}>說明（有誤才填）</th>
        </tr>
      </thead>
      <tbody>
        {(pass3.interpreted_points ?? []).map((pt, i) => {
          const id = pt.big_q_id ?? pt.sub_q_id
          const srcLabel = formatP3Source(pt.source, pt.confidence)
          const noInfo   = pt.confidence === 'none' || pt.publisher_points == null
          const val = noInfo
            ? '⚠️ AI 無法判斷配分，請查考卷確認'
            : `${pt.publisher_points} 分${srcLabel ? `（${srcLabel}）` : ''}`
          const isHighConf = pt.confidence === 'high'
          return (
            <tr key={i} style={{ background: errors[`p3_${id}`] ? '#fff1f1' : noInfo ? '#fffbeb' : undefined }}>
              <td style={{ padding: '4px 8px', color: '#666' }}>
                {id}
                {isHighConf && errors[`p3_${id}`] && (
                  <span title="AI 對此配分信心高，但你標記為有誤，將記錄為 AI 高信心誤判"
                    style={{ marginLeft: 6, background: '#fef9c3', color: '#854d0e', fontSize: 11, padding: '1px 4px', borderRadius: 3, cursor: 'help', borderBottom: '1px dashed #854d0e' }}>
                    AI誤判 ❓
                  </span>
                )}
              </td>
              <td style={{ padding: '4px 8px', fontFamily: 'monospace', fontSize: 12 }}>{val}</td>
              <td style={{ padding: '4px 8px' }}>
                <StatusToggle ok={!errors[`p3_${id}`]} onChange={v => onToggle(`p3_${id}`, !v)} />
              </td>
              <td style={{ padding: '4px 8px' }}>
                {errors[`p3_${id}`] && (
                  <input
                    placeholder="說明錯誤..."
                    value={errors[`p3_${id}`]?.note || ''}
                    onChange={e => onNote(`p3_${id}`, e.target.value)}
                    style={{ width: 200, fontSize: 12, padding: '2px 6px', border: '1px solid #f87171', borderRadius: 3 }}
                  />
                )}
              </td>
            </tr>
          )
        })}
        <FieldRow
          label="總分加總" value={`${pass3.sum_check?.sum ?? '?'} 分`}
          fieldKey="p3_sum" errors={errors} onToggle={onToggle} onNote={onNote} />
      </tbody>
    </table>
    </>
  )
}

// ── 圖片區 ───────────────────────────────────────────────────
function ImagePanel({ prefix, roundId, hasP2Blank }) {
  const base = `/api/review/${prefix}/${roundId}/image`
  const imgs = [
    { label: 'BLANK P1', url: `${base}/BLANK/1` },
    ...(hasP2Blank ? [{ label: 'BLANK P2', url: `${base}/BLANK/2` }] : []),
    { label: 'ANS P1',   url: `${base}/ANS/1` },
  ]
  return (
    <div style={{ display: 'flex', gap: 12, marginBottom: 16, overflowX: 'auto' }}>
      {imgs.map(({ label, url }) => (
        <div key={label} style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>{label}</div>
          <a href={url} target="_blank" rel="noreferrer">
            <img src={url} alt={label}
              style={{ height: 320, border: '1px solid #ddd', borderRadius: 4, cursor: 'zoom-in', objectFit: 'contain', background: '#f8f8f8' }}
              onError={e => { e.target.style.display = 'none' }}
            />
          </a>
        </div>
      ))}
    </div>
  )
}

// ── 主頁面 ───────────────────────────────────────────────────
export default function BlueprintReviewPage() {
  const [prefixes, setPrefixes]   = useState([])
  const [prefix, setPrefix]       = useState('')
  const [rounds, setRounds]       = useState([])
  const [selected, setSelected]   = useState(null)
  const [roundData, setRoundData] = useState(null)
  const [errors, setErrors]       = useState({})
  const [saving, setSaving]       = useState(false)
  const [saved, setSaved]         = useState(false)
  const [openSection, setOpenSection] = useState({ p1: true, p2: true, p3: true })
  // ── 計時器 ───────────────────────────────────────────────────
  // 累積秒數(跨多段)+ 本段起點(null = 暫停或未開始)+ 顯示用衍生秒數
  const [accumulated, setAccumulated]   = useState(0)      // 已 pause 累積秒數
  const [currentStart, setCurrentStart] = useState(null)   // 本段起點 Date 或 null
  const [elapsed, setElapsed]           = useState(0)      // 顯示用(accumulated + 本段)
  const timerRef = useRef(null)

  useEffect(() => {
    fetch('/api/review/prefixes').then(r => r.json()).then(d => {
      setPrefixes(d.prefixes ?? [])
      if (d.prefixes?.length === 1) setPrefix(d.prefixes[0])
    })
  }, [])

  useEffect(() => {
    if (!prefix) return
    fetch(`/api/review/${prefix}/rounds`).then(r => r.json()).then(d => {
      setRounds(d.rounds ?? [])
    })
  }, [prefix])

  useEffect(() => {
    if (!selected || !prefix) return
    setRoundData(null)
    setErrors({})
    setSaved(false)
    // 換回合時重置計時器
    clearInterval(timerRef.current)
    setAccumulated(0)
    setCurrentStart(null)
    setElapsed(0)
    fetch(`/api/review/${prefix}/${selected}`).then(r => r.json()).then(d => {
      setRoundData(d)
      if (d.review?.errors) setErrors(d.review.errors)
    })
  }, [selected, prefix])

  // 計時 tick — 顯示用 elapsed = accumulated + 本段已過秒數
  useEffect(() => {
    if (!currentStart) return
    const tick = () => setElapsed(accumulated + Math.floor((Date.now() - currentStart) / 1000))
    tick()  // 立即更新一次,避免按下後等 1 秒才動
    timerRef.current = setInterval(tick, 1000)
    return () => clearInterval(timerRef.current)
  }, [currentStart, accumulated])

  const startTimer = () => {
    if (currentStart) return  // 已在計時
    setAccumulated(0)
    setElapsed(0)
    setCurrentStart(Date.now())
  }

  const pauseTimer = () => {
    if (!currentStart) return
    const newAcc = accumulated + Math.floor((Date.now() - currentStart) / 1000)
    clearInterval(timerRef.current)
    setAccumulated(newAcc)
    setElapsed(newAcc)
    setCurrentStart(null)
  }

  const resumeTimer = () => {
    if (currentStart) return  // 已在計時
    setCurrentStart(Date.now())
  }

  const resetTimer = () => {
    clearInterval(timerRef.current)
    setAccumulated(0)
    setCurrentStart(null)
    setElapsed(0)
  }

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  const toggle = useCallback((key, isError) => {
    setErrors(prev => {
      const next = { ...prev }
      if (isError) next[key] = next[key] ?? { note: '' }
      else delete next[key]
      return next
    })
    setSaved(false)
  }, [])

  const setNote = useCallback((key, note) => {
    setErrors(prev => ({ ...prev, [key]: { ...prev[key], note } }))
    setSaved(false)
  }, [])

  const submit = async () => {
    setSaving(true)
    clearInterval(timerRef.current)
    const finalElapsed = currentStart
      ? accumulated + Math.floor((Date.now() - currentStart) / 1000)
      : accumulated
    await fetch(`/api/review/${prefix}/${selected}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        errors,
        error_count:       Object.keys(errors).length,
        review_seconds:    finalElapsed,
        review_time_label: formatTime(finalElapsed),
        // 自動抽出本回合的題型，供後續統計「哪種題型讓審核者花最久」
        question_types: (() => {
          const types = new Set()
          for (const bq of roundData?.pass1?.structure?.big_questions ?? []) {
            for (const sq of bq.sub_questions ?? []) {
              if (sq.type) types.add(sq.type)
            }
          }
          return [...types]
        })(),
        big_question_labels: (roundData?.pass1?.structure?.big_questions ?? []).map(bq => bq.label ?? bq.big_q_id),
      }),
    })
    setSaving(false)
    setSaved(true)
    resetTimer()
    setRounds(prev => prev.map(r => r.id === selected ? { ...r, reviewed: true } : r))
  }

  const pending = rounds.filter(r => !r.reviewed).length
  const done    = rounds.filter(r => r.reviewed).length

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'sans-serif', overflow: 'hidden' }}>
      {/* 左側列表 */}
      <div style={{ width: 200, borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', background: '#f8fafc' }}>
        <div style={{ padding: '12px 12px 8px', borderBottom: '1px solid #e2e8f0' }}>
          {prefixes.length > 1 ? (
            <select value={prefix} onChange={e => setPrefix(e.target.value)} style={{ width: '100%', fontSize: 13 }}>
              <option value="">選擇批次</option>
              {prefixes.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          ) : (
            <div style={{ fontWeight: 700, fontSize: 13 }}>{prefix || '—'}</div>
          )}
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            ✓ {done} / {rounds.length}　待審 {pending}
          </div>
        </div>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {rounds.map(r => (
            <div key={r.id} onClick={() => setSelected(r.id)}
              style={{
                padding: '8px 12px', cursor: 'pointer', fontSize: 13,
                background: selected === r.id ? '#dbeafe' : undefined,
                borderBottom: '1px solid #e2e8f0',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
              <span>{r.id.split('_').slice(-1)[0]}</span>
              <span style={{ fontSize: 11, color: r.reviewed ? '#16a34a' : '#94a3b8' }}>
                {r.reviewed ? '✓' : '○'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 右側主區 */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
        {!selected && (
          <div style={{ color: '#94a3b8', marginTop: 60, textAlign: 'center' }}>
            ← 從左側選擇回合開始審核
          </div>
        )}
        {selected && !roundData && <div style={{ color: '#94a3b8' }}>載入中...</div>}
        {selected && roundData && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>{selected}</h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {/* 計時器 — 三狀態:未開始 / 計時中 / 已暫停 */}
                {!currentStart && accumulated === 0 ? (
                  // 狀態 1:未開始
                  <button onClick={startTimer}
                    style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 6, padding: '4px 12px', cursor: 'pointer', fontSize: 12, color: '#475569' }}>
                    ▶ 開始計時
                  </button>
                ) : currentStart ? (
                  // 狀態 2:計時中 — 顯示綠 + 暫停 + 重新
                  <>
                    <span style={{ fontSize: 13, fontFamily: 'monospace', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 6, padding: '4px 10px', color: '#166534' }}>
                      ⏱ {formatTime(elapsed)}
                    </span>
                    <button
                      onClick={pauseTimer}
                      title="短暫離開？點此暫停,可再恢復"
                      style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12, color: '#1e40af' }}>
                      ⏸ 暫停
                    </button>
                    <button
                      onClick={resetTimer}
                      title="中途被打斷？點此歸零重新計時"
                      style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12, color: '#9a3412' }}>
                      ↺ 重新計時
                    </button>
                  </>
                ) : (
                  // 狀態 3:已暫停 — 顯示灰 + 繼續 + 重新
                  <>
                    <span style={{ fontSize: 13, fontFamily: 'monospace', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 6, padding: '4px 10px', color: '#64748b' }}>
                      ⏸ {formatTime(elapsed)}(已暫停)
                    </span>
                    <button
                      onClick={resumeTimer}
                      title="點此恢復計時(時間從暫停點繼續累計)"
                      style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12, color: '#166534' }}>
                      ▶ 繼續
                    </button>
                    <button
                      onClick={resetTimer}
                      title="點此歸零重新計時"
                      style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12, color: '#9a3412' }}>
                      ↺ 重新計時
                    </button>
                  </>
                )}
                {Object.keys(errors).length > 0 && (
                  <span style={{ fontSize: 12, color: '#ef4444' }}>
                    {Object.keys(errors).length} 個標記錯誤
                  </span>
                )}
                <button onClick={submit} disabled={saving}
                  style={{
                    background: saved ? '#16a34a' : '#3b82f6', color: '#fff',
                    border: 'none', borderRadius: 6, padding: '6px 18px', cursor: 'pointer', fontWeight: 700,
                  }}>
                  {saving ? '儲存中...' : saved ? '✓ 已確認' : '確認此回'}
                </button>
              </div>
            </div>

            {/* 圖片 */}
            <ImagePanel prefix={prefix} roundId={selected}
              hasP2Blank={(roundData.pass1?.structure?.big_questions?.length ?? 0) > 0} />

            {/* Pass 1 */}
            <div style={{ marginBottom: 16, border: '1px solid #e2e8f0', borderRadius: 6 }}>
              <div onClick={() => setOpenSection(s => ({ ...s, p1: !s.p1 }))}
                style={{ padding: '8px 12px', background: '#f1f5f9', cursor: 'pointer', fontWeight: 700, fontSize: 14, borderRadius: '6px 6px 0 0', display: 'flex', justifyContent: 'space-between' }}>
                Pass 1 — 題目結構 <span>{openSection.p1 ? '▲' : '▼'}</span>
              </div>
              {openSection.p1 && (
                <div style={{ padding: 12 }}>
                  <Pass1Section pass1={roundData.pass1} errors={errors} onToggle={toggle} onNote={setNote} />
                </div>
              )}
            </div>

            {/* Pass 2 */}
            <div style={{ marginBottom: 16, border: '1px solid #e2e8f0', borderRadius: 6 }}>
              <div onClick={() => setOpenSection(s => ({ ...s, p2: !s.p2 }))}
                style={{ padding: '8px 12px', background: '#f1f5f9', cursor: 'pointer', fontWeight: 700, fontSize: 14, borderRadius: '6px 6px 0 0', display: 'flex', justifyContent: 'space-between' }}>
                Pass 2 — 答案對照 <span>{openSection.p2 ? '▲' : '▼'}</span>
              </div>
              {openSection.p2 && (
                <div style={{ padding: 12 }}>
                  <Pass2Section pass2={roundData.pass2} errors={errors} onToggle={toggle} onNote={setNote} />
                </div>
              )}
            </div>

            {/* Pass 3 */}
            <div style={{ marginBottom: 32, border: '1px solid #e2e8f0', borderRadius: 6 }}>
              <div onClick={() => setOpenSection(s => ({ ...s, p3: !s.p3 }))}
                style={{ padding: '8px 12px', background: '#f1f5f9', cursor: 'pointer', fontWeight: 700, fontSize: 14, borderRadius: '6px 6px 0 0', display: 'flex', justifyContent: 'space-between' }}>
                Pass 3 — 配分 <span>{openSection.p3 ? '▲' : '▼'}</span>
              </div>
              {openSection.p3 && (
                <div style={{ padding: 12 }}>
                  <Pass3Section pass3={roundData.pass3} errors={errors} onToggle={toggle} onNote={setNote} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
