import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStudent } from '../contexts/StudentContext'
import { SHOP_ITEMS, GACHA_NORMAL, GACHA_PREMIUM } from '../config/games.config'
import { getItemImage } from '../config/assets.config'
import { isItemOwned } from '../utils/inventory'
import CharacterDisplay from '../components/CharacterDisplay'
import InventoryDisplay from '../components/InventoryDisplay'
import GachaModal from '../components/GachaModal'

const CATEGORIES = [
  { id: 'small',  label: '小道具' },
  { id: 'medium', label: '中道具' },
  { id: 'large',  label: '大道具' },
]

export default function ShopPage() {
  const navigate = useNavigate()
  const { student, buyItem } = useStudent()
  const [purchasing, setPurchasing] = useState(null)
  const [feedback,   setFeedback]   = useState(null)
  const [gachaType,  setGachaType]  = useState(null)

  if (!student) {
    return <div className="page"><p>請先選擇學生。</p></div>
  }

  const items = SHOP_ITEMS[student.current_game] || []
  const pts   = student.game_points

  // 扭蛋每日次數
  const today        = new Date().toISOString().slice(0, 10)
  const isToday      = student.last_gacha_reset === today
  const normalLeft   = isToday
    ? Math.max(0, GACHA_NORMAL.dailyLimit  - (student.gacha_count_today   || 0))
    : GACHA_NORMAL.dailyLimit
  const premiumLeft  = isToday
    ? Math.max(0, GACHA_PREMIUM.dailyLimit - (student.gacha_premium_today || 0))
    : GACHA_PREMIUM.dailyLimit
  const canNormal    = pts >= GACHA_NORMAL.price  && normalLeft  > 0
  const canPremium   = pts >= GACHA_PREMIUM.price && premiumLeft > 0

  async function handleBuy(item) {
    if (isItemOwned(student.inventory, student.current_game, item.id)) return
    if (pts < item.price) return
    setPurchasing(item.id)
    const { error } = await buyItem(item.id, item.price)
    setPurchasing(null)
    if (error) {
      setFeedback({ type: 'error', text: '購買失敗：' + (error.message || error) })
    } else {
      setFeedback({ type: 'ok', text: `成功購買「${item.name}」！🎉` })
    }
    setTimeout(() => setFeedback(null), 2000)
  }

  return (
    <div className="page shop-page">
      <div className="shop-header">
        <h1 className="page-title">🛒 商店</h1>
        <div className="shop-pts">{pts} 點</div>
      </div>

      <div className="shop-char-mini">
        <CharacterDisplay
          game={student.current_game}
          character={student.current_character}
          gender={student.current_gender}
          points={student.game_points}
          size={120}/>
        <InventoryDisplay
          inventory={student.inventory}
          game={student.current_game}
          size="sm"
          showLabels={false}
          emptyText=""/>
      </div>

      {feedback && (
        <div className={`shop-feedback ${feedback.type} anim-pop`}>
          {feedback.text}
        </div>
      )}

      {/* ── 扭蛋區 ── */}
      <div className="shop-section">
        <h2 className="shop-section-title">🎰 扭蛋區</h2>
        <div className="gacha-direct-row">
          <button
            className={`btn-gacha-direct normal ${!canNormal ? 'disabled' : ''}`}
            onClick={() => canNormal && setGachaType('normal')}
            disabled={!canNormal}>
            <div className="gd-emoji">🎰</div>
            <div className="gd-title">普通扭蛋</div>
            <div className="gd-price">{GACHA_NORMAL.price} 點</div>
            <div className="gd-sub">
              {pts < GACHA_NORMAL.price
                ? `差 ${GACHA_NORMAL.price - pts} 點`
                : normalLeft <= 0 ? '今日已滿' : `今日剩 ${normalLeft} 次`}
            </div>
          </button>
          <button
            className={`btn-gacha-direct premium ${!canPremium ? 'disabled' : ''}`}
            onClick={() => canPremium && setGachaType('premium')}
            disabled={!canPremium}>
            <div className="gd-emoji">✨</div>
            <div className="gd-title">大型扭蛋</div>
            <div className="gd-price">{GACHA_PREMIUM.price} 點</div>
            <div className="gd-sub">
              {pts < GACHA_PREMIUM.price
                ? `差 ${GACHA_PREMIUM.price - pts} 點`
                : premiumLeft <= 0 ? '今日已滿' : `今日剩 ${premiumLeft} 次`}
            </div>
            <div className="gd-rare-hint">含5%神話獎</div>
          </button>
        </div>
      </div>

      {CATEGORIES.map(cat => {
        const catItems = items.filter(i => i.category === cat.id)
        if (!catItems.length) return null
        return (
          <div key={cat.id} className="shop-section">
            <h2 className="shop-section-title">{cat.label}</h2>
            <div className="shop-grid">
              {catItems.map(item => {
                const owned     = isItemOwned(student.inventory, student.current_game, item.id)
                const canAfford = pts >= item.price
                const buying    = purchasing === item.id
                const itemImg   = getItemImage(student.current_game, item.id)
                return (
                  <div key={item.id}
                    className={`shop-item ${owned ? 'owned' : ''} ${!canAfford && !owned ? 'cant-afford' : ''}`}>
                    {itemImg
                      ? <img src={itemImg} alt={item.name} className="shop-item-img"/>
                      : <div className="shop-item-emoji">{item.emoji}</div>}
                    <div className="shop-item-name">{item.name}</div>
                    <div className="shop-item-desc">{item.desc}</div>
                    <div className="shop-item-price">{item.price} 點</div>
                    {owned ? (
                      <button className="shop-buy owned-tag" disabled>已擁有 ✓</button>
                    ) : !canAfford ? (
                      <button className="shop-buy disabled" disabled>差 {item.price - pts} 點</button>
                    ) : (
                      <button className="shop-buy" onClick={() => handleBuy(item)} disabled={buying}>
                        {buying ? '購買中...' : '購買'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

      <button className="btn-back" onClick={() => navigate('/')}>← 返回</button>

      {gachaType && (
        <GachaModal initialType={gachaType} onClose={() => setGachaType(null)}/>
      )}
    </div>
  )
}
