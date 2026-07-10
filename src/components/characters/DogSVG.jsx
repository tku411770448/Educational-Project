// 狗狗 SVG 角色元件（忠誠型）
// stage 0=小奶狗 1=活力狗 2=忠誠犬 3=犬王
export default function DogSVG({ stage = 0, gender = 'male', action = null, score = 0 }) {
  const bodyColor  = stage >= 2 ? '#A0692A' : '#C49A6C'
  const innerColor = '#E8C99A'
  const wagSpeed   = score >= 9 ? 'anim-tail-wag-fast' : score >= 7 ? 'anim-tail-wag' : 'anim-tail-wag-slow'

  return (
    <svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {stage === 3 && (
        <ellipse cx="80" cy="195" rx="55" ry="8" fill="#FFD70044" className="anim-glow-pulse"/>
      )}

      {/* 尾巴 */}
      <path d="M118,145 Q145,120 138,95"
        stroke={bodyColor} strokeWidth={10}
        fill="none" strokeLinecap="round"
        className={action === 'fetch_ball' || action === 'reunion' ? wagSpeed : wagSpeed}/>

      {/* 身體 */}
      <rect x="45" y="118" width="70" height={55 + stage * 4} rx="20" fill={bodyColor}/>

      {/* 耳朵（下垂） */}
      <ellipse cx="52" cy="85" rx="14" ry="22" fill={bodyColor} transform="rotate(-10,52,85)"/>
      <ellipse cx="108" cy="85" rx="14" ry="22" fill={bodyColor} transform="rotate(10,108,85)"/>

      {/* 頭部 */}
      <circle cx="80" cy="82" r={32 + stage * 2} fill={bodyColor}/>

      {/* 臉部內區 */}
      <ellipse cx="80" cy="92" rx="20" ry="16" fill={innerColor}/>

      {/* 眼睛 */}
      <circle cx="66" cy="76" r="8" fill="#222"/>
      <circle cx="94" cy="76" r="8" fill="#222"/>
      <circle cx="68" cy="74" r="3" fill="white"/>
      <circle cx="96" cy="74" r="3" fill="white"/>

      {/* 鼻子 */}
      <ellipse cx="80" cy="91" rx="8" ry="5" fill="#333"/>
      <ellipse cx="78" cy="89" rx="2.5" ry="1.5" fill="white" opacity="0.5"/>

      {/* 嘴 */}
      <path d="M72,97 Q80,104 88,97" stroke="#555" strokeWidth="2" fill="none"/>

      {/* 性別：女生有蝴蝶結 */}
      {gender === 'female' && (
        <g transform="translate(108,60)">
          <ellipse cx="0" cy="0" rx="10" ry="6" fill="#FF6EB4" transform="rotate(-30)"/>
          <ellipse cx="0" cy="0" rx="10" ry="6" fill="#FF6EB4" transform="rotate(30)"/>
          <circle cx="0" cy="0" r="4" fill="#FF90C8"/>
        </g>
      )}

      {/* 前腳 */}
      <rect x="53" y="162" width="20" height="26" rx="10" fill={bodyColor}/>
      <rect x="87" y="162" width="20" height="26" rx="10" fill={bodyColor}/>
      <ellipse cx="63" cy="188" rx="12" ry="7" fill={innerColor}/>
      <ellipse cx="97" cy="188" rx="12" ry="7" fill={innerColor}/>

      {/* 叼球 stage>=1 */}
      {action === 'fetch_ball' && (
        <circle cx="80" cy="110" r="12" fill="#FF5555" stroke="#CC0000" strokeWidth="2"
          className="anim-ball-bounce"/>
      )}

      {/* 皇冠 stage3 */}
      {stage === 3 && (
        <g transform="translate(80,47)">
          <polygon points="-22,0 -22,-18 -11,-8 0,-20 11,-8 22,-18 22,0" fill="#FFD700" stroke="#C8A000" strokeWidth="1.5"/>
          <circle cx="-11" cy="-10" r="3" fill="#FF4444"/>
          <circle cx="0"   cy="-16" r="3" fill="#4444FF"/>
          <circle cx="11"  cy="-10" r="3" fill="#44CC44"/>
        </g>
      )}
    </svg>
  )
}
