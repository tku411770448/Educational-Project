import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStudent } from '../contexts/StudentContext'
import CharacterDisplay from '../components/CharacterDisplay'
import HeroRoster from '../components/HeroRoster'
import InventoryDisplay from '../components/InventoryDisplay'
import {
  STUDENTS, PET_CHARACTERS, CITY_CHARACTERS, BATTLE_CHARACTERS,
  getAvailableCharacters, hasGender, getRebirthTitle,
} from '../config/games.config'

const STUDENTS_FALLBACK = STUDENTS.map(id => ({ id, class_name: null }))

const GAMES = [
  { id: 'pet',    label: '🐾 寵物養成', desc: '養一隻屬於你的寵物！' },
  { id: 'city',   label: '🏙️ 城市建造', desc: '從空地蓋成大都市！' },
  { id: 'battle', label: '⚔️ 戰鬥冒險', desc: '選擇你的職業出發！' },
]

export default function SelectPage() {
  const navigate = useNavigate()
  const { student, currentStudentId, selectStudent, updateStudent } = useStudent()

  const [step,        setStep]      = useState('student')  // student/game/character/confirm
  const [tmpGame,     setTmpGame]   = useState('pet')
  const [tmpChar,     setTmpChar]   = useState('cat')
  const [tmpGender,   setTmpGender] = useState('male')

  const [studentList, setStudentList] = useState(null)   // null = 載入中
  const [listError,   setListError]   = useState(null)
  const [retryKey,    setRetryKey]    = useState(0)

  // 動態載入學生清單
  useEffect(() => {
    let cancelled = false
    async function load() {
      setStudentList(null)
      setListError(null)
      try {
        const res = await fetch('/api/public/students')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (!cancelled) setStudentList(data.students)
      } catch (err) {
        console.warn('[SelectPage] 動態學生清單載入失敗，使用預設清單:', err.message)
        if (!cancelled) {
          setStudentList(STUDENTS_FALLBACK)
          setListError(err.message)
        }
      }
    }
    load()
    return () => { cancelled = true }
  }, [retryKey])

  // 若已選過學生，直接跳到確認
  const isSetup = student?.current_character

  function handleSelectStudent(id) {
    selectStudent(id)
    setTimeout(() => setStep('confirm'), 100)
  }

  async function handleConfirmSetup() {
    await updateStudent({
      current_game:      tmpGame,
      current_character: tmpChar,
      current_gender:    tmpGender,
    })
    navigate('/upload')
  }

  function handleGo() {
    navigate('/upload')
  }

  const availChars = student
    ? getAvailableCharacters(student.current_game, student.unlocked_myth || {})
    : {}

  const title = student ? getRebirthTitle(student.total_rebirth_count) : ''

  // ── 學生選擇畫面 ──
  if (step === 'student') {
    if (studentList === null) {
      return (
        <div className="page select-page">
          <p style={{ textAlign: 'center', color: '#888', marginTop: '3rem' }}>載入學生清單中…</p>
        </div>
      )
    }
    return (
      <div className="page select-page">
        <h1 className="page-title">👋 選擇你的名字</h1>
        {listError && (
          <p style={{ textAlign: 'center', fontSize: '0.85rem', color: '#E67E22', marginBottom: '0.5rem' }}>
            ⚠️ 無法取得最新清單，顯示預設學生
            <button
              onClick={() => setRetryKey(k => k + 1)}
              style={{ marginLeft: 8, fontSize: '0.85rem', cursor: 'pointer' }}
            >重試</button>
          </p>
        )}
        <div className="student-grid">
          {studentList.map(s => (
            <button key={s.id} className="student-btn" onClick={() => handleSelectStudent(s.id)}>
              {s.id}
            </button>
          ))}
        </div>
      </div>
    )
  }

  // ── 首次設定：選遊戲 ──
  if (step === 'game' || (step === 'confirm' && !isSetup)) {
    return (
      <div className="page select-page">
        <h1 className="page-title">選擇遊戲類型</h1>
        <div className="game-grid">
          {GAMES.map(g => (
            <button key={g.id}
              className={`game-btn ${tmpGame === g.id ? 'selected' : ''}`}
              onClick={() => { setTmpGame(g.id); setStep('character') }}>
              <div className="game-icon">{g.label}</div>
              <div className="game-desc">{g.desc}</div>
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (step === 'character') {
    const chars = getAvailableCharacters(tmpGame, student?.unlocked_myth || {})
    return (
      <div className="page select-page">
        <h1 className="page-title">選擇角色</h1>
        <div className="char-grid">
          {Object.entries(chars).map(([id, cfg]) => (
            <button key={id}
              className={`char-btn ${tmpChar === id ? 'selected' : ''}`}
              onClick={() => {
                setTmpChar(id)
                // 城市沒有男女之分，直接跳到確認頁
                setStep(hasGender(id) ? 'gender' : 'setup-confirm')
              }}>
              <CharacterDisplay game={tmpGame} character={id} gender={tmpGender} points={0} size={80}/>
              <div>{cfg.name}</div>
              <div className="char-type">{cfg.type}</div>
              {cfg.isMyth && <div className="myth-badge">神話</div>}
            </button>
          ))}
        </div>
        <button className="btn-back" onClick={() => setStep('game')}>← 返回</button>
      </div>
    )
  }

  if (step === 'gender' && hasGender(tmpChar)) {
    return (
      <div className="page select-page">
        <h1 className="page-title">選擇性別</h1>
        <div className="gender-grid">
          {['male','female'].map(g => (
            <button key={g}
              className={`gender-btn ${tmpGender === g ? 'selected' : ''}`}
              onClick={() => { setTmpGender(g); setStep('setup-confirm') }}>
              <CharacterDisplay game={tmpGame} character={tmpChar} gender={g} points={0} size={120}/>
              <div>{g === 'male' ? '男生' : '女生'}</div>
            </button>
          ))}
        </div>
        <button className="btn-back" onClick={() => setStep('character')}>← 返回</button>
      </div>
    )
  }

  if (step === 'setup-confirm') {
    return (
      <div className="page select-page">
        <h1 className="page-title">確認選擇</h1>
        <CharacterDisplay game={tmpGame} character={tmpChar} gender={tmpGender} points={0} size={160}/>
        <div className="confirm-info">
          <p>遊戲：{GAMES.find(g=>g.id===tmpGame)?.label}</p>
          <p>角色：{getAvailableCharacters(tmpGame, student?.unlocked_myth||{})[tmpChar]?.name}</p>
          <p>性別：{tmpGender === 'male' ? '男生' : '女生'}</p>
        </div>
        <button className="btn-primary" onClick={handleConfirmSetup}>開始冒險！🚀</button>
        <button className="btn-back" onClick={() => setStep('character')}>← 返回</button>
      </div>
    )
  }

  // ── 已設定的確認畫面 ──
  if (step === 'confirm' && isSetup && student) {
    return (
      <div className="page select-page has-student">
        <div className="student-hero">
          <div className="student-nameplate">
            <span className="s-name">{student.id}</span>
            {title && <span className="s-title">{title}</span>}
            {'⭐'.repeat(Math.min(student.total_rebirth_count, 5))}
          </div>

          <CharacterDisplay
            game={student.current_game}
            character={student.current_character}
            gender={student.current_gender}
            points={student.game_points}
            size={180}/>

          <div className="pts-display">
            <span className="pts-num">{student.game_points}</span>
            <span className="pts-label"> 點</span>
          </div>

          <div className="myth-unlock">
            {['pet','city','battle'].map(g => (
              student.unlocked_myth?.[g] && (
                <span key={g} className="myth-chip">神話{g==='pet'?'寵物':g==='city'?'城市':'勇者'} 已解鎖✨</span>
              )
            ))}
          </div>

          {/* 已購道具展示 */}
          <InventoryDisplay
            inventory={student.inventory}
            game={student.current_game}
            size="md"/>
        </div>

        <div className="action-row">
          <button className="btn-primary big" onClick={handleGo}>上傳作業 📷</button>
          <button className="btn-secondary"   onClick={() => navigate('/shop')}>商店 🛒</button>
        </div>

        <HeroRoster heroes={student.hero_roster || []}/>

        <button className="btn-switch" onClick={() => setStep('student')}>切換學生</button>
      </div>
    )
  }

  return null
}
