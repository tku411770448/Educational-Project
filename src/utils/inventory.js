// =====================================================
// inventory 工具
// 統一處理新舊格式：
//
// 新格式（規格）：
// {
//   pet:    { owned_items: [...], active_items: [...] },
//   city:   { owned_items: [...], buildings:    [...] },
//   battle: { owned_items: [...], equipped:     [...] }
// }
//
// 舊格式（兼容讀取）：
// { ribbon: true, toy_ball: true, ... }
// =====================================================
import { SHOP_ITEMS } from '../config/games.config'

const ACTIVE_KEY = {
  pet:    'active_items',
  city:   'buildings',
  battle: 'equipped',
}

export function activeKeyOf(game) {
  return ACTIVE_KEY[game] || 'owned_items'
}

export function emptyGameInv(game) {
  return {
    owned_items:        [],
    [activeKeyOf(game)]: [],
  }
}

/** 不論新舊格式，回傳 game 的已購道具 ID 陣列 */
export function getOwnedItems(inventory, game) {
  if (!inventory) return []
  // 新格式
  const sub = inventory[game]
  if (sub && Array.isArray(sub.owned_items)) return sub.owned_items
  // 舊格式（平面 { id: true }）— 從中濾出此 game 的 shop items
  const shopIds = (SHOP_ITEMS[game] || []).map(i => i.id)
  return Object.keys(inventory).filter(
    k => inventory[k] === true && shopIds.includes(k)
  )
}

/** 取得目前啟用 / 配備中的道具 */
export function getActiveItems(inventory, game) {
  if (!inventory) return []
  const sub = inventory[game]
  if (sub && Array.isArray(sub[activeKeyOf(game)])) return sub[activeKeyOf(game)]
  // 舊格式：擁有的 = 啟用的
  return getOwnedItems(inventory, game)
}

export function isItemOwned(inventory, game, itemId) {
  return getOwnedItems(inventory, game).includes(itemId)
}

/**
 * 加入道具到 inventory，自動處理：
 * - 新格式優先
 * - 舊格式遷移到新格式
 * - 重複加入會自動去重
 */
export function addItemToInventory(inventory, game, itemId) {
  const cur = inventory || {}

  // 確保所有遊戲類別都存在新格式（並順帶遷移舊資料）
  const next = {
    pet:    cur.pet    && cur.pet.owned_items    ? { ...cur.pet }    : emptyGameInv('pet'),
    city:   cur.city   && cur.city.owned_items   ? { ...cur.city }   : emptyGameInv('city'),
    battle: cur.battle && cur.battle.owned_items ? { ...cur.battle } : emptyGameInv('battle'),
  }

  // 把舊格式（平面）的 key 遷進對應 game 子物件
  for (const g of ['pet', 'city', 'battle']) {
    const shopIds = (SHOP_ITEMS[g] || []).map(i => i.id)
    const legacy = Object.keys(cur).filter(
      k => cur[k] === true && shopIds.includes(k)
    )
    if (legacy.length) {
      next[g].owned_items = Array.from(new Set([
        ...(next[g].owned_items || []), ...legacy,
      ]))
      const ak = activeKeyOf(g)
      next[g][ak] = Array.from(new Set([
        ...(next[g][ak] || []), ...legacy,
      ]))
    }
  }

  // 加入新道具
  const sub = next[game] || emptyGameInv(game)
  const ak  = activeKeyOf(game)
  next[game] = {
    ...sub,
    owned_items: Array.from(new Set([...(sub.owned_items || []), itemId])),
    [ak]:        Array.from(new Set([...(sub[ak]         || []), itemId])),
  }

  return next
}
