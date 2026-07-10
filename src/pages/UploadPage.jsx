import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStudent } from '../contexts/StudentContext'
import { uploadHomework } from '../lib/uploadApi'
import CharacterDisplay from '../components/CharacterDisplay'
import InventoryDisplay from '../components/InventoryDisplay'
import { getCharConfig } from '../config/games.config'

export default function UploadPage() {
  const navigate = useNavigate()
  const { student } = useStudent()

  const fileInputRef = useRef(null)
  const [file,       setFile]       = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [phase,      setPhase]      = useState('idle')      // idle/uploading/saving/done
  const [progress,   setProgress]   = useState(0)
  const [error,      setError]      = useState(null)
  const [source,     setSource]     = useState('')

  if (!student) {
    return <div className="page"><p>請先選擇學生。</p><button onClick={() => navigate('/')}>返回</button></div>
  }

  const cfg = getCharConfig(student.current_game, student.current_character)

  function pickFile() {
    fileInputRef.current?.click()
  }

  function handleFileChange(e) {
    const f = e.target.files?.[0]
    if (!f) return
    if (!f.type.startsWith('image/')) {
      setError('請選擇圖片檔（jpg/png/heic）')
      return
    }
    if (f.size > 25 * 1024 * 1024) {
      setError('檔案太大（>25MB），請縮小或重拍')
      return
    }
    setError(null)
    setFile(f)
    setPreviewUrl(URL.createObjectURL(f))
  }

  function clearFile() {
    setFile(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null)
    setProgress(0)
    setError(null)
    setPhase('idle')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit() {
    if (!file) {
      setError('請先選擇照片')
      return
    }
    if (!source) {
      setError('請選擇來源')
      return
    }
    setError(null)

    try {
      setPhase('uploading')
      setProgress(0)

      await uploadHomework(student.id, file, source, {
        onProgress: setProgress,
      })

      setPhase('done')
      setTimeout(() => navigate('/waiting'), 600)
    } catch (e) {
      console.error(e)
      setError(e.message || String(e))
      setPhase('idle')
    }
  }

  const phaseText = {
    idle:      '提交作業 🚀',
    uploading: `⬆️ 上傳中 ${progress}%`,
    done:      '✅ 完成！',
  }[phase]

  const isWorking = phase !== 'idle' && phase !== 'done'

  return (
    <div className="page upload-page">
      <h1 className="page-title">上傳作業</h1>

      <div className={`upload-char ${file ? 'anim-bounce' : ''}`}>
        <CharacterDisplay
          game={student.current_game}
          character={student.current_character}
          gender={student.current_gender}
          points={student.game_points}
          size={180}/>
      </div>

      <div className="upload-info">
        <div className="upload-student">{student.id}</div>
        <div className="upload-char-name">{cfg?.name || student.current_character}</div>
        <div className="upload-pts">{student.game_points} 點</div>
      </div>

      <InventoryDisplay
        inventory={student.inventory}
        game={student.current_game}
        size="sm"
        showLabels={false}
        emptyText=""/>

      {/* 來源選擇 */}
      <div className="upload-source">
        <label className="upload-source-label">來源</label>
        <div className="upload-source-options">
          <button
            className={`upload-source-btn ${source === '學校' ? 'active' : ''}`}
            onClick={() => setSource('學校')}
            disabled={isWorking}>學校</button>
          <button
            className={`upload-source-btn ${source === '安親班' ? 'active' : ''}`}
            onClick={() => setSource('安親班')}
            disabled={isWorking}>安親班</button>
        </div>
      </div>

      {/* 檔案選擇 / 預覽 */}
      <div className="upload-dropzone">
        {!previewUrl ? (
          <>
            <div className="dropzone-icon">📷</div>
            <p>拍照或選擇作業照片</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              style={{ display: 'none' }}/>
            <button className="btn-primary" onClick={pickFile} disabled={isWorking}>
              📸 選擇照片
            </button>
          </>
        ) : (
          <>
            <img src={previewUrl} alt="作業預覽" className="upload-preview"/>
            <p className="upload-filename">
              將命名為：<code>{student.id}_{nowStr()}.{getExt(file)}</code>
            </p>
            <div className="upload-actions">
              <button className="btn-secondary" onClick={pickFile} disabled={isWorking}>重新選擇</button>
              <button className="btn-back" onClick={clearFile} disabled={isWorking}>移除</button>
            </div>
          </>
        )}
      </div>

      {/* 進度條 */}
      {phase === 'uploading' && (
        <div className="upload-progress">
          <div className="upload-progress-track">
            <div className="upload-progress-fill" style={{ width: `${progress}%` }}/>
          </div>
          <p>{progress}%</p>
        </div>
      )}

      {/* 錯誤訊息 */}
      {error && (
        <div className="upload-error">
          ⚠️ {error}
        </div>
      )}

      <div className="upload-tip">
        <h3>📷 拍照小提醒</h3>
        <ul>
          <li>光線充足，避免陰影遮蓋</li>
          <li>作業要放平整，字跡清晰</li>
          <li>拍攝時保持穩定，不要晃動</li>
        </ul>
      </div>

      <button
        className="btn-primary upload-btn"
        onClick={handleSubmit}
        disabled={!file || isWorking}>
        {phaseText}
      </button>

      <button className="btn-back" onClick={() => navigate('/')} disabled={isWorking}>
        ← 返回
      </button>
    </div>
  )
}

// ── 預覽用：產生現在時間字串 ──
function nowStr() {
  const n = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${n.getFullYear()}${p(n.getMonth()+1)}${p(n.getDate())}_${p(n.getHours())}${p(n.getMinutes())}${p(n.getSeconds())}`
}
function getExt(file) {
  const m = file?.name?.match(/\.([a-z0-9]+)$/i)
  return m ? m[1].toLowerCase() : 'jpg'
}
