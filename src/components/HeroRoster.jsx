import CharacterDisplay from './CharacterDisplay'
import { getCharConfig, SHOP_ITEMS } from '../config/games.config'
import { getItemImage } from '../config/assets.config'
import { getOwnedItems } from '../utils/inventory'

export default function HeroRoster({ heroes = [] }) {
  if (!heroes.length) {
    return (
      <div className="hero-roster empty">
        <div className="hero-roster-title">英雄陣容</div>
        <p className="hero-roster-empty">達到頂標後，你的英雄將在此留名！</p>
      </div>
    )
  }

  return (
    <div className="hero-roster">
      <div className="hero-roster-title">英雄陣容 ({heroes.length})</div>
      <div className="hero-list">
        {heroes.map((hero, i) => {
          const cfg = getCharConfig(hero.game, hero.character)
          const ownedIds = getOwnedItems(hero.inventory, hero.game)
          const ownedItems = (SHOP_ITEMS[hero.game] || [])
            .filter(item => ownedIds.includes(item.id))
          return (
            <div key={i} className="hero-card">
              <CharacterDisplay
                game={hero.game} character={hero.character}
                gender={hero.gender} points={200}
                size={80}/>
              <div className="hero-info">
                <div className="hero-name">{cfg?.name || hero.character}</div>
                <div className="hero-stage">{cfg?.stages?.[3] || 'Lv MAX'}</div>
                <div className="hero-rebirth">#{hero.rebirthCount} 轉生</div>
                {ownedItems.length > 0 && (
                  <div className="hero-items">
                    {ownedItems.slice(0, 4).map(it => {
                      const img = getItemImage(hero.game, it.id)
                      return img
                        ? <img key={it.id} src={img} alt={it.name} title={it.name} className="hero-item-img"/>
                        : <span key={it.id} title={it.name}>{it.emoji}</span>
                    })}
                    {ownedItems.length > 4 && <span>+{ownedItems.length - 4}</span>}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
