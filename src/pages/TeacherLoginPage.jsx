import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { isTeacherLoggedIn, setTeacherToken } from '../lib/teacherAuth'

export default function TeacherLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState(null)
  const [loading,  setLoading]  = useState(false)

  const from = location.state?.from || '/teacher'

  useEffect(() => {
    if (isTeacherLoggedIn()) navigate('/teacher', { replace: true })
  }, [navigate])

  async function handleLogin(e) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/teacher/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await res.json()
      if (res.ok) {
        setTeacherToken(data.token)
        navigate(from, { replace: true })
      } else {
        setError(res.status === 401 ? '密碼錯誤，請再試' : data.error || '登入失敗')
      }
    } catch {
      setError('網路錯誤，請稍後再試')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page" style={{ maxWidth: 360, margin: '0 auto', paddingTop: '4rem' }}>
      <h1 className="page-title">👨‍🏫 老師登入</h1>
      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="請輸入密碼"
          disabled={loading}
          autoFocus
          style={{ padding: '0.6rem 0.8rem', fontSize: '1rem', borderRadius: 6, border: '1px solid #ccc' }}
        />
        {error && <p style={{ color: '#E74C3C', margin: 0 }}>{error}</p>}
        <button
          type="submit"
          className="btn-primary"
          disabled={loading || !password}
        >
          {loading ? '登入中…' : '登入'}
        </button>
      </form>
    </div>
  )
}
