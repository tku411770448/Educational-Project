import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { teacherFetch, clearTeacherToken } from '../lib/teacherAuth'

export default function TeacherStudentsPage() {
  const navigate = useNavigate()

  const [students,       setStudents]       = useState([])
  const [loadError,      setLoadError]      = useState(null)
  const [loading,        setLoading]        = useState(false)

  const [newName,        setNewName]        = useState('')
  const [newClass,       setNewClass]       = useState('')
  const [addError,       setAddError]       = useState(null)
  const [addLoading,     setAddLoading]     = useState(false)

  const [showInactive,   setShowInactive]   = useState(false)
  const [inactive,       setInactive]       = useState([])
  const [inactiveLoad,   setInactiveLoad]   = useState(false)

  const handle401 = useCallback(() => {
    navigate('/teacher/login')
  }, [navigate])

  const loadStudents = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await teacherFetch('/api/students')
      if (res.status === 401) { handle401(); return }
      const data = await res.json()
      setStudents(data.students || [])
    } catch {
      setLoadError('載入失敗，請重新整理')
    } finally {
      setLoading(false)
    }
  }, [handle401])

  useEffect(() => { loadStudents() }, [loadStudents])

  const loadInactive = useCallback(async () => {
    setInactiveLoad(true)
    try {
      const res = await teacherFetch('/api/students?include_inactive=true')
      if (res.status === 401) { handle401(); return }
      const data = await res.json()
      setInactive((data.students || []).filter(s => !s.is_active))
    } catch {}
    finally { setInactiveLoad(false) }
  }, [handle401])

  function toggleInactive() {
    const next = !showInactive
    setShowInactive(next)
    if (next) loadInactive()
  }

  async function handleAdd(e) {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setAddError(null)
    setAddLoading(true)
    try {
      const res = await teacherFetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, class_name: newClass.trim() || undefined }),
      })
      if (res.status === 401) { handle401(); return }
      const data = await res.json()
      if (res.ok) {
        setNewName('')
        setNewClass('')
        await loadStudents()
      } else if (res.status === 409) {
        setAddError('學生已存在（如已停用請到下方「已停用學生」復活）')
      } else {
        setAddError(data.error || '新增失敗')
      }
    } catch {
      setAddError('網路錯誤')
    } finally {
      setAddLoading(false)
    }
  }

  async function handleEditClass(student) {
    const val = prompt(`修改「${student.id}」的班級：`, student.class_name || '')
    if (val === null) return
    const res = await teacherFetch(`/api/students/${encodeURIComponent(student.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ class_name: val.trim() || null }),
    })
    if (res.status === 401) { handle401(); return }
    if (res.ok) await loadStudents()
  }

  async function handleDelete(student) {
    if (!confirm(`確定要停用學生「${student.id}」？\n（可以之後從「已停用學生」復活）`)) return
    const res = await teacherFetch(`/api/students/${encodeURIComponent(student.id)}`, {
      method: 'DELETE',
    })
    if (res.status === 401) { handle401(); return }
    if (res.ok) await loadStudents()
  }

  async function handleRevive(student) {
    const res = await teacherFetch('/api/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: student.id, class_name: student.class_name }),
    })
    if (res.status === 401) { handle401(); return }
    if (res.ok) {
      await loadStudents()
      await loadInactive()
    }
  }

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>📋 學生名冊</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-back" onClick={() => navigate('/teacher')}>← 返回老師看板</button>
          <button className="btn-back" onClick={() => { clearTeacherToken(); navigate('/teacher/login') }}>登出</button>
        </div>
      </div>

      {/* 新增學生 */}
      <section>
        <h2>➕ 新增學生</h2>
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '0.8rem', color: '#666' }}>姓名（必填）</label>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="學生姓名"
              disabled={addLoading}
              style={{ padding: '0.4rem 0.6rem', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: '0.8rem', color: '#666' }}>班級（選填）</label>
            <input
              value={newClass}
              onChange={e => setNewClass(e.target.value)}
              placeholder="例：三年甲班"
              disabled={addLoading}
              style={{ padding: '0.4rem 0.6rem', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={addLoading || !newName.trim()}>
            {addLoading ? '新增中…' : '新增'}
          </button>
        </form>
        {addError && <p style={{ color: '#E74C3C', marginTop: '0.5rem' }}>{addError}</p>}
      </section>

      {/* 啟用中學生 */}
      <section>
        <h2>✅ 啟用中學生（{students.length} 人）</h2>
        {loading && <p>載入中…</p>}
        {loadError && <p style={{ color: '#E74C3C' }}>{loadError}</p>}
        {!loading && (
          <div className="pending-list">
            {students.length === 0 && <p style={{ color: '#888' }}>目前沒有啟用中學生</p>}
            {students.map(s => (
              <div key={s.id} className="pending-item">
                <div>
                  <strong>{s.id}</strong>
                  {s.class_name && (
                    <span style={{ marginLeft: '0.6rem', color: '#555' }}>{s.class_name}</span>
                  )}
                  <span style={{ marginLeft: '0.75rem', fontSize: '0.85rem', color: '#888' }}>
                    {s.game_points} 點
                  </span>
                  {s.total_rebirth_count > 0 && (
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.85rem' }}>
                      {'⭐'.repeat(Math.min(s.total_rebirth_count, 5))}
                    </span>
                  )}
                </div>
                <div className="pending-actions">
                  <button onClick={() => handleEditClass(s)}>修改班級</button>
                  <button onClick={() => handleDelete(s)}>停用</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 已停用學生（摺疊） */}
      <section>
        <h2
          style={{ cursor: 'pointer', userSelect: 'none' }}
          onClick={toggleInactive}
        >
          {showInactive ? '▼' : '▶'} 已停用學生
        </h2>
        {showInactive && (
          <div className="pending-list">
            {inactiveLoad && <p>載入中…</p>}
            {!inactiveLoad && inactive.length === 0 && (
              <p style={{ color: '#888' }}>沒有已停用學生</p>
            )}
            {!inactiveLoad && inactive.map(s => (
              <div key={s.id} className="pending-item">
                <div>
                  <strong style={{ color: '#999' }}>{s.id}</strong>
                  {s.class_name && (
                    <span style={{ marginLeft: '0.6rem', color: '#bbb' }}>{s.class_name}</span>
                  )}
                </div>
                <div className="pending-actions">
                  <button onClick={() => handleRevive(s)}>復活</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
