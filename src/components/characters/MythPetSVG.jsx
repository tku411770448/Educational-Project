// 神話寵物 SVG（神話型）
// stage 0=神話幼體 1=神話覺醒 2=神話降臨 3=神話永恆
export default function MythPetSVG({ stage = 0, gender = 'male', action = null }) {
  const coreColor  = ['#FFD700', '#FFC200', '#FFB000', '#FF9D00'][stage]
  const glowColor  = ['#FFE87C', '#FFD700', '#FFC200', '#FFB000'][stage]
  const wingColor  = stage >= 2 ? '#E8F4FF' : '#FFFFFF'

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 星空降臨背景 */}
      {action === 'starfall' && (
        <g className="anim-starfall">
          {[{x:20,y:20},{x:140,y:30},{x:50,y:15},{x:110,y:10},{x:80,y:25},{x:30,y:45},{x:130,y:50}].map((s,i) => (
            <circle key={i} cx={s.x} cy={s.y} r="2" fill="white"
              className="anim-star-fall" style={{animationDelay:`${i*0.15}s`}}/>
          ))}
        </g>
      )}

      {/* 神話爆發效果 */}
      {action === 'myth_burst' && (
        <g className="anim-myth-burst">
          {[0,45,90,135,180,225,270,315].map((a,i) => (
            <line key={i} x1="80" y1="100" x2={80+90*Math.cos(a*Math.PI/180)}
              y2={100+90*Math.sin(a*Math.PI/180)}
              stroke={['#FFD700','#FF8C00','#FF4500','#FF0000','#FF69B4','#9B59B6','#3498DB','#00CED1'][i]}
              strokeWidth="4" opacity="0.8" className="anim-burst-ray"/>
          ))}
        </g>
      )}

      {/* 翅膀 stage>=1 */}
      {stage >= 1 && <>
        <ellipse cx="38" cy="118" rx="32" ry="18" fill={wingColor} opacity="0.9"
          transform="rotate(-25,38,118)" className="anim-wing-flap"/>
        <ellipse cx="122" cy="118" rx="32" ry="18" fill={wingColor} opacity="0.9"
          transform="rotate(25,122,118)" className="anim-wing-flap-r"/>
        {stage >= 3 && <>
          <ellipse cx="30" cy="130" rx="22" ry="12" fill={coreColor} opacity="0.4"
            transform="rotate(-25,30,130)"/>
          <ellipse cx="130" cy="130" rx="22" ry="12" fill={coreColor} opacity="0.4"
            transform="rotate(25,130,130)"/>
        </>}
      </>}

      {/* 尾巴 */}
      <path d="M115,155 Q148,135 140,100 Q132,72 120,78"
        stroke={coreColor} strokeWidth="11" fill="none" strokeLinecap="round"/>
      {stage >= 2 && (
        <path d="M115,155 Q148,135 140,100 Q132,72 120,78"
          stroke={glowColor} strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.6"/>
      )}

      {/* 身體 */}
      <ellipse cx="80" cy="148" rx={42 + stage * 4} ry={36 + stage * 3} fill={coreColor}/>
      {/* 身體光暈 */}
      <ellipse cx="80" cy="148" rx={42 + stage * 4} ry={36 + stage * 3} fill="none"
        stroke={glowColor} strokeWidth={4 + stage} opacity="0.5" className="anim-glow-pulse"/>

      {/* 頭部 */}
      <circle cx="80" cy="88" r={33 + stage * 2} fill={coreColor}/>
      <circle cx="80" cy="88" r={33 + stage * 2} fill="none"
        stroke={glowColor} strokeWidth="4" opacity="0.5" className="anim-glow-pulse"/>

      {/* 神聖之角 */}
      <polygon points="80,48 86,72 74,72" fill="white" opacity="0.9"/>
      {stage >= 2 && (
        <polygon points="80,48 86,72 74,72" fill="none"
          stroke={glowColor} strokeWidth="2" className="anim-glow-pulse"/>
      )}

      {/* 耳朵 */}
      <polygon points="52,68 62,90 42,90" fill={coreColor}/>
      <polygon points="108,68 118,90 98,90" fill={coreColor}/>
      <polygon points="54,72 61,87 45,87" fill={glowColor} opacity="0.7"/>
      <polygon points="106,72 115,87 97,87" fill={glowColor} opacity="0.7"/>

      {/* 神話眼睛 */}
      <ellipse cx="68" cy="88" rx="9" ry="10" fill="#222"/>
      <ellipse cx="92" cy="88" rx="9" ry="10" fill="#222"/>
      <ellipse cx="68" cy="88" rx="6" ry="8" fill={glowColor}/>
      <ellipse cx="92" cy="88" rx="6" ry="8" fill={glowColor}/>
      <ellipse cx="68" cy="90" rx="3" ry="5" fill="#111"/>
      <ellipse cx="92" cy="90" rx="3" ry="5" fill="#111"/>
      <circle cx="71" cy="86" r="2.5" fill="white"/>
      <circle cx="95" cy="86" r="2.5" fill="white"/>

      {/* 鼻嘴 */}
      <polygon points="80,99 75,105 85,105" fill={glowColor}/>
      <path d="M75,105 Q80,111 85,105" stroke="#AAA" strokeWidth="1.5" fill="none"/>

      {/* 性別裝飾 */}
      {gender === 'female' && (
        <g transform="translate(108,62)">
          {[0,60,120,180,240,300].map(a => (
            <ellipse key={a} cx={Math.cos(a*Math.PI/180)*8} cy={Math.sin(a*Math.PI/180)*8}
              rx="5" ry="3" fill={glowColor} opacity="0.8" transform={`rotate(${a})`}/>
          ))}
          <circle cx="0" cy="0" r="4" fill="white"/>
        </g>
      )}

      {/* 前腳 */}
      <rect x="54" y="168" width="20" height="22" rx="10" fill={coreColor}/>
      <rect x="86" y="168" width="20" height="22" rx="10" fill={coreColor}/>

      {/* 飄浮光點 */}
      {[{x:30,y:90,d:0},{x:130,y:85,d:0.6},{x:25,y:145,d:1.2},{x:135,y:150,d:0.3},{x:80,y:180,d:0.9}].map((p,i) => (
        <circle key={i} cx={p.x} cy={p.y} r="4" fill={glowColor} opacity="0.8"
          className="anim-float-particle" style={{animationDelay:`${p.d}s`}}/>
      ))}
    </svg>
  )
}
