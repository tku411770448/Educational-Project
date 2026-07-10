import { useEffect, useState, useRef } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase }   from '../lib/supabase'
import { useStudent } from '../contexts/StudentContext'
import { useTTS }     from '../hooks/useTTS'
import CharacterDisplay from '../components/CharacterDisplay'
import ProgressBar      from '../components/ProgressBar'
import PointsAnimation  from '../components/PointsAnimation'
import GachaModal       from '../components/GachaModal'
import InventoryDisplay from '../components/InventoryDisplay'
import {
  calcPoints, getStage, getCharConfig, REBIRTH_THRESHOLD,
  GACHA_NORMAL, GACHA_PREMIUM,
} from '../config/games.config'

const SCORE_COMMENTS = {
  10: '完美！滿分！🎉 太厲害了！',
  9:  '很棒！幾乎完美！💪',
  8:  '不錯！繼續加油！😊',
  7:  '還可以，下次更好！',
  6:  '及格了，努力一點！',
  5:  '剛好及格，要加油喔！',
  4:  '再努力一下！💪',
  3:  '要更認真喔！',
  2:  '需要加強，下次繼續！',
  1:  '要更加努力！',
}

// result jsonb 分三類處理（new jsonb / legacy text wrapper / 不認識結構）
// 注意：
// - DB 存的「新版」是內層結構（直接 { mode, questions, summary }），沒有外層 wrapper
// - Make.com Supabase connector 寫 jsonb 欄位時會 stringify，所以可能拿到 string，需先 JSON.parse
// - is_uncalibrated 從 homework_status 表的扁平欄位拿（不在 result jsonb 內）
function classifyResult(raw, hwData) {
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return { kind: 'invalid' }
    }
  }

  if (!raw || typeof raw !== 'object') return { kind: 'invalid' }
  if (raw.legacy === true) return { kind: 'legacy', text: raw.text ?? '' }
  if (typeof raw.mode === 'string' && Array.isArray(raw.questions)) {
    return {
      kind: 'new',
      mode: raw.mode,
      summary: raw.summary ?? '',
      questions: raw.questions,
      isUncalibrated: !!hwData?.is_uncalibrated,
    }
  }
  return { kind: 'invalid' }
}

// 防呆：Claude 可能回字串或陣列（例如 circle_correct 多選）
function renderAnswer(a) {
  return Array.isArray(a) ? a.join(', ') : (a ?? '')
}

const MODE_BADGE = {
  with_questions: { label: '已對應標準答案',          kind: 'ok' },
  answers_only:   { label: '已對應標準答案（僅答案）', kind: 'ok' },
  no_answer_key:  { label: '⚠ 未校準批改',           kind: 'warn' },
}

const UNCAL_BADGE = {
  label: '⚠ 未校準批改',
  kind: 'warn',
  sub: '本次批改未對應到標準答案，分數僅供參考，請老師確認',
}

function GradingDisplay({ result, hwData }) {
  const c = classifyResult(result, hwData)

  if (c.kind === 'invalid') {
    return (
      <div className="result-detail-data-error">
        ⚠️ 批改資料異常，請聯絡老師
      </div>
    )
  }

  if (c.kind === 'legacy') {
    return (
      <div className="result-detail-legacy">
        <span className="result-detail-legacy-tag">舊版批改</span>
        <div className="result-detail-legacy-text">{c.text}</div>
      </div>
    )
  }

  // new — 決定要走 ok 還是 warn badge
  const modeBadge = MODE_BADGE[c.mode]
  const isOk = !c.isUncalibrated && modeBadge?.kind === 'ok'
  const badge = isOk ? modeBadge : UNCAL_BADGE

  return (
    <>
      {c.summary && (
        <div className="result-detail-summary">
          <strong>老師的話：</strong>{c.summary}
        </div>
      )}

      <div className={`result-detail-block ${isOk ? 'result-detail-mode-ok' : 'result-detail-mode-warn'}`}>
        <div className="result-detail-mode-title">{badge.label}</div>
        {badge.sub && <div className="result-detail-mode-sub">{badge.sub}</div>}
      </div>

      {c.questions.length > 0 && (
        <div className="result-detail-questions">
          {c.questions.map((q, i) => {
            const ok = q.is_correct === true
            return (
              <div key={i} className={`result-detail-q-card ${ok ? 'correct' : 'incorrect'}`}>
                <div className="result-detail-q-header">
                  <span className="result-detail-q-number">題 {q.number ?? '?'}</span>
                  <span className="result-detail-q-side">
                    <span className={`result-detail-q-mark ${ok ? 'correct' : 'incorrect'}`}>
                      {ok ? '✓' : '✗'}
                    </span>
                    <span className="result-detail-q-points">
                      {q.points_earned ?? 0}/{q.points_possible ?? 0}
                    </span>
                  </span>
                </div>
                <div className="result-detail-q-answer">
                  學生答案：
                  <span className={ok ? 'ans-correct' : 'ans-wrong'}>
                    {renderAnswer(q.student_answer) || '—'}
                  </span>
                </div>
                {!ok && (
                  <div className="result-detail-q-answer">
                    正確答案：
                    <span className="ans-correct">{renderAnswer(q.correct_answer) || '—'}</span>
                  </div>
                )}
                {q.feedback && (
                  <div className="result-detail-q-feedback">{q.feedback}</div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

export default function ResultPage() {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { student, addPoints, reload } = useStudent()
  const { speak } = useTTS()

  const homeworkId = location.state?.homeworkId

  const [hwData,      setHwData]      = useState(null)
  const [ptsResult,   setPtsResult]   = useState(null)
  const [showPts,     setShowPts]     = useState(false)
  const [gachaType,   setGachaType]   = useState(null)  // null/'normal'/'premium'
  const [charAction,  setCharAction]  = useState(null)
  const [processed,   setProcessed]   = useState(false)
  const processRef = useRef(false)

  // Realtime 訂閱（防止批改完成後跳頁延遲）
  useEffect(() => {
    if (!homeworkId) return
    async function load() {
      const { data } = await supabase
        .from('homework_status')
        .select('*')
        .eq('id', homeworkId)
        .single()
      if (data && data.status === 'DONE') setHwData(data)
    }
    load()

    const ch = supabase.channel(`hw-result-${homeworkId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'homework_status',
        filter: `id=eq.${homeworkId}` }, p => {
        if (p.new.status === 'DONE') setHwData(p.new)
      }).subscribe()
    return () => supabase.removeChannel(ch)
  }, [homeworkId])

  // 加點、動畫、TTS
  useEffect(() => {
    if (!hwData || !student || processRef.current) return
    processRef.current = true
    setProcessed(true)

    const score = hwData.score
    async function process() {
      const result = await addPoints(score)
      setPtsResult(result)
      setShowPts(true)

      // 決定角色技能動畫
      if (score === 10) setCharAction('rainbow_burst')
      else if (score >= 8) setCharAction('paw_stamp')
      else if (score <= 4) setCharAction('comfort')
      else setCharAction('tsundere')

      // TTS（只念分數、不念 summary；summary 太長會延遲使用者體驗）
      setTimeout(() => speak(`${student.id}，這次得${score}分。繼續加油！`), 300)

      await reload()
    }
    process()
  }, [hwData, student])  // eslint-disable-line

  // ── DEBUG：印出關鍵狀態，確認 game_points 正確讀取 ──
  useEffect(() => {
    if (student) {
      console.log('[ResultPage] student state:', {
        id:                student.id,
        game_points:       student.game_points,
        REBIRTH_THRESHOLD,
        reachedMax:        student.game_points >= REBIRTH_THRESHOLD,
        rebirth_pending:   student.rebirth_pending,
        rebirth_approved:  student.rebirth_approved,
        unlocked_myth:     student.unlocked_myth,
      })
    }
  }, [student])

  // 若已達頂標且老師已批准，自動 reload 確保最新狀態
  useEffect(() => {
    if (!student) return
    const ch = supabase.channel(`rebirth-check-${student.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'students',
        filter: `id=eq.${student.id}` }, p => {
        // 不再自動跳頁，讓三個選項按鈕在 result 頁面顯示
      }).subscribe()
    return () => supabase.removeChannel(ch)
  }, [student, navigate])

  if (!student || !hwData) {
    return (
      <div className="page result-page">
        <div className="loading-spin">⏳</div>
        <p>載入批改結果中{'.'.repeat(3)}</p>
      </div>
    )
  }

  const score    = hwData.score
  const prevPts  = (student.game_points - (ptsResult?.pts || 0))
  const curPts   = student.game_points
  const prevStage = getStage(Math.max(0, prevPts), student.current_game)
  const curStage  = getStage(curPts, student.current_game)
  const leveledUp = ptsResult?.leveledUp
  const cfg = getCharConfig(student.current_game, student.current_character)

  const reachedMax      = student.game_points >= REBIRTH_THRESHOLD
  const pendingApproval = student.rebirth_pending && !student.rebirth_approved
  const approved        = student.rebirth_approved
  const mythUnlocked    = student.unlocked_myth?.[student.current_game] || reachedMax

  // 扭蛋每日次數計算
  const today        = new Date().toISOString().slice(0, 10)
  const isToday      = student.last_gacha_reset === today
  const normalLeft   = isToday
    ? Math.max(0, GACHA_NORMAL.dailyLimit  - (student.gacha_count_today   || 0))
    : GACHA_NORMAL.dailyLimit
  const premiumLeft  = isToday
    ? Math.max(0, GACHA_PREMIUM.dailyLimit - (student.gacha_premium_today || 0))
    : GACHA_PREMIUM.dailyLimit
  const canNormal    = curPts >= GACHA_NORMAL.price  && normalLeft  > 0
  const canPremium   = curPts >= GACHA_PREMIUM.price && premiumLeft > 0

  return (
    <div className="page result-page">
      {/* 進化動畫 */}
      {leveledUp && (
        <div className="level-up-banner anim-pop">
          ⬆️ 進化！{cfg?.stages?.[curStage]} 🎉
        </div>
      )}

      {/* 角色展示 */}
      <div className={`result-char ${leveledUp ? 'anim-level-up' : ''}`}>
        <CharacterDisplay
          game={student.current_game}
          character={student.current_character}
          gender={student.current_gender}
          points={curPts}
          action={charAction}
          score={score}
          size={200}/>
        {showPts && ptsResult && (
          <PointsAnimation pts={ptsResult.pts} onDone={() => setShowPts(false)}/>
        )}
      </div>

      {/* 分數卡片 */}
      <div className={`score-card score-${score >= 9 ? 'great' : score >= 7 ? 'good' : score >= 5 ? 'ok' : 'low'}`}>
        <div className="score-num">{score}</div>
        <div className="score-label">分</div>
        <div className="score-comment">{SCORE_COMMENTS[score] || '繼續加油！'}</div>
        {ptsResult && (
          <div className="score-pts">+{ptsResult.pts} 點！</div>
        )}
      </div>

      {/* 批改詳情 / 老師的話 / 逐題（新 jsonb 結構） */}
      <GradingDisplay result={hwData.result} hwData={hwData}/>

      {/* 已購道具展示 */}
      <InventoryDisplay
        inventory={student.inventory}
        game={student.current_game}
        size="sm"
        showLabels={false}
        emptyText=""/>

      {/* 進度條 */}
      <ProgressBar
        points={curPts}
        game={student.current_game}
        character={student.current_character}/>

      {/* ── 頂標區塊：三個轉生選項 ── */}
      {reachedMax && (
        <div className="rebirth-zone">
          {approved ? (
            <div className="rebirth-on-result anim-pop">
              <h2 className="rebirth-on-result-title">🌟 老師已批准轉生！選擇你的下一段冒險</h2>
              <div className="rebirth-options">
                <button
                  className="rebirth-option-btn"
                  onClick={() => navigate('/rebirth', { state: { option: 'again' } })}>
                  <div className="ro-emoji">🔄</div>
                  <div className="ro-title">再玩一次</div>
                  <div className="ro-desc">同遊戲，換角色</div>
                </button>
                <button
                  className="rebirth-option-btn"
                  onClick={() => navigate('/rebirth', { state: { option: 'switch' } })}>
                  <div className="ro-emoji">🔀</div>
                  <div className="ro-title">換個遊戲</div>
                  <div className="ro-desc">嘗試新類型</div>
                </button>
                <button
                  className={`rebirth-option-btn myth ${!mythUnlocked ? 'disabled' : ''}`}
                  onClick={() => mythUnlocked && navigate('/rebirth', { state: { option: 'myth' } })}
                  disabled={!mythUnlocked}>
                  <div className="ro-emoji">✨</div>
                  <div className="ro-title">解鎖神話</div>
                  <div className="ro-desc">{mythUnlocked ? '挑戰神話版本' : '達200點解鎖'}</div>
                </button>
              </div>
            </div>
          ) : pendingApproval ? (
            <div className="rebirth-pending">
              ⏳ 等待老師批准轉生中...
            </div>
          ) : (
            <div className="rebirth-pending">
              🎉 達到頂標！可以申請轉生了
              <button className="btn-primary" style={{ marginTop: 12 }}
                onClick={async () => {
                  await supabase.from('students')
                    .update({ rebirth_pending: true })
                    .eq('id', student.id)
                  reload()
                }}>
                申請轉生
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── 扭蛋區：兩個直接按鈕 ── */}
      <div className="gacha-section">
        <h3 className="gacha-section-title">🎰 扭蛋區</h3>
        <div className="gacha-direct-row">
          <button
            className={`btn-gacha-direct normal ${!canNormal ? 'disabled' : ''}`}
            onClick={() => canNormal && setGachaType('normal')}
            disabled={!canNormal}>
            <div className="gd-emoji">🎰</div>
            <div className="gd-title">普通扭蛋</div>
            <div className="gd-price">{GACHA_NORMAL.price} 點</div>
            <div className="gd-sub">
              {curPts < GACHA_NORMAL.price
                ? `差 ${GACHA_NORMAL.price - curPts} 點`
                : normalLeft <= 0
                  ? '今日已滿'
                  : `今日剩 ${normalLeft} 次`}
            </div>
          </button>

          <button
            className={`btn-gacha-direct premium ${!canPremium ? 'disabled' : ''}`}
            onClick={() => canPremium && setGachaType('premium')}
            disabled={!canPremium}>
            <div className="gd-emoji">✨</div>
            <div className="gd-title">大型扭蛋</div>
            <div className="gd-price">{GACHA_PREMIUM.price} 點</div>
            <div className="gd-sub">
              {curPts < GACHA_PREMIUM.price
                ? `差 ${GACHA_PREMIUM.price - curPts} 點`
                : premiumLeft <= 0
                  ? '今日已滿'
                  : `今日剩 ${premiumLeft} 次`}
            </div>
            <div className="gd-rare-hint">含5%神話獎</div>
          </button>
        </div>
      </div>

      <div className="gacha-row">
        <button className="btn-secondary" onClick={() => navigate('/shop')}>🛒 商店</button>
        <button className="btn-primary"   onClick={() => navigate('/')}>🏠 返回首頁</button>
      </div>

      {gachaType && (
        <GachaModal initialType={gachaType} onClose={() => setGachaType(null)}/>
      )}
    </div>
  )
}
