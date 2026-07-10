import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import {
  ENEMIES, getCharConfig, getRebirthTitle,
  calcRebirthKeep, getWeeklyEnemy,
} from '../config/games.config'
import EnemySVG from '../components/enemies/EnemySVG'
import CharacterDisplay from '../components/CharacterDisplay'

const STATUS_CSS = {
  none:                   '#BDC3C7',
  WAITING:                '#3498DB',
  WAITING_FOR_ANSWER_KEY: '#9B59B6',
  IN_PROGRESS:            '#F39C12',
  DONE:                   '#27AE60',
  BLUR:                   '#E74C3C',
}

export default function TeacherPage() {
  const navigate = useNavigate()
  const [allStudents, setAllStudents] = useState([])
  const [allHomework, setAllHomework] = useState([])
  const [activeEvent, setActiveEvent] = useState(null)
  const [editing,     setEditing]     = useState(null)  // homeworkId for grading

  const [scoreInput,  setScoreInput]  = useState(8)
  const [resultText,  setResultText]  = useState('')

  // 載入資料
  const loadAll = useCallback(async () => {
    const { data: students } = await supabase.from('students').select('*').eq('is_active', true).order('id', { ascending: true })
    const { data: hwData }   = await supabase
      .from('homework_status').select('*').order('created_at', { ascending: false }).limit(50)
    const { data: events }   = await supabase
      .from('weekly_event').select('*').order('week_date', { ascending: false }).limit(5)
    setAllStudents(students || [])
    setAllHomework(hwData   || [])
    setActiveEvent((events && events[0]) || null)
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  // Realtime
  useEffect(() => {
    const ch1 = supabase.channel('teacher-students')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, loadAll)
      .subscribe()
    const ch2 = supabase.channel('teacher-homework')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'homework_status' }, loadAll)
      .subscribe()
    const ch3 = supabase.channel('teacher-event')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'weekly_event' }, loadAll)
      .subscribe()
    return () => {
      supabase.removeChannel(ch1); supabase.removeChannel(ch2); supabase.removeChannel(ch3)
    }
  }, [loadAll])

  // 取得每位學生最新一張作業狀態
  function latestHwOf(studentId) {
    return allHomework.find(h => h.student_id === studentId)
  }

  // 待批改清單（status 不是 DONE 也不是 BLUR）
  const pendingHomework = allHomework.filter(h => h.status !== 'DONE' && h.status !== 'BLUR')

  // 待批准轉生
  const pendingRebirths = allStudents.filter(s => s.rebirth_pending && !s.rebirth_approved)

  // 統計
  const today    = new Date().toISOString().slice(0, 10)
  const todayHw  = allHomework.filter(h => h.created_at?.slice(0,10) === today)
  const doneToday = todayHw.filter(h => h.status === 'DONE')
  const blurToday = todayHw.filter(h => h.status === 'BLUR')
  const avgScore  = doneToday.length
    ? (doneToday.reduce((s, h) => s + (h.score || 0), 0) / doneToday.length).toFixed(1)
    : '—'

  // ── 操作 ──

  async function handleGrade(homeworkId) {
    if (!homeworkId) return
    await supabase.from('homework_status')
      .update({ status: 'IN_PROGRESS' }).eq('id', homeworkId)
    setEditing(homeworkId)
    const hw = allHomework.find(h => h.id === homeworkId)
    setScoreInput(hw?.score || 8)
    setResultText(hw?.result || '')
  }

  async function submitGrade() {
    if (!editing) return
    await supabase.from('homework_status').update({
      status: 'DONE',
      score:  scoreInput,
      result: resultText,
    }).eq('id', editing)
    setEditing(null)
    setResultText('')
  }

  async function rejectBlur(homeworkId) {
    await supabase.from('homework_status')
      .update({ status: 'BLUR', result: '照片太模糊了' }).eq('id', homeworkId)
  }

  async function approveRebirth(studentId) {
    await supabase.from('students').update({ rebirth_approved: true }).eq('id', studentId)
  }

  async function holdRebirth(studentId) {
    await supabase.from('students').update({ rebirth_pending: false }).eq('id', studentId)
  }

  // ── 週五活動 ──

  const isFridayToday = new Date().getDay() === 5
  const todayWeekDate = today

  async function startEvent() {
    const enemy = getWeeklyEnemy(todayWeekDate)
    // 如果今天已有活動，直接啟用
    let evt = activeEvent
    if (!evt || evt.week_date !== todayWeekDate) {
      const { data } = await supabase.from('weekly_event').insert({
        week_date:  todayWeekDate,
        enemy_type: enemy.id,
        max_hp:     enemy.hp,
        current_hp: enemy.hp,
        questions:  generateSampleQuestions(),
        is_active:  true,
      }).select().single()
      evt = data
    } else {
      await supabase.from('weekly_event')
        .update({ is_active: true, current_hp: evt.max_hp || enemy.hp, correct_count: 0, event_result: null })
        .eq('id', evt.id)
    }
    loadAll()
  }

  async function answerCorrect() {
    if (!activeEvent) return
    const damage = 20
    const newHp  = Math.max(0, (activeEvent.current_hp || 100) - damage)
    await supabase.from('weekly_event').update({
      current_hp:    newHp,
      correct_count: (activeEvent.correct_count || 0) + 1,
    }).eq('id', activeEvent.id)
  }

  async function answerWrong() {
    if (!activeEvent) return
    const newHp = Math.min(activeEvent.max_hp || 100, (activeEvent.current_hp || 100) + 5)
    await supabase.from('weekly_event').update({ current_hp: newHp }).eq('id', activeEvent.id)
  }

  async function endEvent(success) {
    if (!activeEvent) return
    const reward = success ? prompt('輸入要發放給全班的點數（1-20）：', '5') : '0'
    const rewardN = Math.max(0, Math.min(20, parseInt(reward) || 0))

    await supabase.from('weekly_event').update({
      is_active:     false,
      reward_points: rewardN,
      event_result:  success ? 'success' : 'fail',
    }).eq('id', activeEvent.id)

    if (success && rewardN > 0) {
      // 全班加分
      for (const s of allStudents) {
        await supabase.from('students')
          .update({ game_points: Math.min(200, (s.game_points || 0) + rewardN) })
          .eq('id', s.id)
      }
    }
    loadAll()
  }

  return (
    <div className="page teacher-page">
      <div className="teacher-header">
        <h1>👨‍🏫 老師看板</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-back" onClick={() => navigate('/teacher/students')}>📋 學生名冊</button>
          <button className="btn-back" onClick={() => navigate('/teacher/answer-keys')}>📄 標準答案</button>
          <button className="btn-back" onClick={() => navigate('/')}>返回首頁</button>
        </div>
      </div>

      {/* ── 轉生審核區 ── */}
      {pendingRebirths.length > 0 && (
        <section className="rebirth-review-section">
          <h2>🌟 轉生審核 ({pendingRebirths.length} 筆)</h2>
          <div className="rebirth-review-grid">
            {pendingRebirths.map(s => {
              const next = s.total_rebirth_count + 1
              const keep = calcRebirthKeep(s.game_points, next, false, 0)
              return (
                <div key={s.id} className="rebirth-review-card">
                  <CharacterDisplay
                    game={s.current_game} character={s.current_character}
                    gender={s.current_gender} points={s.game_points} size={80}/>
                  <div className="rrc-info">
                    <div className="rrc-name">{s.id}</div>
                    <div>目前點數：<strong>{s.game_points}</strong></div>
                    <div>第 <strong>{next}</strong> 次轉生</div>
                    <div>預計保留：<strong>{keep}</strong> 點</div>
                  </div>
                  <div className="rrc-btns">
                    <button className="btn-approve" onClick={() => approveRebirth(s.id)}>✓ 批准</button>
                    <button className="btn-hold"    onClick={() => holdRebirth(s.id)}>暫緩</button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ── 全班格狀進度 ── */}
      <section>
        <h2>📊 全班進度</h2>
        <div className="class-grid">
          {allStudents.map(s => {
            const hw   = latestHwOf(s.id)
            const stat = hw?.status || 'none'
            return (
              <div key={s.id} className="class-cell" style={{ background: STATUS_CSS[stat] + '22', borderColor: STATUS_CSS[stat] }}>
                <div className="cell-name">{s.id}</div>
                <CharacterDisplay
                  game={s.current_game} character={s.current_character}
                  gender={s.current_gender} points={s.game_points} size={70}/>
                <div className="cell-status" style={{ color: STATUS_CSS[stat] }}>
                  {stat === 'none' ? '未上傳' : stat === 'WAITING' ? '等待中' :
                    stat === 'WAITING_FOR_ANSWER_KEY' ? '等答案' :
                    stat === 'IN_PROGRESS' ? '批改中' : stat === 'DONE' ? '已完成' : '需重拍'}
                </div>
                <div className="cell-pts">{s.game_points} 點</div>
                {s.total_rebirth_count > 0 && (
                  <div className="cell-stars">{'⭐'.repeat(Math.min(s.total_rebirth_count, 5))}</div>
                )}
                {s.hero_roster?.length > 0 && (
                  <div className="cell-heroes">英雄 ×{s.hero_roster.length}</div>
                )}
                {hw && (hw.status === 'WAITING' || hw.status === 'IN_PROGRESS') && (
                  <div className="cell-actions">
                    <button onClick={() => handleGrade(hw.id)}>批改</button>
                    <button onClick={() => rejectBlur(hw.id)}>退件</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* ── 批改面板 ── */}
      {editing && (
        <div className="modal-overlay" onClick={() => setEditing(null)}>
          <div className="grade-modal" onClick={e => e.stopPropagation()}>
            <h3>批改作業</h3>
            <label>分數（1-10）：</label>
            <input type="number" min="1" max="10" value={scoreInput}
              onChange={e => setScoreInput(parseInt(e.target.value) || 0)}/>
            <label>批改文字：</label>
            <textarea rows={4} value={resultText}
              onChange={e => setResultText(e.target.value)}
              placeholder="例如：很棒！繼續加油！"/>
            <div className="modal-btns">
              <button className="btn-primary" onClick={submitGrade}>送出批改</button>
              <button className="btn-back" onClick={() => setEditing(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      {/* ── 待批改清單 ── */}
      {pendingHomework.length > 0 && (
        <section>
          <h2>📥 待批改 ({pendingHomework.length})</h2>
          <div className="pending-list">
            {pendingHomework.map(hw => (
              <div key={hw.id} className="pending-item">
                <div>{hw.student_id} - <span style={{color: STATUS_CSS[hw.status]}}>{hw.status}</span></div>
                <div className="pending-actions">
                  <button onClick={() => handleGrade(hw.id)}>批改</button>
                  <button onClick={() => rejectBlur(hw.id)}>退件</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 週五活動控制區 ── */}
      <section className="friday-section">
        <h2>🎉 週五班級活動 {isFridayToday && <span className="badge">今天是週五！</span>}</h2>
        {!activeEvent || !activeEvent.is_active ? (
          <div className="event-control">
            <p>本週惡勢力：<strong>{getWeeklyEnemy(todayWeekDate).name}</strong></p>
            <button className="btn-primary" onClick={startEvent}>🚀 開始活動</button>
            {activeEvent?.event_result && (
              <p>上次結果：{activeEvent.event_result === 'success' ? '✅ 成功' : '❌ 失敗'}</p>
            )}
          </div>
        ) : (
          <ActiveEventPanel event={activeEvent} onCorrect={answerCorrect} onWrong={answerWrong} onEnd={endEvent}/>
        )}
      </section>

      {/* ── 統計 ── */}
      <section className="stats-section">
        <h2>📈 今日統計</h2>
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-num">{doneToday.length}</div><div>完成數</div></div>
          <div className="stat-card"><div className="stat-num">{avgScore}</div><div>平均分數</div></div>
          <div className="stat-card"><div className="stat-num">{blurToday.length}</div><div>退件數</div></div>
          <div className="stat-card"><div className="stat-num">{pendingHomework.length}</div><div>待批改</div></div>
        </div>
      </section>
    </div>
  )
}

// ─── 活動進行中面板 ───
function ActiveEventPanel({ event, onCorrect, onWrong, onEnd }) {
  const [questionIdx, setQuestionIdx] = useState(0)
  const questions = event.questions || []
  const current   = questions[questionIdx]

  return (
    <div className="active-event-panel">
      <div className="event-enemy-preview">
        <EnemySVG enemyId={event.enemy_type} hp={event.current_hp || 0}/>
      </div>

      <div className="event-question-area">
        <div className="event-q-num">第 {questionIdx + 1} 題 / 共 {questions.length} 題</div>
        {current ? (
          <>
            <h3 className="event-q-text">{current.q}</h3>
            <div className="event-q-options">
              {current.options?.map((opt, i) => (
                <div key={i} className="event-opt">{String.fromCharCode(65+i)}. {opt}</div>
              ))}
            </div>
            <div className="event-q-answer">正解：{current.answer}</div>
          </>
        ) : (
          <p>尚未生成題目</p>
        )}

        <div className="event-q-btns">
          <button className="btn-correct" onClick={() => { onCorrect(); setQuestionIdx(i => Math.min(questions.length - 1, i + 1)) }}>多數答對 ✓</button>
          <button className="btn-wrong"   onClick={() => { onWrong();   setQuestionIdx(i => Math.min(questions.length - 1, i + 1)) }}>多數答錯 ✗</button>
        </div>

        <div className="event-q-end">
          <p>正確：<strong>{event.correct_count}</strong> 題</p>
          <button className="btn-success" onClick={() => onEnd(true)}>✅ 結束（成功）</button>
          <button className="btn-back"    onClick={() => onEnd(false)}>結束（失敗）</button>
        </div>
      </div>
    </div>
  )
}

// 範例題目（實際上應由 Claude API 生成）
function generateSampleQuestions() {
  return [
    { q: '下列哪個字注音是「ㄓㄨㄥ」？', options: ['鐘','風','花','雨'], answer: 'A. 鐘' },
    { q: '一年有幾個月？', options: ['10','11','12','13'], answer: 'C. 12' },
    { q: '下列哪個是動詞？', options: ['美麗','跑步','藍色','大象'], answer: 'B. 跑步' },
    { q: '5 + 7 = ?', options: ['11','12','13','14'], answer: 'B. 12' },
    { q: '台灣的首都是？', options: ['高雄','台中','台北','台南'], answer: 'C. 台北' },
  ]
}
