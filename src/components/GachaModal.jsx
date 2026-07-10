import { useState, useEffect } from 'react'
import { useStudent } from '../contexts/StudentContext'
import { supabase }   from '../lib/supabase'
import { GACHA_NORMAL, GACHA_PREMIUM } from '../config/games.config'

function rollGacha(cfg) {
  const total  = cfg.results.reduce((s, r) => s + r.weight, 0)
  let rand     = Math.random() * total
  for (const r of cfg.results) {
    rand -= r.weight
    if (rand <= 0) return r
  }
  return cfg.results[cfg.results.length - 1]
}

function rollPoints(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export default function GachaModal({ onClose, initialType = null }) {
  const { student, updateStudent, reload } = useStudent()
  const [phase,    setPhase]    = useState('idle')   // idle/spinning/cracking/reveal/done
  const [result,   setResult]   = useState(null)
  const [earned,   setEarned]   = useState(0)
  const [gachaType, setType]    = useState(null)
  const [autoTriggered, setAutoTriggered] = useState(false)

  const today = new Date().toISOString().slice(0, 10)
  const normalLeft   = GACHA_NORMAL.dailyLimit   - (student?.gacha_count_today   || 0)
  const premiumLeft  = GACHA_PREMIUM.dailyLimit  - (student?.gacha_premium_today || 0)
  const pts          = student?.game_points || 0

  // ── 若帶入 initialType，自動扭一次 ──
  useEffect(() => {
    if (initialType && !autoTriggered && student) {
      setAutoTriggered(true)
      // 短暫延遲讓 modal 先渲染完
      setTimeout(() => doGacha(initialType), 200)
    }
  }, [initialType, student, autoTriggered])  // eslint-disable-line

  async function doGacha(type) {
    const cfg       = type === 'normal' ? GACHA_NORMAL : GACHA_PREMIUM
    const countKey  = type === 'normal' ? 'gacha_count_today' : 'gacha_premium_today'
    const dailyLeft = type === 'normal' ? normalLeft : premiumLeft

    if (pts < cfg.price)     return alert(`點數不足！需要 ${cfg.price} 點`)
    if (dailyLeft <= 0)      return alert('今日次數已用完！')

    setType(type)
    setPhase('spinning')

    const res = rollGacha(cfg)
    let earnedPts = 0

    if (res.type === 'points') {
      earnedPts = rollPoints(res.min, res.max)
    }

    // 寫入日誌
    await supabase.from('gacha_log').insert({
      student_id:   student.id,
      gacha_type:   type,
      result_rarity: res.rarity,
      result_item:  res.type === 'points' ? `+${earnedPts}點` : res.item,
      points_spent: cfg.price,
    })

    // 更新點數和次數
    const newPts = Math.max(0, pts - cfg.price) + earnedPts
    const updates = {
      game_points:   newPts,
      last_gacha_reset: today,
    }
    if (student.last_gacha_reset !== today) {
      updates.gacha_count_today  = 0
      updates.gacha_premium_today = 0
    }
    if (type === 'normal') updates.gacha_count_today  = (student.gacha_count_today  || 0) + 1
    else                   updates.gacha_premium_today = (student.gacha_premium_today || 0) + 1

    setTimeout(() => setPhase('cracking'), 1000)
    setTimeout(() => {
      setResult(res)
      setEarned(earnedPts)
      setPhase('reveal')
      updateStudent(updates)
    }, 2000)
    setTimeout(() => setPhase('done'), 3200)
  }

  return (
    <div className="modal-overlay" onClick={phase === 'done' || phase === 'idle' ? onClose : undefined}>
      <div className="gacha-modal" onClick={e => e.stopPropagation()}>
        <h2>🎰 扭蛋機</h2>

        {/* 扭蛋動畫區 */}
        <div className={`gacha-ball-wrap ${phase}`}>
          {phase === 'idle' && <div className="gacha-ball idle">🎉</div>}
          {phase === 'spinning' && <div className="gacha-ball spinning">🌀</div>}
          {phase === 'cracking' && <div className="gacha-ball cracking">💥</div>}
          {phase === 'reveal' && result && (
            <div className={`gacha-ball reveal rarity-${result.rarity === '神話獎' ? 'myth' : result.rarity === '稀有獎' ? 'rare' : 'normal'}`}>
              {result.type === 'points' ? `+${earned}点` : result.item}
              {result.rarity === '神話獎' && (
                <div className="rainbow-glow anim-rainbow-burst"/>
              )}
            </div>
          )}
          {phase === 'done' && result && (
            <div className="gacha-result-card">
              <div className={`rarity-badge ${result.rarity}`}>{result.rarity}</div>
              <div className="result-main">
                {result.type === 'points' ? `+${earned} 點！` : `🎁 ${result.item}`}
              </div>
              <p className="result-label">{result.label}</p>
            </div>
          )}
        </div>

        {/* 選擇區（initialType 模式下不顯示） */}
        {!initialType && (phase === 'idle' || phase === 'done') && (
          <div className="gacha-btns">
            <div className="gacha-option">
              <div className="gacha-title">普通扭蛋</div>
              <div className="gacha-sub">好運50% / 保底50%</div>
              <div className="gacha-price">{GACHA_NORMAL.price} 點</div>
              <div className="gacha-limit">今日剩餘 {Math.max(0, normalLeft)} 次</div>
              <button
                className={`gacha-btn ${pts < GACHA_NORMAL.price || normalLeft <= 0 ? 'disabled' : ''}`}
                onClick={() => doGacha('normal')}
                disabled={pts < GACHA_NORMAL.price || normalLeft <= 0}>
                {pts < GACHA_NORMAL.price ? `差 ${GACHA_NORMAL.price - pts} 點` : normalLeft <= 0 ? '今日已滿' : '扭一下！'}
              </button>
            </div>

            <div className="gacha-option premium">
              <div className="gacha-title">✨ 大型扭蛋</div>
              <div className="gacha-sub">神話5%・稀有15%・保底30%</div>
              <div className="gacha-price">{GACHA_PREMIUM.price} 點</div>
              <div className="gacha-limit">今日剩餘 {Math.max(0, premiumLeft)} 次</div>
              <button
                className={`gacha-btn premium-btn ${pts < GACHA_PREMIUM.price || premiumLeft <= 0 ? 'disabled' : ''}`}
                onClick={() => doGacha('premium')}
                disabled={pts < GACHA_PREMIUM.price || premiumLeft <= 0}>
                {pts < GACHA_PREMIUM.price ? `差 ${GACHA_PREMIUM.price - pts} 點` : premiumLeft <= 0 ? '今日已滿' : '豪擲一次！'}
              </button>
            </div>
          </div>
        )}

        <button className="modal-close" onClick={onClose}>✕ 關閉</button>
      </div>
    </div>
  )
}
