// =====================================================
// 道具展示元件
// 把學生 / 英雄擁有的道具顯示在角色周圍
// 圖片優先用 assets.config.js，沒設定則退回 emoji
// =====================================================
import { SHOP_ITEMS } from '../config/games.config'
import { getItemImage } from '../config/assets.config'
import { getOwnedItems } from '../utils/inventory'

export default function InventoryDisplay({
  inventory,
  game,
  size       = 'md',     // 'sm' | 'md' | 'lg'
  showLabels = true,
  className  = '',
  emptyText  = '尚未購買任何道具',
}) {
  const owned = getOwnedItems(inventory, game)
  const items = SHOP_ITEMS[game] || []
  const ownedFull = owned
    .map(id => items.find(it => it.id === id))
    .filter(Boolean)

  if (!ownedFull.length) {
    return (
      <div className={`inventory-display empty ${size} ${className}`}>
        <div className="inv-empty-text">{emptyText}</div>
      </div>
    )
  }

  return (
    <div className={`inventory-display ${size} ${className}`}>
      <div className="inv-title">🎒 擁有的道具 ({ownedFull.length})</div>
      <div className="inv-items">
        {ownedFull.map(item => {
          const img = getItemImage(game, item.id)
          return (
            <div key={item.id} className="inv-item" title={item.name}>
              {img
                ? <img src={img} alt={item.name} className="inv-img"/>
                : <span className="inv-emoji">{item.emoji}</span>}
              {showLabels && <div className="inv-name">{item.name}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
