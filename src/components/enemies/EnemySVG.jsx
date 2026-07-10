// 週五活動惡勢力 SVG 元件
// enemyId: enemy_trickster/enemy_lazy/enemy_chaos/enemy_fox/enemy_cloud/enemy_snail/enemy_mask/enemy_candy
// hp: 0-100, isAttacking: bool
import { getEnemyImage } from '../../config/assets.config'

export default function EnemySVG({ enemyId = 'enemy_trickster', hp = 100, isAttacking = false }) {
  const hpRatio   = hp / 100
  const isHurt    = hp < 100 && !isAttacking
  const defeated  = hp <= 0
  const imgUrl    = getEnemyImage(enemyId)

  const wrapClass = `enemy-svg ${isAttacking ? 'anim-enemy-attack' : ''} ${isHurt ? 'anim-enemy-hurt' : ''} ${defeated ? 'anim-enemy-defeated' : ''}`

  return (
    <svg viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg"
      className={wrapClass}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {hp > 0 && (imgUrl
        ? <image href={imgUrl} x="20" y="30" width="160" height="180" preserveAspectRatio="xMidYMid meet"/>
        : <EnemyBody id={enemyId} hp={hp} isAttacking={isAttacking}/>
      )}

      {/* HP 條 */}
      <g transform="translate(10,8)">
        <rect x="0" y="0" width="180" height="14" rx="7" fill="#444"/>
        <rect x="0" y="0" width={180*hpRatio} height="14" rx="7"
          fill={hpRatio > 0.6 ? '#44CC44' : hpRatio > 0.3 ? '#FFAA00' : '#FF4444'}
          className="anim-hp-transition"/>
        <text x="90" y="11" textAnchor="middle" fontSize="9" fill="white" fontWeight="bold">
          HP {hp}/100
        </text>
      </g>

      {/* 受傷紅光 */}
      {isHurt && (
        <rect x="0" y="0" width="200" height="220" fill="red" opacity="0.15"
          className="anim-hurt-flash"/>
      )}

      {/* 擊倒特效 */}
      {defeated && (
        <g className="anim-defeated">
          {[0,60,120,180,240,300].map((a,i) => (
            <polygon key={i}
              points="0,-15 4,-4 15,-4 6,3 9,15 0,9 -9,15 -6,3 -15,-4 -4,-4"
              fill="#FFD700"
              transform={`translate(${100+75*Math.cos(a*Math.PI/180)},${120+60*Math.sin(a*Math.PI/180)})`}/>
          ))}
          <text x="100" y="130" textAnchor="middle" fontSize="24" fontWeight="bold" fill="#FFD700">撃破！</text>
        </g>
      )}
    </svg>
  )
}

// 各惡勢力外形
function EnemyBody({ id, hp, isAttacking }) {
  switch(id) {
    case 'enemy_trickster': return <ImpSVG        isAttacking={isAttacking}/>
    case 'enemy_lazy':      return <WormSVG       isAttacking={isAttacking}/>
    case 'enemy_chaos':     return <TyphoonSVG    isAttacking={isAttacking}/>
    case 'enemy_fox':       return <BadFoxSVG     isAttacking={isAttacking}/>
    case 'enemy_cloud':     return <SleepCloudSVG isAttacking={isAttacking}/>
    case 'enemy_snail':     return <SnailSVG      isAttacking={isAttacking}/>
    case 'enemy_mask':      return <DramaSVG      isAttacking={isAttacking}/>
    case 'enemy_candy':     return <FairySVG      isAttacking={isAttacking}/>
    default:                return <ImpSVG        isAttacking={isAttacking}/>
  }
}

// 搗蛋鬼 😜
function ImpSVG({ isAttacking }) {
  return (
    <g transform="translate(0,20)">
      <ellipse cx="100" cy="150" rx="40" ry="35" fill="#FF6B6B"/>
      <circle cx="100" cy="105" r="35" fill="#FF6B6B"/>
      <polygon points="72,78 65,52 82,72" fill="#CC3333"/>
      <polygon points="128,78 135,52 118,72" fill="#CC3333"/>
      <circle cx="87" cy="102" r="10" fill="#222"/>
      <circle cx="113" cy="102" r="10" fill="#222"/>
      <circle cx="90" cy="98" r="4" fill="white"/>
      <circle cx="116" cy="98" r="4" fill="white"/>
      {isAttacking
        ? <path d="M82,118 Q100,130 118,118" stroke="#222" strokeWidth="3" fill="none"/>
        : <path d="M82,115 Q100,128 118,115" stroke="#222" strokeWidth="3" fill="none"/>
      }
      <path d="M140,155 Q165,135 158,108" stroke="#FF6B6B" strokeWidth="9" fill="none" strokeLinecap="round"
        className={isAttacking ? 'anim-tail-wag-fast' : 'anim-tail-wag'}/>
      <rect x="60" y="158" width="22" height="28" rx="11" fill="#FF6B6B"/>
      <rect x="118" y="158" width="22" height="28" rx="11" fill="#FF6B6B"/>
    </g>
  )
}

// 懶惰蟲 🐛
function WormSVG({ isAttacking }) {
  return (
    <g transform="translate(0,30)">
      {[0,1,2,3].map(i => (
        <circle key={i} cx={50+i*35} cy={140} r={30-i*3} fill={`hsl(${100+i*10},60%,55%)`}
          className={isAttacking ? 'anim-worm-wiggle' : ''}
          style={{animationDelay:`${i*0.2}s`}}/>
      ))}
      <circle cx="50" cy="108" r="32" fill="#7ECF70"/>
      <circle cx="40" cy="102" r="9" fill="#222"/>
      <circle cx="60" cy="102" r="9" fill="#222"/>
      <circle cx="42" cy="99" r="3.5" fill="white"/>
      <circle cx="62" cy="99" r="3.5" fill="white"/>
      {/* 眼皮（懶惰） */}
      {!isAttacking && <>
        <rect x="31" y="100" width="18" height="6" rx="3" fill="#7ECF70"/>
        <rect x="51" y="100" width="18" height="6" rx="3" fill="#7ECF70"/>
      </>}
      <path d="M40,115 Q50,122 60,115" stroke="#333" strokeWidth="2" fill="none"/>
    </g>
  )
}

// 颱風 🌀
function TyphoonSVG({ isAttacking }) {
  return (
    <g transform="translate(0,20)">
      <circle cx="100" cy="115" r="60" fill="#74B9FF" opacity="0.15"/>
      {[0,1,2,3,4].map(i => (
        <path key={i}
          d={`M100,115 Q${100+50*Math.cos((i*72)*Math.PI/180)},${115+50*Math.sin((i*72)*Math.PI/180)} ${100+30*Math.cos((i*72+36)*Math.PI/180)},${115+30*Math.sin((i*72+36)*Math.PI/180)}`}
          stroke={`hsl(${200+i*10},80%,${60+i*5}%)`} strokeWidth="12" fill="none" strokeLinecap="round"
          className={isAttacking ? 'anim-typhoon-fast' : 'anim-typhoon'}/>
      ))}
      <circle cx="100" cy="115" r="18" fill="#DFE6E9"/>
      <circle cx="92" cy="110" r="6" fill="#2C3E50"/>
      <circle cx="108" cy="110" r="6" fill="#2C3E50"/>
      <path d="M92,122 Q100,128 108,122" stroke="#2C3E50" strokeWidth="2" fill="none"/>
    </g>
  )
}

// 狡猾的壞老師 🦊
function BadFoxSVG({ isAttacking }) {
  return (
    <g transform="translate(0,15)">
      <rect x="62" y="115" width="76" height="70" rx="12" fill="#FDCB6E"/>
      <circle cx="100" cy="90" r="30" fill="#FDCB6E"/>
      <polygon points="74,68 68,44 86,65" fill="#E17055"/>
      <polygon points="126,68 132,44 114,65" fill="#E17055"/>
      <polygon points="75,70 70,48 85,67" fill="#FFDDAA"/>
      <polygon points="125,70 130,48 115,67" fill="#FFDDAA"/>
      <ellipse cx="100" cy="96" rx="18" ry="12" fill="#FFDDAA"/>
      <circle cx="88" cy="84" r="8" fill="#222"/>
      <circle cx="112" cy="84" r="8" fill="#222"/>
      <circle cx="91" cy="81" r="3" fill="white"/>
      <circle cx="115" cy="81" r="3" fill="white"/>
      <ellipse cx="100" cy="97" rx="5" ry="3" fill="#CC6666"/>
      {isAttacking
        ? <path d="M86,106 Q100,114 114,106" stroke="#333" strokeWidth="2.5" fill="none"/>
        : <path d="M86,104 Q100,112 114,104" stroke="#333" strokeWidth="2.5" fill="none"/>
      }
      {/* 眼鏡 */}
      <ellipse cx="88" cy="84" rx="12" ry="10" fill="none" stroke="#333" strokeWidth="2.5"/>
      <ellipse cx="112" cy="84" rx="12" ry="10" fill="none" stroke="#333" strokeWidth="2.5"/>
      <line x1="100" y1="84" x2="100" y2="84" stroke="#333" strokeWidth="2.5"/>
      {/* 黑板 */}
      <rect x="64" y="118" width="72" height="42" rx="4" fill="#2C3E50"/>
      <text x="100" y="140" textAnchor="middle" fontSize="11" fill="#ECF0F1">考試！</text>
      <text x="100" y="154" textAnchor="middle" fontSize="9"  fill="#FF6B6B">扣分！</text>
      <rect x="58" y="148" width="22" height="28" rx="11" fill="#FDCB6E"/>
      <rect x="120" y="148" width="22" height="28" rx="11" fill="#FDCB6E"/>
    </g>
  )
}

// 催眠雲朵 ☁️
function SleepCloudSVG({ isAttacking }) {
  return (
    <g transform="translate(0,25)">
      <circle cx="100" cy="115" r="45" fill="#DFE6E9"/>
      <circle cx="70"  cy="125" r="28" fill="#DFE6E9"/>
      <circle cx="130" cy="125" r="28" fill="#DFE6E9"/>
      <circle cx="85"  cy="100" r="32" fill="#ECF0F1"/>
      <circle cx="115" cy="100" r="32" fill="#ECF0F1"/>
      <circle cx="100" cy="92"  r="28" fill="#ECF0F1"/>
      <circle cx="86"  cy="112" r="12" fill="#2C3E50"/>
      <circle cx="114" cy="112" r="12" fill="#2C3E50"/>
      {/* 催眠漩渦 */}
      <path d="M82,110 Q86,104 90,110 Q86,116 82,110" stroke="white" strokeWidth="2" fill="none"/>
      <path d="M110,110 Q114,104 118,110 Q114,116 110,110" stroke="white" strokeWidth="2" fill="none"/>
      <path d="M90,120 Q100,127 110,120" stroke="#555" strokeWidth="2" fill="none"/>
      {/* ZZZ */}
      {['Z','z','z'].map((z,i) => (
        <text key={i} x={115+i*12} y={90-i*14} fontSize={16-i*3} fill="#7F8C8D"
          className="anim-zzz" style={{animationDelay:`${i*0.5}s`}}>{z}</text>
      ))}
      <rect x="62" y="138" width="18" height="28" rx="9" fill="#DFE6E9"/>
      <rect x="120" y="138" width="18" height="28" rx="9" fill="#DFE6E9"/>
    </g>
  )
}

// 拖延蝸牛 🐌
function SnailSVG({ isAttacking }) {
  return (
    <g transform="translate(0,30)">
      {/* 殼 */}
      <circle cx="115" cy="125" r="40" fill="#A29BFE"/>
      <path d="M115,125 Q125,115 115,105 Q105,95 115,95 Q128,95 128,108" fill="none"
        stroke="#6C63FF" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="115" cy="95" r="8" fill="#6C63FF"/>
      {/* 身體 */}
      <ellipse cx="80" cy="148" rx="55" ry="22" fill="#81ECEC"/>
      {/* 頭 */}
      <circle cx="38" cy="138" r="22" fill="#81ECEC"/>
      <circle cx="28" cy="122" r="7" fill="#222"/>
      <circle cx="48" cy="120" r="7" fill="#222"/>
      <circle cx="30" cy="119" r="2.5" fill="white"/>
      <circle cx="50" cy="117" r="2.5" fill="white"/>
      <path d="M30,142 Q38,148 46,142" stroke="#333" strokeWidth="2" fill="none"/>
      {/* 觸角 */}
      <line x1="28" y1="115" x2="22" y2="100" stroke="#81ECEC" strokeWidth="3"/>
      <circle cx="22" cy="98" r="4" fill="#6C63FF"/>
      <line x1="48" y1="113" x2="54" y2="98" stroke="#81ECEC" strokeWidth="3"/>
      <circle cx="54" cy="96" r="4" fill="#6C63FF"/>
      {/* 腳 */}
      {[50,80,110].map(x => (
        <ellipse key={x} cx={x} cy="168" rx="10" ry="5" fill="#55EFC4"
          className={isAttacking ? '' : 'anim-slow-bob'} style={{animationDelay:`${x/80*0.5}s`}}/>
      ))}
    </g>
  )
}

// 噁心巴拉劇團 🎭
function DramaSVG({ isAttacking }) {
  return (
    <g transform="translate(0,20)">
      <ellipse cx="100" cy="148" rx="42" ry="36" fill="#FD79A8"/>
      <circle cx="100" cy="108" r="32" fill="#FD79A8"/>
      <circle cx="86" cy="102" r="9" fill="#222"/>
      <circle cx="114" cy="102" r="9" fill="#222"/>
      <circle cx="89" cy="99" r="3.5" fill="white"/>
      <circle cx="117" cy="99" r="3.5" fill="white"/>
      {isAttacking
        ? <path d="M84,118 Q100,106 116,118" stroke="#222" strokeWidth="3" fill="none"/>
        : <path d="M84,116 Q100,128 116,116" stroke="#222" strokeWidth="3" fill="none"/>
      }
      {/* 面具 */}
      <path d="M66,88 Q70,72 86,74 Q80,90 66,88" fill="#FFDD57" opacity="0.8"/>
      <path d="M134,88 Q130,72 114,74 Q120,90 134,88" fill="#6C63FF" opacity="0.8"/>
      {/* 帽子 */}
      <ellipse cx="100" cy="76" rx="38" ry="8" fill="#E84393"/>
      <polygon points="100,36 125,76 75,76" fill="#E84393"/>
      <polygon points="100,40 122,76 78,76" fill="#FF6EB4" opacity="0.5"/>
      <rect x="58" y="162" width="20" height="24" rx="10" fill="#FD79A8"/>
      <rect x="122" y="162" width="20" height="24" rx="10" fill="#FD79A8"/>
    </g>
  )
}

// 吃霸王餐的妖精 🍬
function FairySVG({ isAttacking }) {
  return (
    <g transform="translate(0,20)">
      {/* 翅膀 */}
      <ellipse cx="55" cy="120" rx="28" ry="16" fill="#55EFC4" opacity="0.8"
        transform="rotate(-25,55,120)" className="anim-wing-flap"/>
      <ellipse cx="145" cy="120" rx="28" ry="16" fill="#55EFC4" opacity="0.8"
        transform="rotate(25,145,120)" className="anim-wing-flap-r"/>
      {/* 身體 */}
      <ellipse cx="100" cy="148" rx="36" ry="32" fill="#55EFC4"/>
      {/* 頭 */}
      <circle cx="100" cy="105" r="28" fill="#55EFC4"/>
      {/* 耳朵 */}
      <polygon points="76,86 68,62 86,82" fill="#33D9B2"/>
      <polygon points="124,86 132,62 114,82" fill="#33D9B2"/>
      <circle cx="84" cy="100" r="8" fill="#222"/>
      <circle cx="116" cy="100" r="8" fill="#222"/>
      <circle cx="87" cy="97" r="3" fill="white"/>
      <circle cx="119" cy="97" r="3" fill="white"/>
      {isAttacking
        ? <path d="M88,114 Q100,105 112,114" stroke="#333" strokeWidth="2.5" fill="none"/>
        : <path d="M88,112 Q100,122 112,112" stroke="#333" strokeWidth="2.5" fill="none"/>
      }
      {/* 糖果 */}
      <g transform="translate(128,85)">
        <circle cx="0" cy="0" r="12" fill="#FF6B6B"/>
        {[0,60,120,180,240,300].map(a => (
          <line key={a} x1="0" y1="0" x2={10*Math.cos(a*Math.PI/180)} y2={10*Math.sin(a*Math.PI/180)}
            stroke="white" strokeWidth="2"/>
        ))}
      </g>
      <text x="100" y="170" textAnchor="middle" fontSize="11" fill="#005D4B">免錢！</text>
      <rect x="62" y="162" width="18" height="26" rx="9" fill="#55EFC4"/>
      <rect x="120" y="162" width="18" height="26" rx="9" fill="#55EFC4"/>
    </g>
  )
}
