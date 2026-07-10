// 小羊 SVG 角色元件（治癒型）
// stage 0=小白羊 1=草地羊 2=花仙羊 3=天使羊
export default function SheepSVG({ stage = 0, gender = 'male', action = null }) {
  const woolColor = stage >= 2 ? '#E8E0FF' : '#F5F5F5'
  const faceColor = '#4A4040'

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {stage === 3 && (
        <ellipse cx="80" cy="195" rx="55" ry="8" fill="#B0C4FF44" className="anim-glow-pulse"/>
      )}

      {/* 棉花雲技能 */}
      {action === 'cloud_float' && <>
        <ellipse cx="30" cy="60" rx="20" ry="14" fill="white" opacity="0.7" className="anim-cloud-drift"/>
        <ellipse cx="130" cy="50" rx="18" ry="12" fill="white" opacity="0.5" className="anim-cloud-drift-r"/>
      </>}

      {/* 天使翅膀 stage3 */}
      {stage === 3 && <>
        <ellipse cx="38" cy="115" rx="28" ry="16" fill="white" opacity="0.85" transform="rotate(-30,38,115)"/>
        <ellipse cx="122" cy="115" rx="28" ry="16" fill="white" opacity="0.85" transform="rotate(30,122,115)"/>
      </>}

      {/* 羊毛身體（多個圓疊加） */}
      <circle cx="80"  cy="148" r={35 + stage * 3} fill={woolColor}/>
      <circle cx="60"  cy="140" r={22 + stage * 2} fill={woolColor}/>
      <circle cx="100" cy="140" r={22 + stage * 2} fill={woolColor}/>
      <circle cx="68"  cy="125" r={18 + stage * 2} fill={woolColor}/>
      <circle cx="92"  cy="125" r={18 + stage * 2} fill={woolColor}/>
      <circle cx="80"  cy="120" r={16 + stage * 2} fill={woolColor}/>

      {/* 花朵裝飾 stage>=2 */}
      {stage >= 2 && <>
        <circle cx="58" cy="118" r="5" fill="#FF88CC"/>
        <circle cx="102" cy="118" r="5" fill="#FFCC44"/>
        <circle cx="80" cy="108" r="5" fill="#88DDFF"/>
      </>}

      {/* 頭部 */}
      <circle cx="80" cy="82" r="26" fill={faceColor}/>

      {/* 耳朵 */}
      <ellipse cx="55" cy="84" rx="10" ry="16" fill={faceColor} transform="rotate(-20,55,84)"/>
      <ellipse cx="105" cy="84" rx="10" ry="16" fill={faceColor} transform="rotate(20,105,84)"/>
      <ellipse cx="55" cy="84" rx="6" ry="11" fill="#FF9999" transform="rotate(-20,55,84)"/>
      <ellipse cx="105" cy="84" rx="6" ry="11" fill="#FF9999" transform="rotate(20,105,84)"/>

      {/* 眼睛 */}
      <circle cx="70" cy="80" r="7" fill="#222"/>
      <circle cx="90" cy="80" r="7" fill="#222"/>
      <circle cx="72" cy="78" r="2.5" fill="white"/>
      <circle cx="92" cy="78" r="2.5" fill="white"/>

      {/* 鼻子嘴巴 */}
      <ellipse cx="80" cy="92" rx="5" ry="3" fill="#FF9999"/>
      <path d="M74,95 Q80,100 86,95" stroke="#FF9999" strokeWidth="1.5" fill="none"/>

      {/* 性別：女生有花朵 */}
      {gender === 'female' && (
        <g transform="translate(104,62)">
          {[0,60,120,180,240,300].map(a => (
            <ellipse key={a} cx={Math.cos(a*Math.PI/180)*7} cy={Math.sin(a*Math.PI/180)*7}
              rx="4" ry="3" fill="#FF88CC" transform={`rotate(${a})`}/>
          ))}
          <circle cx="0" cy="0" r="4" fill="#FFEE44"/>
        </g>
      )}

      {/* 腳 */}
      <rect x="58" y="175" width="14" height="22" rx="7" fill={faceColor}/>
      <rect x="88" y="175" width="14" height="22" rx="7" fill={faceColor}/>

      {/* 光環 stage3 */}
      {stage === 3 && (
        <ellipse cx="80" cy="56" rx="22" ry="6" fill="none" stroke="#FFD700"
          strokeWidth="3" className="anim-halo-spin"/>
      )}

      {/* 安慰動畫（沒關係陪你） */}
      {action === 'comfort' && (
        <text x="80" y="40" textAnchor="middle" fontSize="18" className="anim-bounce-text">💕</text>
      )}
    </svg>
  )
}
