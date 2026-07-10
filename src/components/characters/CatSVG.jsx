// 貓咪 SVG 角色元件（敏捷型）
// stage 0=小奶貓 1=活潑貓 2=霸氣貓 3=貓皇
export default function CatSVG({ stage = 0, gender = 'male', action = null }) {
  const colors = {
    body:  stage >= 2 ? '#E8860A' : '#FFA500',
    inner: '#FFC87A',
    eye:   stage >= 3 ? '#FFD700' : '#2E8B57',
  }

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 進化光環 stage3 */}
      {stage === 3 && (
        <ellipse cx="80" cy="195" rx="55" ry="8" fill="#FFD70044" className="anim-glow-pulse"/>
      )}

      {/* 尾巴 */}
      <path d="M118,148 Q150,130 145,100 Q140,80 128,82"
        stroke={colors.body} strokeWidth={stage >= 2 ? 12 : 9}
        fill="none" strokeLinecap="round"
        className={action === 'tail_wag' ? 'anim-tail-wag' : ''}/>

      {/* 身體 */}
      <ellipse cx="80" cy="148" rx={40 + stage * 4} ry={35 + stage * 3} fill={colors.body}/>

      {/* 條紋 stage>=2 */}
      {stage >= 2 && <>
        <path d="M58,130 Q70,145 58,158" stroke="#C07000" strokeWidth="3" fill="none" opacity="0.6"/>
        <path d="M102,130 Q90,145 102,158" stroke="#C07000" strokeWidth="3" fill="none" opacity="0.6"/>
      </>}

      {/* 頭部 */}
      <circle cx="80" cy="90" r={32 + stage * 2} fill={colors.body}/>

      {/* 左耳 */}
      <polygon points="52,64 62,90 40,90" fill={colors.body}/>
      <polygon points="54,68 62,87 43,87" fill="#FFB6C1"/>
      {/* 右耳 */}
      <polygon points="108,64 118,90 98,90" fill={colors.body}/>
      <polygon points="106,68 116,87 99,87" fill="#FFB6C1"/>

      {/* 性別：女生有蝴蝶結 */}
      {gender === 'female' && (
        <g transform="translate(105,60)">
          <ellipse cx="0" cy="0" rx="10" ry="6" fill="#FF6EB4" transform="rotate(-30)"/>
          <ellipse cx="0" cy="0" rx="10" ry="6" fill="#FF6EB4" transform="rotate(30)"/>
          <circle cx="0" cy="0" r="4" fill="#FF90C8"/>
        </g>
      )}

      {/* 眼睛 */}
      <ellipse cx="67" cy="88" rx="8" ry={action === 'tsundere' ? 2 : 9} fill={colors.eye}/>
      <ellipse cx="93" cy="88" rx="8" ry={action === 'tsundere' ? 2 : 9} fill={colors.eye}/>
      <ellipse cx="67" cy="90" rx="4" ry={action === 'tsundere' ? 1 : 7} fill="#111"/>
      <ellipse cx="93" cy="90" rx="4" ry={action === 'tsundere' ? 1 : 7} fill="#111"/>
      <circle cx="70" cy="86" r="2.5" fill="white"/>
      <circle cx="96" cy="86" r="2.5" fill="white"/>

      {/* 鼻子 */}
      <polygon points="80,98 75,104 85,104" fill="#FF69B4"/>
      {/* 嘴 */}
      <path d="M75,104 Q80,110 85,104" stroke="#333" strokeWidth="1.5" fill="none"/>

      {/* 鬍鬚 */}
      <line x1="46" y1="102" x2="70" y2="101" stroke="#555" strokeWidth="1.5"/>
      <line x1="46" y1="107" x2="70" y2="107" stroke="#555" strokeWidth="1.5"/>
      <line x1="90" y1="101" x2="114" y2="102" stroke="#555" strokeWidth="1.5"/>
      <line x1="90" y1="107" x2="114" y2="107" stroke="#555" strokeWidth="1.5"/>

      {/* 前腳 */}
      <rect x="55" y="168" width="20" height="22" rx="10" fill={colors.body}/>
      <rect x="85" y="168" width="20" height="22" rx="10" fill={colors.body}/>
      <ellipse cx="65" cy="190" rx="12" ry="7" fill={colors.inner}/>
      <ellipse cx="95" cy="190" rx="12" ry="7" fill={colors.inner}/>

      {/* 皇冠 stage3 */}
      {stage === 3 && (
        <g transform="translate(80,55)">
          <polygon points="-22,0 -22,-18 -11,-8 0,-20 11,-8 22,-18 22,0" fill="#FFD700" stroke="#C8A000" strokeWidth="1.5"/>
          <circle cx="-11" cy="-10" r="3" fill="#FF4444"/>
          <circle cx="0"   cy="-16" r="3" fill="#4444FF"/>
          <circle cx="11"  cy="-10" r="3" fill="#44CC44"/>
        </g>
      )}

      {/* 腳印動畫（踩踩踏板技能） */}
      {action === 'paw_stamp' && <>
        <ellipse cx="50" cy="185" rx="8" ry="5" fill="#FF9D0055" className="anim-paw-fade"/>
        <ellipse cx="30" cy="175" rx="8" ry="5" fill="#FF9D0033" className="anim-paw-fade"/>
      </>}

      {/* 打滾動畫（撒嬌打滾） */}
      {action === 'rolling' && (
        <circle cx="80" cy="175" r="35" fill={colors.body} opacity="0.4"
          className="anim-roll"/>
      )}
    </svg>
  )
}
