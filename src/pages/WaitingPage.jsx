import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useStudent } from '../contexts/StudentContext'
import { useTTS } from '../hooks/useTTS'
import CharacterDisplay from '../components/CharacterDisplay'

const STATUS_INFO = {
  WAITING:                { label: '等待批改中',       color: '#3498DB', icon: '⏳' },
  WAITING_FOR_ANSWER_KEY: { label: '等老師上傳答案',   color: '#9B59B6', icon: '⏸️' },
  IN_PROGRESS:            { label: '批改中',           color: '#F39C12', icon: '✏️' },
  DONE:                   { label: '批改完成',         color: '#27AE60', icon: '✅' },
  BLUR:                   { label: '需要重拍',         color: '#E74C3C', icon: '📷' },
}

const POLL_INTERVAL_MS = 3000
const SLOW_POLL_INTERVAL_MS = 30000  // WAITING_FOR_ANSWER_KEY 用較長 interval
const SLOW_POLL_MAX_COUNT   = 120    // 120 × 30s = 1 小時上限

export default function WaitingPage() {
  const navigate = useNavigate()
  const { student } = useStudent()
  const { speak }   = useTTS()

  const [status,         setStatus]         = useState('WAITING')
  const [queueNum,       setQueueNum]       = useState(null)
  const [dots,           setDots]           = useState('')
  const [pollExhausted,  setPollExhausted]  = useState(false)

  // 確保同一筆 DONE/BLUR 只觸發一次 TTS + 跳頁
  const navigatedRef = useRef(false)
  // WAITING_FOR_ANSWER_KEY 累計輪詢次數（達上限後停止）
  const slowPollCountRef = useRef(0)

  // 動態等待點點
  useEffect(() => {
    const t = setInterval(() => setDots(d => d.length >= 3 ? '' : d + '.'), 600)
    return () => clearInterval(t)
  }, [])

  // Polling：每 3 秒抓該學生最新一筆 homework_status
  // 用 updated_at 排序：Make.com 完成時會 INSERT 新列（DONE），其 updated_at 比舊的 WAITING 新
  useEffect(() => {
    if (!student) return

    let timer = null
    let cancelled = false

    async function fetchLatest() {
      const { data, error } = await supabase
        .from('homework_status')
        .select('*')
        .eq('student_id', student.id)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle()

      if (cancelled || error || !data) return

      setStatus(data.status)

      if (data.status === 'DONE' && !navigatedRef.current) {
        navigatedRef.current = true
        speak(`${student.id}，你的作業批改完成了！`)
        setTimeout(() => navigate('/result', { state: { homeworkId: data.id } }), 1200)
      } else if (data.status === 'BLUR' && !navigatedRef.current) {
        navigatedRef.current = true
        speak(`${student.id}，照片需要重拍，請重新上傳。`)
        setTimeout(() => navigate('/blur'), 1200)
      } else if (data.status === 'WAITING_FOR_ANSWER_KEY') {
        slowPollCountRef.current += 1
        if (slowPollCountRef.current >= SLOW_POLL_MAX_COUNT) {
          // 等待超過 1 小時，停止輪詢、顯示提示讓使用者手動刷新
          setPollExhausted(true)
          return
        }
        timer = setTimeout(fetchLatest, SLOW_POLL_INTERVAL_MS)
      } else if (data.status === 'WAITING' || data.status === 'IN_PROGRESS') {
        // 持續輪詢直到 DONE / BLUR
        timer = setTimeout(fetchLatest, POLL_INTERVAL_MS)
      }
    }

    fetchLatest()

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [student, navigate, speak])

  // 隊列人數模擬
  useEffect(() => {
    async function getQueue() {
      const { count } = await supabase
        .from('homework_status')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'WAITING')
      setQueueNum(count || 0)
    }
    getQueue()
    const t = setInterval(getQueue, 10000)
    return () => clearInterval(t)
  }, [])

  if (!student) {
    return <div className="page"><p>請先選擇學生。</p></div>
  }

  const info = STATUS_INFO[status] || STATUS_INFO.WAITING

  return (
    <div className="page waiting-page">
      <div className="waiting-header">
        <h1 style={{ color: info.color }}>{info.icon} {info.label}{dots}</h1>
      </div>

      <div className="waiting-char">
        <CharacterDisplay
          game={student.current_game}
          character={student.current_character}
          gender={student.current_gender}
          points={student.game_points}
          action="idle"
          size={180}
          className="anim-float"/>
      </div>

      <div className="waiting-status-card" style={{ borderColor: info.color }}>
        <div className="waiting-student">{student.id}</div>
        <div className="waiting-status-text" style={{ color: info.color }}>{info.label}</div>
        {queueNum !== null && (
          <div className="waiting-queue">
            目前有 <strong>{queueNum}</strong> 份作業等待批改
          </div>
        )}
        <div className="waiting-bar">
          {['WAITING','IN_PROGRESS','DONE'].map((s, i) => (
            <div key={s} className={`wb-step ${status === s || (s === 'WAITING' && status === 'WAITING_FOR_ANSWER_KEY') || (s === 'DONE' && status === 'DONE') ? 'active' : ''} ${
              (s === 'WAITING' && ['IN_PROGRESS','DONE'].includes(status)) ||
              (s === 'IN_PROGRESS' && status === 'DONE') ? 'done' : ''}`}>
              {STATUS_INFO[s].icon}
              <span>{STATUS_INFO[s].label}</span>
            </div>
          ))}
        </div>
      </div>

      {pollExhausted && (
        <div className="waiting-poll-exhausted">
          ⏰ 等待時間較長，請手動刷新頁面查看最新狀態
        </div>
      )}

      {status === 'DONE' && (
        <div className="waiting-done-msg anim-pop">
          批改完成！正在前往結果頁...
        </div>
      )}

      {status === 'BLUR' && (
        <div className="waiting-blur-msg anim-pop">
          需要重拍！正在前往退件頁...
        </div>
      )}

      <button className="btn-back" onClick={() => navigate('/')}>← 返回首頁</button>
    </div>
  )
}
