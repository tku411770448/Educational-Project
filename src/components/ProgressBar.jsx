import { getStage, EVOLUTION_THRESHOLDS, getCharConfig, REBIRTH_THRESHOLD } from '../config/games.config'

export default function ProgressBar({ points = 0, game = 'pet', character = 'cat' }) {
  const thresholds = EVOLUTION_THRESHOLDS[game] || EVOLUTION_THRESHOLDS.pet
  const stage      = getStage(points, game)
  const cfg        = getCharConfig(game, character)
  const stages     = cfg?.stages || ['Lv1','Lv2','Lv3','Lv4']

  const nextThreshold = thresholds[stage + 1] ?? REBIRTH_THRESHOLD
  const prevThreshold = thresholds[stage]      ?? 0
  const segProgress   = nextThreshold === prevThreshold
    ? 1
    : Math.min(1, (points - prevThreshold) / (nextThreshold - prevThreshold))

  const totalProgress = Math.min(1, points / REBIRTH_THRESHOLD)

  return (
    <div className="progress-bar-wrap">
      <div className="progress-labels">
        {thresholds.map((t, i) => (
          <span key={i} className={`prog-label ${stage >= i ? 'active' : ''}`}>
            {stages[i]}
          </span>
        ))}
      </div>

      {/* 總體進度條 */}
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${totalProgress * 100}%` }}/>
        {thresholds.slice(1).map((t, i) => (
          <div key={i} className="progress-marker" style={{ left: `${(t / REBIRTH_THRESHOLD) * 100}%` }}/>
        ))}
      </div>

      <div className="progress-meta">
        <span>{points} / {REBIRTH_THRESHOLD} 點</span>
        {stage < 3 && (
          <span className="progress-next">
            距下一階段：{Math.max(0, nextThreshold - points)} 點
          </span>
        )}
        {stage >= 3 && <span className="progress-max">頂標達成！</span>}
      </div>

      {/* 目前段落進度 */}
      <div className="progress-seg-wrap">
        <div className="progress-seg-label">
          {stages[stage]} → {stages[stage + 1] ?? '頂標'}
        </div>
        <div className="progress-track seg-track">
          <div className="progress-fill seg-fill"
            style={{ width: `${segProgress * 100}%`, background: '#FFD700' }}/>
        </div>
      </div>
    </div>
  )
}
