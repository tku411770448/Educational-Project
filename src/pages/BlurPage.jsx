import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStudent } from '../contexts/StudentContext'
import { useTTS }     from '../hooks/useTTS'

export default function BlurPage() {
  const navigate = useNavigate()
  const { student } = useStudent()
  const { speak }   = useTTS()

  useEffect(() => {
    if (student) speak(`${student.id}，照片太模糊了，請重新拍一張清楚的照片喔！`)
  }, [student, speak])

  return (
    <div className="page blur-page">
      <h1 className="page-title">📷 照片需要重拍</h1>

      <div className="blur-illustration">
        <svg viewBox="0 0 220 200" width="220" height="200">
          <rect x="20" y="20" width="180" height="140" rx="8" fill="#34495E"/>
          <rect x="30" y="30" width="160" height="120" rx="4" fill="#2C3E50"/>
          {/* 模糊內容 */}
          <text x="110" y="80" textAnchor="middle" fontSize="14" fill="#666"
            style={{filter:'blur(3px)'}}>模糊作業</text>
          <text x="110" y="105" textAnchor="middle" fontSize="14" fill="#666"
            style={{filter:'blur(3px)'}}>看不清楚</text>
          {/* 警告 */}
          <circle cx="110" cy="170" r="20" fill="#E74C3C" className="anim-pulse-warn"/>
          <text x="110" y="178" textAnchor="middle" fontSize="22" fill="white" fontWeight="bold">!</text>
        </svg>
      </div>

      <div className="blur-tips">
        <h3>📸 拍照小撇步</h3>
        <div className="tip-grid">
          <div className="tip-card">
            <div className="tip-emoji">💡</div>
            <div className="tip-title">光線充足</div>
            <div className="tip-desc">在明亮的地方拍照，避免昏暗</div>
          </div>
          <div className="tip-card">
            <div className="tip-emoji">📏</div>
            <div className="tip-title">拍正並對齊</div>
            <div className="tip-desc">手機對準作業，避免歪斜</div>
          </div>
          <div className="tip-card">
            <div className="tip-emoji">✋</div>
            <div className="tip-title">手要穩</div>
            <div className="tip-desc">兩手扶穩手機，不要晃動</div>
          </div>
          <div className="tip-card">
            <div className="tip-emoji">🌑</div>
            <div className="tip-title">避免陰影</div>
            <div className="tip-desc">不要讓自己的影子蓋住作業</div>
          </div>
        </div>
      </div>

      <button className="btn-primary big" onClick={() => navigate('/upload')}>
        重新上傳 📷
      </button>
      <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>
    </div>
  )
}
