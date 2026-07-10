import { useEffect, useState } from 'react'

// 點數飛入動畫元件
export default function PointsAnimation({ pts = 0, onDone }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    if (!pts) return
    const t = setTimeout(() => { setVisible(false); onDone?.() }, 1800)
    return () => clearTimeout(t)
  }, [pts, onDone])

  if (!visible || !pts) return null

  return (
    <div className="pts-anim-wrap">
      <div className="pts-anim">+{pts} 點！</div>
      {/* 小星星 */}
      {[...Array(6)].map((_, i) => (
        <div key={i} className="pts-star"
          style={{
            '--angle': `${i * 60}deg`,
            '--dist': `${50 + Math.random() * 30}px`,
            animationDelay: `${i * 0.08}s`,
          }}>
          ⭐
        </div>
      ))}
    </div>
  )
}
