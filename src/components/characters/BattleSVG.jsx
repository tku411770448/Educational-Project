// 戰鬥職業 SVG（統一元件）
// character: warrior/archer/mage_b/assassin/paladin/healer/myth_hero
// stage 0-3, gender male/female
const BATTLE_CONFIG = {
  warrior: {
    armorColor:  ['#CC3333','#AA2222','#881111','#660000'],
    skinColor:   '#FFDAB9',
    weapon: 'sword',
    accent: '#FFD700',
  },
  archer: {
    armorColor:  ['#336633','#224422','#113311','#002200'],
    skinColor:   '#FFDAB9',
    weapon: 'bow',
    accent: '#88FF88',
  },
  mage_b: {
    armorColor:  ['#6633AA','#551199','#440088','#330077'],
    skinColor:   '#FFDAB9',
    weapon: 'staff',
    accent: '#BB88FF',
  },
  assassin: {
    armorColor:  ['#334455','#223344','#112233','#001122'],
    skinColor:   '#CCAA88',
    weapon: 'dagger',
    accent: '#00FFAA',
  },
  paladin: {
    armorColor:  ['#DDAA22','#CC9911','#BB8800','#AA7700'],
    skinColor:   '#FFDAB9',
    weapon: 'holy_sword',
    accent: '#FFFFFF',
  },
  healer: {
    armorColor:  ['#22BBAA','#119988','#008877','#007766'],
    skinColor:   '#FFDAB9',
    weapon: 'heal_staff',
    accent: '#AAFFEE',
  },
  myth_hero: {
    armorColor:  ['#FFD700','#FFB800','#FF9900','#FF7700'],
    skinColor:   '#FFDAB9',
    weapon: 'myth_blade',
    accent: '#FFFFFF',
  },
}

function WeaponSVG({ type, stage, accent }) {
  switch(type) {
    case 'sword': return (
      <g transform="translate(125,80)">
        <rect x="-3" y="-50" width="6" height="80" rx="2" fill="#AAAAAA"/>
        <rect x="-12" y="-10" width="24" height="6" rx="2" fill="#888888"/>
        <polygon points="0,-70 -4,-50 4,-50" fill="#DDDDDD"/>
        {stage >= 2 && <ellipse cx="0" cy="-35" rx="5" ry="40" fill={accent} opacity="0.2" className="anim-glow-pulse"/>}
      </g>
    )
    case 'bow': return (
      <g transform="translate(120,90)">
        <path d="M0,-45 Q22,0 0,45" stroke="#8B4513" strokeWidth="4" fill="none"/>
        <line x1="0" y1="-43" x2="0" y2="43" stroke="#888" strokeWidth="1.5"/>
        <line x1="-18" y1="0" x2="0" y2="0" stroke="#888" strokeWidth="1.5"/>
        <polygon points="-18,0 -12,-3 -12,3" fill="#888"/>
      </g>
    )
    case 'staff': return (
      <g transform="translate(120,80)">
        <line x1="0" y1="-55" x2="0" y2="70" stroke="#6B3A2A" strokeWidth="5" strokeLinecap="round"/>
        <circle cx="0" cy="-55" r="12" fill={accent} opacity="0.9" className="anim-glow-pulse"/>
        <circle cx="0" cy="-55" r="7"  fill="#9B59B6"/>
      </g>
    )
    case 'dagger': return (
      <g transform="translate(118,85)">
        <polygon points="0,-40 -3,-10 3,-10" fill="#CCCCCC"/>
        <rect x="-8" y="-10" width="16" height="4" rx="1" fill="#888"/>
        <rect x="-2" y="-6"  width="4"  height="20" rx="1" fill="#5D3A1A"/>
        <polygon points="0,-40 -3,-10 3,-10" fill="none" stroke={accent} strokeWidth="1" opacity="0.6"/>
      </g>
    )
    case 'holy_sword': return (
      <g transform="translate(125,80)">
        <rect x="-3" y="-55" width="6" height="85" rx="2" fill="#EEEEEE"/>
        <rect x="-15" y="-8" width="30" height="6" rx="2" fill="#DDDDAA"/>
        <polygon points="0,-75 -5,-55 5,-55" fill="#FFFFFF"/>
        <ellipse cx="0" cy="-35" rx="8" ry="45" fill={accent} opacity="0.25" className="anim-glow-pulse"/>
      </g>
    )
    case 'heal_staff': return (
      <g transform="translate(120,80)">
        <line x1="0" y1="-55" x2="0" y2="70" stroke="#5D8A66" strokeWidth="5" strokeLinecap="round"/>
        <line x1="-10" y1="-50" x2="10" y2="-50" stroke={accent} strokeWidth="4"/>
        <line x1="0" y1="-60"  x2="0"  y2="-40" stroke={accent} strokeWidth="4"/>
        <circle cx="0" cy="-50" r="14" fill="none" stroke={accent} strokeWidth="2" opacity="0.5" className="anim-glow-pulse"/>
      </g>
    )
    case 'myth_blade': return (
      <g transform="translate(125,75)">
        <polygon points="0,-70 -5,-20 5,-20" fill="#FFD700"/>
        <polygon points="0,-70 -5,-20 5,-20" fill="none" stroke="#FFF" strokeWidth="1.5" opacity="0.7"/>
        <rect x="-4" y="-20" width="8" height="90" rx="3" fill="#FFB800"/>
        <rect x="-15" y="-5" width="30" height="7" rx="3" fill="#CC9900"/>
        {[0,1,2].map(i => (
          <ellipse key={i} cx="0" cy={-45+i*20} rx="8" ry="8"
            fill="#FFD700" opacity="0.3" className="anim-glow-pulse"
            style={{animationDelay:`${i*0.3}s`}}/>
        ))}
      </g>
    )
    default: return null
  }
}

export default function BattleSVG({ character = 'warrior', stage = 0, gender = 'male', action = null }) {
  const cfg   = BATTLE_CONFIG[character] || BATTLE_CONFIG.warrior
  const armor = cfg.armorColor[stage] || cfg.armorColor[0]
  const skin  = cfg.skinColor
  const isMythHero = character === 'myth_hero'

  return (
    <svg viewBox="0 0 160 210" xmlns="http://www.w3.org/2000/svg"
      className={`char-svg ${action ? `anim-${action}` : ''}`}
      style={{ width: '100%', height: '100%', overflow: 'visible' }}>

      {/* 神話光環 */}
      {(isMythHero || stage === 3) && (
        <ellipse cx="80" cy="200" rx="55" ry="8" fill="#FFD70044" className="anim-glow-pulse"/>
      )}

      {/* 武器 */}
      <WeaponSVG type={cfg.weapon} stage={stage} accent={cfg.accent}/>

      {/* 盾牌（warrior/paladin） */}
      {(character === 'warrior' || character === 'paladin') && (
        <g transform="translate(35,95)">
          <ellipse cx="0" cy="0" rx="20" ry="26" fill={armor}/>
          <ellipse cx="0" cy="0" rx="15" ry="20" fill="none" stroke={cfg.accent} strokeWidth="2.5"/>
          {character === 'paladin' && (
            <text x="0" y="6" textAnchor="middle" fontSize="18" fill={cfg.accent}>✦</text>
          )}
        </g>
      )}

      {/* 身體（盔甲） */}
      <rect x="50" y="112" width="60" height="58" rx="12" fill={armor}/>
      {/* 盔甲細節 */}
      <line x1="80" y1="112" x2="80" y2="170" stroke="#00000033" strokeWidth="3"/>
      {stage >= 2 && (
        <ellipse cx="80" cy="130" rx="15" ry="8" fill={cfg.accent} opacity="0.4"/>
      )}

      {/* 頭部 */}
      <circle cx="80" cy="86" r="26" fill={skin}/>

      {/* 頭盔/帽子 */}
      {character === 'warrior' || character === 'paladin' ? (
        <path d={`M${54},${86} Q${54},${56} ${80},${52} Q${106},${56} ${106},${86}`}
          fill={armor} stroke={cfg.accent} strokeWidth="1.5"/>
      ) : character === 'mage_b' || character === 'myth_hero' ? (
        <polygon points="80,44 106,90 54,90" fill={armor}/>
      ) : character === 'assassin' ? (
        <path d="M56,78 Q56,52 80,50 Q104,52 104,78" fill="#223344"/>
      ) : null}

      {/* 眼睛 */}
      <circle cx="72" cy="88" r="6" fill="#222"/>
      <circle cx="88" cy="88" r="6" fill="#222"/>
      <circle cx="74" cy="86" r="2" fill="white"/>
      <circle cx="90" cy="86" r="2" fill="white"/>

      {/* 嘴 */}
      <path d="M73,96 Q80,102 87,96" stroke="#555" strokeWidth="1.5" fill="none"/>

      {/* 性別：女生有髮飾 */}
      {gender === 'female' && (
        <g transform="translate(100,60)">
          <ellipse cx="0" cy="0" rx="8" ry="5" fill="#FF6EB4" transform="rotate(-30)"/>
          <ellipse cx="0" cy="0" rx="8" ry="5" fill="#FF6EB4" transform="rotate(30)"/>
          <circle cx="0" cy="0" r="3.5" fill="#FF90C8"/>
        </g>
      )}

      {/* 手臂 */}
      <rect x="30" y="115" width="22" height="42" rx="10" fill={armor}/>
      <rect x="108" y="115" width="22" height="42" rx="10" fill={armor}/>
      <ellipse cx="41"  cy="157" rx="11" ry="7" fill={skin}/>
      <ellipse cx="119" cy="157" rx="11" ry="7" fill={skin}/>

      {/* 腿 */}
      <rect x="55" y="168" width="24" height="36" rx="10" fill={armor}/>
      <rect x="81" y="168" width="24" height="36" rx="10" fill={armor}/>

      {/* 鞋子 */}
      <ellipse cx="67" cy="204" rx="14" ry="7" fill="#333"/>
      <ellipse cx="93" cy="204" rx="14" ry="7" fill="#333"/>

      {/* 稱號光環 stage3 */}
      {stage === 3 && (
        <ellipse cx="80" cy="58" rx="24" ry="6" fill="none" stroke={cfg.accent}
          strokeWidth="3" className="anim-halo-spin"/>
      )}

      {/* 神話英雄額外光效 */}
      {isMythHero && (
        <>
          {[0,72,144,216,288].map((a,i) => (
            <circle key={i} r="4" fill="#FFD700" opacity="0.7"
              cx={80 + 65*Math.cos(a*Math.PI/180)} cy={110 + 65*Math.sin(a*Math.PI/180)}
              className="anim-float-particle" style={{animationDelay:`${i*0.3}s`}}/>
          ))}
        </>
      )}
    </svg>
  )
}
