// 統一角色展示元件
// 順序：先查 assets.config.js 圖片網址，沒有才用 SVG fallback
import CatSVG       from './characters/CatSVG'
import DogSVG       from './characters/DogSVG'
import SheepSVG     from './characters/SheepSVG'
import MageSVG      from './characters/MageSVG'
import TricksterSVG from './characters/TricksterSVG'
import MythPetSVG   from './characters/MythPetSVG'
import CitySVG      from './characters/CitySVG'
import BattleSVG    from './characters/BattleSVG'
import { getStage } from '../config/games.config'
import { getCharacterImage } from '../config/assets.config'

export default function CharacterDisplay({
  game       = 'pet',
  character  = 'cat',
  gender     = 'male',
  points     = 0,
  action     = null,
  score      = 0,
  size       = 160,
  className  = '',
  style      = {},
}) {
  const stage = getStage(points, game)

  // ── 先試圖片網址 ──
  const imageUrl = getCharacterImage(game, character, gender, stage)
  if (imageUrl) {
    return (
      <div
        className={`character-display ${className} ${action ? `anim-${action}` : ''}`}
        style={{ width: size, height: size, ...style }}
      >
        <img
          src={imageUrl}
          alt={character}
          className="asset-img"
          draggable={false}
        />
      </div>
    )
  }

  // ── 退回 SVG fallback ──
  const props = { stage, gender, action, score }

  const svgNode = (() => {
    if (game === 'pet') {
      switch(character) {
        case 'cat':       return <CatSVG       {...props}/>
        case 'dog':       return <DogSVG       {...props}/>
        case 'sheep':     return <SheepSVG     {...props}/>
        case 'mage':      return <MageSVG      {...props}/>
        case 'trickster': return <TricksterSVG {...props}/>
        case 'myth_pet':  return <MythPetSVG   {...props}/>
        default:          return <CatSVG       {...props}/>
      }
    }
    if (game === 'city') {
      return <CitySVG stage={stage} isMyth={character === 'myth_city'} action={action}/>
    }
    if (game === 'battle') {
      return <BattleSVG character={character} stage={stage} gender={gender} action={action}/>
    }
    return null
  })()

  return (
    <div
      className={`character-display ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      {svgNode}
    </div>
  )
}
