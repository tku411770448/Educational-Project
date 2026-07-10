// 搗蛋寵物 SVG（混亂型，溫和版）
// stage 0=小搗蛋 1=小惡魔 2=惡作劇王 3=混亂之王
export default function TricksterSVG({ stage = 0, gender = 'male', action = null }) {
  const bodyColor  = ['#5ECD6E', '#27AE60', '#1E8449', '#145A32'][stage] || '#5ECD6E'
  const detailColor = '#A020F0'

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 橡皮擦（偷走橡皮擦技能） */}
      {action === 'steal_eraser' && (
        <rect x="110" y="70" width="30" height="16" rx="4" fill="#FFA0A0"
          stroke="#CC4444" strokeWidth="1.5" className="anim-eraser-steal"/>
      )}

      {/* 搞怪漩渦背景 stage3 */}
      {stage === 3 && (
        <path d="M80,110 Q120,80 80,50 Q40,20 80,50" fill="none"
          stroke={detailColor} strokeWidth="2" opacity="0.4" className="anim-swirl"/>
      )}

      {/* 惡魔尾巴 stage>=1 */}
      {stage >= 1 && (
        <path d="M112,155 Q140,140 135,115 Q130,95 120,100 Q118,115 128,108"
          stroke={bodyColor} strokeWidth="9" fill="none" strokeLinecap="round"/>
      )}

      {/* 身體 */}
      <ellipse cx="80" cy="150" rx={38 + stage * 3} ry={34 + stage * 3} fill={bodyColor}/>

      {/* 頭部 */}
      <circle cx="80" cy="88" r={30 + stage * 2} fill={bodyColor}/>

      {/* 小角（stage>=1） */}
      {stage >= 1 && <>
        <polygon points="60,64 55,45 68,58" fill={detailColor}/>
        <polygon points="100,64 105,45 92,58" fill={detailColor}/>
      </>}

      {/* 眼睛：搞怪表情 */}
      {action === 'funny_face' ? (
        // 扮鬼臉：大眼睛
        <>
          <circle cx="68" cy="86" r="11" fill="#222"/>
          <circle cx="92" cy="86" r="11" fill="#222"/>
          <circle cx="72" cy="82" r="4" fill="white"/>
          <circle cx="96" cy="82" r="4" fill="white"/>
          <path d="M62,100 Q80,115 98,100" stroke="#222" strokeWidth="2.5" fill="none"/>
          <line x1="62" y1="100" x2="68" y2="95" stroke="#222" strokeWidth="2"/>
          <line x1="98" y1="100" x2="92" y2="95" stroke="#222" strokeWidth="2"/>
        </>
      ) : action === 'mimic_teacher' ? (
        // 模仿老師：戴眼鏡
        <>
          <circle cx="68" cy="86" r="8" fill="#222"/>
          <circle cx="92" cy="86" r="8" fill="#222"/>
          <ellipse cx="68" cy="86" rx="11" ry="9" fill="none" stroke="#333" strokeWidth="2.5"/>
          <ellipse cx="92" cy="86" rx="11" ry="9" fill="none" stroke="#333" strokeWidth="2.5"/>
          <line x1="79" y1="86" x2="81" y2="86" stroke="#333" strokeWidth="2"/>
          <path d="M68,95 Q80,104 92,95" stroke="#222" strokeWidth="2" fill="none"/>
        </>
      ) : (
        <>
          <circle cx="68" cy="86" r="8" fill="#222"/>
          <circle cx="92" cy="86" r="8" fill="#222"/>
          <circle cx="71" cy="83" r="3" fill="white"/>
          <circle cx="95" cy="83" r="3" fill="white"/>
          <path d="M65,96 Q80,106 95,96" stroke="#222" strokeWidth="2" fill="none"/>
        </>
      )}

      {/* 跌倒動畫 */}
      {action === 'trip_fall' && (
        <g className="anim-trip">
          <text x="80" y="40" textAnchor="middle" fontSize="20">💥</text>
          <line x1="60" y1="168" x2="100" y2="168" stroke="#FF8800" strokeWidth="3" strokeLinecap="round"/>
        </g>
      )}

      {/* 性別：女生有蝴蝶結 */}
      {gender === 'female' && (
        <g transform="translate(107,65)">
          <ellipse cx="0" cy="0" rx="9" ry="5" fill="#FF6EB4" transform="rotate(-30)"/>
          <ellipse cx="0" cy="0" rx="9" ry="5" fill="#FF6EB4" transform="rotate(30)"/>
          <circle cx="0" cy="0" r="3.5" fill="#FF90C8"/>
        </g>
      )}

      {/* 前腳 */}
      <rect x="54" y="168" width="20" height="22" rx="10" fill={bodyColor}/>
      <rect x="86" y="168" width="20" height="22" rx="10" fill={bodyColor}/>

      {/* 混亂星星 stage3 */}
      {stage === 3 && [
        {x:35,y:70,s:0.8}, {x:125,y:75,s:0.6}, {x:30,y:130,s:0.7}
      ].map((p,i) => (
        <polygon key={i}
          points="0,-10 2.5,-4 8,-4 4,0 6,8 0,4 -6,8 -4,0 -8,-4 -2.5,-4"
          fill="#FFD700" transform={`translate(${p.x},${p.y}) scale(${p.s})`}
          className="anim-star-twinkle" style={{animationDelay:`${i*0.4}s`}}/>
      ))}
    </svg>
  )
}
