// 法師寵物 SVG（魔法型）
// stage 0=見習魔法師 1=星術師 2=月靈法師 3=星神魔導士
export default function MageSVG({ stage = 0, gender = 'male', action = null }) {
  const robeColor  = ['#9B59B6', '#7D3C98', '#5B2C6F', '#4A235A'][stage] || '#9B59B6'
  const hatColor   = ['#7D3C98', '#6C3483', '#512E5F', '#3B1F6E'][stage] || '#7D3C98'
  const starColor  = stage >= 2 ? '#FFD700' : '#FFEE88'

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 魔法星陣（魔法星陣技能） */}
      {action === 'magic_circle' && (
        <g className="anim-magic-circle">
          <circle cx="80" cy="120" r="55" fill="none" stroke="#9B59B6" strokeWidth="2" strokeDasharray="8 4"/>
          <circle cx="80" cy="120" r="40" fill="none" stroke="#FFD700" strokeWidth="1.5" strokeDasharray="4 4"/>
          {[0,60,120,180,240,300].map(a => (
            <polygon key={a}
              points="0,-8 2,-2 8,-2 3,2 5,8 0,4 -5,8 -3,2 -8,-2 -2,-2"
              fill={starColor}
              transform={`translate(${80+50*Math.cos(a*Math.PI/180)},${120+50*Math.sin(a*Math.PI/180)})`}/>
          ))}
        </g>
      )}

      {/* 彩虹光束（彩虹魔法爆發） */}
      {action === 'rainbow_burst' && (
        <g className="anim-rainbow-burst">
          {['#FF0000','#FF7700','#FFFF00','#00FF00','#0000FF','#8B00FF'].map((c, i) => (
            <line key={i} x1="80" y1="80" x2={80+100*Math.cos((i*60-90)*Math.PI/180)}
              y2={80+100*Math.sin((i*60-90)*Math.PI/180)}
              stroke={c} strokeWidth="4" opacity="0.8"/>
          ))}
        </g>
      )}

      {/* 法杖 */}
      <line x1="125" y1="55" x2="115" y2="175" stroke="#5D3A1A" strokeWidth="5" strokeLinecap="round"/>
      <g transform="translate(125,52)">
        <polygon points="0,-16 4,-4 16,-4 7,4 10,16 0,8 -10,16 -7,4 -16,-4 -4,-4"
          fill={starColor} stroke="#C8A000" strokeWidth="1"
          className={action === 'magic_circle' ? 'anim-star-spin' : ''}/>
      </g>

      {/* 長袍身體 */}
      <polygon points="50,120 110,120 120,195 40,195" fill={robeColor}/>
      {/* 長袍細節 */}
      <line x1="80" y1="120" x2="80" y2="195" stroke={hatColor} strokeWidth="3" opacity="0.4"/>

      {/* 頭部 */}
      <circle cx="80" cy="90" r="28" fill="#FFDBB5"/>

      {/* 帽子 */}
      <polygon points="80,24 105,90 55,90" fill={hatColor}/>
      <ellipse cx="80" cy="90" rx="30" ry="8" fill={hatColor}/>
      {/* 帽子星星 */}
      <polygon points="80,38 82,44 88,44 83,48 85,54 80,50 75,54 77,48 72,44 78,44"
        fill={starColor}/>

      {/* 眼睛 */}
      <circle cx="72" cy="92" r="6" fill="#222"/>
      <circle cx="88" cy="92" r="6" fill="#222"/>
      <circle cx="74" cy="90" r="2" fill="white"/>
      <circle cx="90" cy="90" r="2" fill="white"/>

      {/* 鼻嘴 */}
      <ellipse cx="80" cy="100" rx="4" ry="2.5" fill="#CC8866"/>
      <path d="M74,104 Q80,109 86,104" stroke="#555" strokeWidth="1.5" fill="none"/>

      {/* 性別：女生有星形髮飾 */}
      {gender === 'female' && (
        <polygon points="115,65 117,71 123,71 118,75 120,81 115,77 110,81 112,75 107,71 113,71"
          fill="#FF88CC" stroke="#FF44AA" strokeWidth="1"/>
      )}

      {/* 飄浮粒子 stage>=2 */}
      {stage >= 2 && [
        {x:40,y:100,d:0}, {x:120,y:80,d:1}, {x:35,y:140,d:2}, {x:125,y:150,d:0.5}
      ].map((p,i) => (
        <circle key={i} cx={p.x} cy={p.y} r="4" fill={starColor} opacity="0.7"
          className="anim-float-particle"
          style={{animationDelay:`${p.d}s`}}/>
      ))}

      {/* 水晶球（預言） */}
      {action === 'crystal_ball' && (
        <g transform="translate(80,170)">
          <circle cx="0" cy="-10" r="20" fill="#88CCFF" opacity="0.6" className="anim-crystal-pulse"/>
          <ellipse cx="-5" cy="-16" rx="6" ry="4" fill="white" opacity="0.5"/>
          <text x="0" y="-5" textAnchor="middle" fontSize="14">🔮</text>
        </g>
      )}
    </svg>
  )
}
