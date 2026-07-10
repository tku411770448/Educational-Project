// =====================================================
// 圖片資源管理系統
//
// 規則：
// - 字串不為空 → 使用該網址圖片
// - 空字串 → 自動退回原本的 SVG
// - 想換圖只要改這個檔案，其他程式碼完全不動
//
// 進化階段：stage1 (0點)/stage2/stage3/stage4 (200點)
// =====================================================

export const ASSETS = {
  // ── 寵物養成 ──
  pets: {
    cat: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    dog: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    sheep: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    mage: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    trickster: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    myth_pet: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
  },

  // ── 城市建造（不分男女）──
  cities: {
    normal_city: { stage1: '', stage2: '', stage3: '', stage4: '' },
    myth_city:   { stage1: '', stage2: '', stage3: '', stage4: '' },
  },

  // ── 戰鬥職業 ──
  battle: {
    warrior: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    archer: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    mage_b: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    assassin: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    paladin: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    healer: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
    myth_hero: {
      male:   { stage1: '', stage2: '', stage3: '', stage4: '' },
      female: { stage1: '', stage2: '', stage3: '', stage4: '' },
    },
  },

  // ── 商店道具 ──
  items: {
    pet: {
      toy_ball:      '',
      ribbon:        '',
      bouncy_ball:   '',
      special_food:  '',
      training_gear: '',
      cozy_house:    '',
      stage:         '',
      castle:        '',
    },
    city: {
      streetlight:    '',
      garden:         '',
      bench:          '',
      park:           '',
      market:         '',
      library:        '',
      bank:           '',
      concert_hall:   '',
      amusement_park: '',
    },
    battle: {
      crystal:       '',
      potion:        '',
      iron_sword:    '',
      shield:        '',
      elf_bow:       '',
      thunder_staff: '',
      magic_crown:   '',
    },
  },

  // ── 週五惡勢力 ──
  enemies: {
    enemy_trickster: '',  // 搗蛋鬼幫派
    enemy_lazy:      '',  // 懶惰蟲軍團
    enemy_chaos:     '',  // 混亂漩渦精靈
    enemy_fox:       '',  // 狡猾狐狸偵探社
    enemy_cloud:     '',  // 忘記雲朵
    enemy_snail:     '',  // 拖延蝸牛聯盟
    enemy_mask:      '',  // 偽裝大師劇團
    enemy_candy:     '',  // 分心糖果妖精
  },
}

// =====================================================
// Helper：取得角色圖片網址（找不到回 null → 用 SVG）
// stage 0..3 對應 stage1..stage4
// =====================================================
export function getCharacterImage(game, character, gender, stage) {
  const key = `stage${(stage || 0) + 1}`

  if (game === 'pet') {
    return ASSETS.pets?.[character]?.[gender]?.[key] || null
  }
  if (game === 'city') {
    // 城市不分男女
    return ASSETS.cities?.[character]?.[key] || null
  }
  if (game === 'battle') {
    return ASSETS.battle?.[character]?.[gender]?.[key] || null
  }
  return null
}

// =====================================================
// Helper：取得商店道具圖
// =====================================================
export function getItemImage(game, itemId) {
  return ASSETS.items?.[game]?.[itemId] || null
}

// =====================================================
// Helper：取得惡勢力圖
// =====================================================
export function getEnemyImage(enemyId) {
  return ASSETS.enemies?.[enemyId] || null
}
