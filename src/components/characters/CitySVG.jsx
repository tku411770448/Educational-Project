// 城市建造 SVG
// stage 0=空地 1=木屋 2=村莊 3=現代城市
// isMyth: 神話城市版本
export default function CitySVG({ stage = 0, isMyth = false, action = null }) {
  const skyColor   = isMyth ? '#1A0A3A' : ['#87CEEB', '#70B8D8', '#5AA0C0', '#4488B0'][stage]
  const groundColor = isMyth ? '#2A1A5A' : '#7EC850'

  return (
    <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg city-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 天空背景 */}
      <rect x="0" y="0" width="200" height="165" fill={skyColor}/>

      {/* 地面 */}
      <ellipse cx="100" cy="170" rx="95" ry="32" fill={groundColor}/>

      {/* 神話效果 */}
      {isMyth && <>
        {/* 神話星星 */}
        {[{x:20,y:20},{x:180,y:15},{x:50,y:10},{x:140,y:25},{x:95,y:8}].map((s,i) => (
          <circle key={i} cx={s.x} cy={s.y} r="2.5" fill="#FFD700"
            className="anim-star-twinkle" style={{animationDelay:`${i*0.3}s`}}/>
        ))}
        {/* 神話月亮 */}
        <circle cx="160" cy="30" r="18" fill="#FFE87C" opacity="0.9"/>
        <circle cx="168" cy="24" r="14" fill={skyColor}/>
      </>}

      {/* stage 0: 空地 */}
      {stage === 0 && <>
        <path d="M30,165 Q60,155 100,160 Q140,155 170,165" stroke="#5A9A3A" strokeWidth="3" fill="none"/>
        {/* 草 */}
        {[35,55,80,110,140,160].map(x => (
          <g key={x}>
            <line x1={x} y1="160" x2={x-4} y2="148" stroke="#4A8A2A" strokeWidth="2"/>
            <line x1={x} y1="160" x2={x}   y2="146" stroke="#4A8A2A" strokeWidth="2"/>
            <line x1={x} y1="160" x2={x+4} y2="148" stroke="#4A8A2A" strokeWidth="2"/>
          </g>
        ))}
        <text x="100" y="100" textAnchor="middle" fontSize="14" fill="#7B9B4A" opacity="0.7">空地</text>
      </>}

      {/* stage 1: 木屋 */}
      {stage >= 1 && <>
        {/* 主屋 */}
        <rect x="65" y="120" width="70" height="48" fill="#C8944A"/>
        <polygon points="55,120 145,120 100,78" fill="#8B3A22"/>
        {/* 煙囪 */}
        <rect x="115" y="85" width="12" height="25" fill="#6B2A12"/>
        {/* 門 */}
        <rect x="88" y="140" width="24" height="28" rx="12" fill="#5D2B0A"/>
        {/* 窗 */}
        <rect x="70" y="128" width="18" height="16" rx="3" fill="#87CEEB"/>
        <rect x="112" y="128" width="18" height="16" rx="3" fill="#87CEEB"/>
        {/* 煙 */}
        <circle cx="121" cy="78" r="5" fill="white" opacity="0.6" className="anim-smoke"/>
        <circle cx="123" cy="68" r="4" fill="white" opacity="0.4" className="anim-smoke" style={{animationDelay:'0.5s'}}/>
      </>}

      {/* stage 2: 村莊（多棟建築） */}
      {stage >= 2 && <>
        {/* 左側小屋 */}
        <rect x="10" y="133" width="45" height="35" fill="#B88440"/>
        <polygon points="5,133 60,133 32,105" fill="#7B2A12"/>
        <rect x="22" y="145" width="14" height="23" rx="7" fill="#5D2B0A"/>
        <rect x="12" y="138" width="14" height="12" rx="2" fill="#87CEEB"/>

        {/* 右側小屋 */}
        <rect x="145" y="133" width="45" height="35" fill="#B88440"/>
        <polygon points="140,133 195,133 168,105" fill="#7B2A12"/>
        <rect x="164" y="145" width="14" height="23" rx="7" fill="#5D2B0A"/>
        <rect x="174" y="138" width="14" height="12" rx="2" fill="#87CEEB"/>

        {/* 樹 */}
        <circle cx="140" cy="140" r="16" fill="#3C8E30"/>
        <rect x="136" y="152" width="8" height="16" fill="#5D3A1A"/>
        <circle cx="50" cy="140" r="14" fill="#3C8E30"/>
        <rect x="46" y="150" width="8" height="18" fill="#5D3A1A"/>
      </>}

      {/* stage 3: 現代城市 */}
      {stage >= 3 && <>
        {/* 高樓群 */}
        <rect x="5"   y="85"  width="30" height="83" fill="#A0B8CC"/>
        <rect x="40"  y="70"  width="25" height="98" fill="#8899BB"/>
        <rect x="70"  y="55"  width="35" height="113" fill="#6677AA"/>
        <rect x="110" y="65"  width="30" height="103" fill="#7788BB"/>
        <rect x="145" y="80"  width="28" height="88"  fill="#8899CC"/>
        <rect x="175" y="90"  width="22" height="78"  fill="#99AADD"/>

        {/* 高樓窗戶 */}
        {[[10,2],[45,2],[75,3],[115,2],[150,2],[178,2]].map(([bx,cols],bi) => (
          Array.from({length:cols}).map((_,ci) =>
            Array.from({length:5}).map((_,ri) => (
              <rect key={`${bi}-${ci}-${ri}`}
                x={bx+ci*10} y={90+ri*16} width="6" height="10" rx="1"
                fill={Math.random()>0.3?"#FFEE88":"#335577"} opacity="0.8"/>
            ))
          )
        ))}

        {/* 中央摩天大樓 */}
        <rect x="78" y="40" width="44" height="128" fill="#556699"/>
        <polygon points="100,15 78,40 122,40" fill="#445588"/>
        {/* 天線 */}
        <line x1="100" y1="15" x2="100" y2="5" stroke="#334477" strokeWidth="3"/>
        <circle cx="100" cy="5" r="4" fill="#FF4444" className="anim-blink"/>

        {/* 神話城市霞光 */}
        {isMyth && (
          <rect x="0" y="0" width="200" height="165" fill="#6633AA" opacity="0.15"
            className="anim-myth-shimmer"/>
        )}
      </>}

      {/* 神話城市額外效果 */}
      {isMyth && stage >= 1 && (
        <g>
          <ellipse cx="100" cy="168" rx="90" ry="28" fill="#AA66FF" opacity="0.25"
            className="anim-glow-pulse"/>
          {[30,80,130,170].map((x,i) => (
            <polygon key={i}
              points={`${x},168 ${x+3},158 ${x+6},168`}
              fill="#FFD700" opacity="0.7"
              className="anim-float-particle" style={{animationDelay:`${i*0.4}s`}}/>
          ))}
        </g>
      )}
    </svg>
  )
}
