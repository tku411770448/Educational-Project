import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useStudent } from '../contexts/StudentContext'
import CharacterDisplay from '../components/CharacterDisplay'
import {
  getCharConfig, calcRebirthKeep, getRebirthTitle,
  getAvailableCharacters, hasGender, REBIRTH_THRESHOLD,
} from '../config/games.config'

const GAMES = [
  { id: 'pet',    label: '🐾 寵物養成' },
  { id: 'city',   label: '🏙️ 城市建造' },
  { id: 'battle', label: '⚔️ 戰鬥冒險' },
]

export default function RebirthPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { student, executeRebirth } = useStudent()

  const [selOption,    setSelOption]    = useState(null)  // again/switch/myth
  const [selGame,      setSelGame]      = useState(null)
  const [selCharacter, setSelCharacter] = useState(null)
  const [selGender,    setSelGender]    = useState('male')
  const [confirming,   setConfirming]   = useState(false)
  const [showMythAnim, setShowMythAnim] = useState(false)

  useEffect(() => {
    // 若到達頂標解鎖神話版本，播放動畫
    if (student?.game_points >= REBIRTH_THRESHOLD && !student?.unlocked_myth?.[student?.current_game]) {
      setShowMythAnim(true)
      const t = setTimeout(() => setShowMythAnim(false), 3000)
      return () => clearTimeout(t)
    }
  }, [student])

  // ── 從 ResultPage 帶入 option，跳過第一個選項畫面 ──
  useEffect(() => {
    const stateOpt = location.state?.option
    if (!stateOpt || !student || selOption) return

    setSelOption(stateOpt)
    if (stateOpt === 'again') {
      setSelGame(student.current_game)
    } else if (stateOpt === 'switch') {
      const otherGames = ['pet','city','battle'].filter(g => g !== student.current_game)
      setSelGame(otherGames[0])
    } else if (stateOpt === 'myth') {
      setSelGame(student.current_game)
      const mythCharMap = { pet: 'myth_pet', city: 'myth_city', battle: 'myth_hero' }
      setSelCharacter(mythCharMap[student.current_game])
    }
  }, [location.state, student])  // eslint-disable-line

  if (!student) {
    return <div className="page"><p>請先選擇學生。</p></div>
  }

  if (!student.rebirth_approved) {
    return (
      <div className="page rebirth-page">
        <h1>等待老師批准中...⏳</h1>
        <p>請耐心等待老師審核。</p>
        <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>
      </div>
    )
  }

  const totalCount   = student.total_rebirth_count + 1
  const baseKeep     = calcRebirthKeep(student.game_points, totalCount, false, 0)
  const previewPts = {
    again:  baseKeep,
    switch: baseKeep,
    myth:   baseKeep + 10,
  }

  const nextTitle = getRebirthTitle(totalCount)

  // 神話解鎖判斷
  const mythUnlocked = student.unlocked_myth?.[student.current_game] || student.game_points >= REBIRTH_THRESHOLD

  // 選擇選項
  function handleOption(opt) {
    setSelOption(opt)
    if (opt === 'again') {
      setSelGame(student.current_game)
      setSelCharacter(null)
    } else if (opt === 'switch') {
      const otherGames = GAMES.filter(g => g.id !== student.current_game)
      setSelGame(otherGames[0]?.id)
      setSelCharacter(null)
    } else if (opt === 'myth') {
      setSelGame(student.current_game)
      const mythCharMap = { pet: 'myth_pet', city: 'myth_city', battle: 'myth_hero' }
      setSelCharacter(mythCharMap[student.current_game])
    }
  }

  async function handleConfirm() {
    if (!selOption || !selGame || !selCharacter) return
    setConfirming(true)
    await executeRebirth({
      rebirthType:   selOption,
      newGame:       selGame,
      newCharacter:  selCharacter,
      newGender:     selGender,
    })
    setTimeout(() => navigate('/'), 1500)
  }

  // ── 三選項主畫面 ──
  if (!selOption) {
    return (
      <div className="page rebirth-page">
        {showMythAnim && (
          <div className="myth-unlock-anim">
            <div className="myth-glow anim-rainbow-burst"/>
            <h1 className="myth-text">✨ 神話已解鎖！ ✨</h1>
          </div>
        )}

        <h1 className="page-title">🌟 轉生！</h1>
        <p className="rebirth-intro">
          恭喜達到頂標！你目前有 <strong>{student.game_points}</strong> 點。
          <br/>第 <strong>{totalCount}</strong> 次轉生，將獲得稱號「{nextTitle}」
        </p>

        <div className="rebirth-options">
          <button className="rebirth-option-btn" onClick={() => handleOption('again')}>
            <div className="ro-emoji">🔄</div>
            <div className="ro-title">再玩一次</div>
            <div className="ro-desc">換個角色，同遊戲</div>
            <div className="ro-pts">保留 {previewPts.again} 點</div>
          </button>

          <button className="rebirth-option-btn" onClick={() => handleOption('switch')}>
            <div className="ro-emoji">🔀</div>
            <div className="ro-title">換個遊戲</div>
            <div className="ro-desc">嘗試其他遊戲類型</div>
            <div className="ro-pts">保留 {previewPts.switch} 點</div>
          </button>

          <button
            className={`rebirth-option-btn myth ${!mythUnlocked ? 'disabled' : ''}`}
            onClick={() => mythUnlocked && handleOption('myth')}
            disabled={!mythUnlocked}>
            <div className="ro-emoji">✨</div>
            <div className="ro-title">解鎖神話</div>
            <div className="ro-desc">{mythUnlocked ? '挑戰神話版本！' : '達到200點才能解鎖'}</div>
            <div className="ro-pts">保留 {previewPts.myth} 點 (含神話獎勵+10)</div>
          </button>
        </div>

        <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>
      </div>
    )
  }

  // ── 神話直接確認 ──
  if (selOption === 'myth' && selCharacter) {
    return (
      <div className="page rebirth-page">
        <h1 className="page-title">確認神話轉生</h1>
        <CharacterDisplay
          game={selGame} character={selCharacter}
          gender={selGender} points={previewPts.myth} size={200}/>
        <p>你將以「神話」之姿重生，保留 <strong>{previewPts.myth}</strong> 點</p>
        {hasGender(selCharacter) && (
          <div className="gender-row">
            {['male','female'].map(g => (
              <button key={g} className={`gender-btn ${selGender === g ? 'selected' : ''}`}
                onClick={() => setSelGender(g)}>
                {g === 'male' ? '男生' : '女生'}
              </button>
            ))}
          </div>
        )}
        <button className="btn-primary big" onClick={handleConfirm} disabled={confirming}>
          {confirming ? '轉生中...' : '神話降臨！✨'}
        </button>
        <button className="btn-back" onClick={() => setSelOption(null)}>← 返回選項</button>
      </div>
    )
  }

  // ── 換遊戲先選遊戲 ──
  if (selOption === 'switch' && !selCharacter) {
    return (
      <div className="page rebirth-page">
        <h1 className="page-title">選擇新遊戲</h1>
        <div className="game-grid">
          {GAMES.filter(g => g.id !== student.current_game).map(g => (
            <button key={g.id}
              className={`game-btn ${selGame === g.id ? 'selected' : ''}`}
              onClick={() => setSelGame(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
        <button className="btn-primary" onClick={() => setSelCharacter('__pick__')}>選擇角色 →</button>
        <button className="btn-back" onClick={() => setSelOption(null)}>← 返回選項</button>
      </div>
    )
  }

  // ── 選角色 ──
  if ((selOption === 'again' || selOption === 'switch') && (selCharacter === null || selCharacter === '__pick__')) {
    const chars = getAvailableCharacters(selGame, student.unlocked_myth || {})
    return (
      <div className="page rebirth-page">
        <h1 className="page-title">選擇角色</h1>
        <div className="char-grid">
          {Object.entries(chars).map(([id, cfg]) => (
            <button key={id}
              className={`char-btn ${selCharacter === id ? 'selected' : ''}`}
              onClick={() => setSelCharacter(id)}>
              <CharacterDisplay game={selGame} character={id} gender={selGender} points={0} size={80}/>
              <div>{cfg.name}</div>
              {cfg.isMyth && <div className="myth-badge">神話</div>}
            </button>
          ))}
        </div>
        <button className="btn-back" onClick={() => setSelOption(null)}>← 返回選項</button>
      </div>
    )
  }

  // ── 確認 ──
  return (
    <div className="page rebirth-page">
      <h1 className="page-title">確認轉生</h1>
      <CharacterDisplay
        game={selGame} character={selCharacter}
        gender={selGender} points={previewPts[selOption]} size={200}/>
      <div className="confirm-info">
        <p>新遊戲：{GAMES.find(g => g.id === selGame)?.label}</p>
        <p>新角色：{getCharConfig(selGame, selCharacter)?.name}</p>
        <p>保留點數：<strong>{previewPts[selOption]}</strong> 點</p>
        <p>新稱號：{nextTitle}</p>
      </div>
      {hasGender(selCharacter) && (
        <div className="gender-row">
          {['male','female'].map(g => (
            <button key={g} className={`gender-btn ${selGender === g ? 'selected' : ''}`}
              onClick={() => setSelGender(g)}>
              {g === 'male' ? '男生' : '女生'}
            </button>
          ))}
        </div>
      )}
      <button className="btn-primary big" onClick={handleConfirm} disabled={confirming}>
        {confirming ? '轉生中...' : '確認轉生！🌟'}
      </button>
      <button className="btn-back" onClick={() => setSelOption(null)}>← 重新選擇</button>
    </div>
  )
}
