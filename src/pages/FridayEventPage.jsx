import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useStudent } from '../contexts/StudentContext'
import { ENEMIES } from '../config/games.config'
import EnemySVG from '../components/enemies/EnemySVG'
import CharacterDisplay from '../components/CharacterDisplay'

export default function FridayEventPage() {
  const navigate = useNavigate()
  const { student } = useStudent()
  const [event,    setEvent]    = useState(null)
  const [prevHp,   setPrevHp]   = useState(null)
  const [hurtAnim, setHurtAnim] = useState(false)
  const [attackAnim, setAttackAnim] = useState(false)
  const [showReward, setShowReward] = useState(false)

  // 載入當前活動
  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('weekly_event')
        .select('*')
        .order('week_date', { ascending: false })
        .limit(1)
        .single()
      if (data) setEvent(data)
    }
    load()
  }, [])

  // Realtime 訂閱活動變化
  useEffect(() => {
    const ch = supabase.channel('event-watch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'weekly_event' }, p => {
        const newEvt = p.new
        if (event && newEvt.current_hp !== event.current_hp) {
          if (newEvt.current_hp < event.current_hp) {
            setHurtAnim(true)
            setTimeout(() => setHurtAnim(false), 800)
          } else {
            setAttackAnim(true)
            setTimeout(() => setAttackAnim(false), 800)
          }
        }
        if (newEvt.is_active === false && newEvt.event_result === 'success' && newEvt.reward_points > 0) {
          setShowReward(true)
          setTimeout(() => setShowReward(false), 4000)
        }
        setPrevHp(event?.current_hp)
        setEvent(newEvt)
      })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [event])

  if (!event) {
    return (
      <div className="page friday-page">
        <h1>🎉 週五活動</h1>
        <p>尚未開始活動，等待老師啟動...</p>
        <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>
      </div>
    )
  }

  const enemy = ENEMIES.find(e => e.id === event.enemy_type) || ENEMIES[0]
  const success = event.event_result === 'success'
  const fail    = event.event_result === 'fail'

  return (
    <div className="page friday-page">
      <h1 className="page-title">⚡ 週五班級對戰 ⚡</h1>

      <div className="friday-enemy-card">
        <h2 className={`enemy-name ${hurtAnim ? 'shake' : ''}`}>{enemy.emoji} {enemy.name} 來襲！</h2>
        <div className={`enemy-svg-wrap ${hurtAnim ? 'anim-enemy-hurt' : ''} ${attackAnim ? 'anim-enemy-attack' : ''}`}>
          <EnemySVG enemyId={enemy.id} hp={event.current_hp ?? 100} isAttacking={attackAnim}/>
        </div>
      </div>

      <div className="friday-status">
        <div className="status-card">
          <div className="status-num">{event.correct_count || 0}</div>
          <div>已答對</div>
        </div>
        <div className="status-card">
          <div className="status-num">{event.current_hp || 0}</div>
          <div>敵人 HP</div>
        </div>
      </div>

      {/* 學生角色排排站 */}
      {student && (
        <div className="friday-students">
          <CharacterDisplay
            game={student.current_game}
            character={student.current_character}
            gender={student.current_gender}
            points={student.game_points}
            action={attackAnim ? 'rainbow_burst' : null}
            size={140}/>
          <p>{student.id}：聽老師喊舉手作答！</p>
        </div>
      )}

      {/* 結果顯示 */}
      {fail && (
        <div className="event-end-overlay anim-pop">
          <h1>下次再來吧！😔</h1>
          <p>{enemy.name}先離開了...</p>
        </div>
      )}

      {showReward && success && (
        <div className="event-reward-overlay anim-pop">
          <div className="reward-banner">
            <h1>🎉 成功擊敗！</h1>
            <div className="reward-points">+{event.reward_points} 點</div>
            <p>老師發放了獎勵！</p>
            {/* 飛入動畫 */}
            <div className="rainbow-glow anim-rainbow-burst"/>
          </div>
        </div>
      )}

      <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>
    </div>
  )
}
