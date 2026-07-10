// =====================================================
// 遊戲全域設定檔
// =====================================================

export const STUDENTS = ['小明', '小華', '小美', '小強', '小玲']

export const REBIRTH_THRESHOLD = 200

// 進化閾值：pet 用 [0,50,120,200]，city/battle 同
export const EVOLUTION_THRESHOLDS = {
  pet:    [0, 50, 120, 200],
  city:   [0, 50, 120, 200],
  battle: [0, 50, 120, 200],
}

// =====================================================
// 寵物養成角色定義
// =====================================================
export const PET_CHARACTERS = {
  cat: {
    name: '貓咪',
    type: '敏捷型',
    color: '#FFA500',
    stages: ['小奶貓', '活潑貓', '霸氣貓', '貓皇'],
    skills: [
      { id: 'tsundere',   name: '傲嬌翻白眼', trigger: 'grade_done',   desc: '批改完成後轉身蹭臉' },
      { id: 'paw_stamp',  name: '踩踩踏板',   trigger: 'score_gte_8',  desc: '分數≥8留下小腳印' },
      { id: 'rolling',    name: '撒嬌打滾',   trigger: 'streak_3',     desc: '連續3天上傳解鎖' },
    ],
  },
  dog: {
    name: '狗狗',
    type: '忠誠型',
    color: '#C49A6C',
    stages: ['小奶狗', '活力狗', '忠誠犬', '犬王'],
    skills: [
      { id: 'tail_wag',   name: '瘋狂搖尾巴', trigger: 'score_based',  desc: '分數越高搖越快' },
      { id: 'fetch_ball', name: '叼球獻寶',   trigger: 'score_9_10',   desc: '分數9-10叼球跑來' },
      { id: 'reunion',    name: '等你回來',   trigger: 'break_2days',  desc: '斷2天後撲過來' },
    ],
  },
  sheep: {
    name: '小羊',
    type: '治癒型',
    color: '#F0F0F0',
    stages: ['小白羊', '草地羊', '花仙羊', '天使羊'],
    skills: [
      { id: 'cloud_float',  name: '棉花雲漂浮', trigger: 'grade_done',    desc: '批改完成飄出棉花糖雲' },
      { id: 'comfort',      name: '沒關係陪你', trigger: 'score_lte_4',   desc: '分數≤4走來安慰' },
      { id: 'spring_field', name: '春風治癒場', trigger: 'streak_5_good', desc: '連續5天≥8分花朵盛開' },
    ],
  },
  mage: {
    name: '法師寵物',
    type: '魔法型',
    color: '#9B59B6',
    stages: ['見習魔法師', '星術師', '月靈法師', '星神魔導士'],
    skills: [
      { id: 'magic_circle',   name: '魔法星陣',     trigger: 'grade_done',   desc: '旋轉魔法陣粒子特效' },
      { id: 'rainbow_burst',  name: '彩虹魔法爆發', trigger: 'score_10',     desc: '分數10七彩光束3秒' },
      { id: 'crystal_ball',   name: '預言水晶球',   trigger: 'first_weekly', desc: '每週第一次批改' },
      { id: 'lightning',      name: '召喚閃電',     trigger: 'level_up',     desc: '升級時閃電動畫' },
    ],
  },
  trickster: {
    name: '搗蛋寵物',
    type: '混亂型',
    color: '#2ECC71',
    stages: ['小搗蛋', '小惡魔', '惡作劇王', '混亂之王'],
    skills: [
      { id: 'steal_eraser',   name: '偷走橡皮擦', trigger: 'random',       desc: '拿走後無辜眼神' },
      { id: 'trip_fall',      name: '跌倒爬起',   trigger: 'score_lte_5',  desc: '分數≤5誇張跌倒' },
      { id: 'funny_face',     name: '扮鬼臉',     trigger: 'daily_random', desc: '每日隨機溫和有趣' },
      { id: 'mimic_teacher',  name: '模仿老師',   trigger: 'score_10',     desc: '分數10戴眼鏡模仿' },
    ],
  },
  myth_pet: {
    name: '神話寵物',
    type: '神話型',
    color: '#FFD700',
    isMyth: true,
    stages: ['神話幼體', '神話覺醒', '神話降臨', '神話永恆'],
    skills: [
      { id: 'starfall',     name: '星空降臨', trigger: 'grade_done', desc: '畫面短暫變星空' },
      { id: 'myth_burst',   name: '神話爆發', trigger: 'score_10',   desc: '全畫面特效5秒' },
      { id: 'myth_evolve',  name: '神話進化', trigger: 'level_up',   desc: '最壯觀進化動畫' },
    ],
  },
}

// =====================================================
// 城市建造定義
// =====================================================
export const CITY_CHARACTERS = {
  normal_city: {
    name: '普通城市',
    type: '建造型',
    color: '#3498DB',
    stages: ['空地', '木屋', '村莊', '現代城市'],
  },
  myth_city: {
    name: '神話城市',
    type: '神話建造型',
    color: '#E74C3C',
    isMyth: true,
    stages: ['神話廢墟', '神話小鎮', '神話都市', '永恆之城'],
  },
}

// =====================================================
// 戰鬥職業定義
// =====================================================
export const BATTLE_CHARACTERS = {
  warrior: {
    name: '戰士',
    type: '物理型',
    color: '#E74C3C',
    stages: ['新兵', '戰士', '騎士', '聖騎士王'],
  },
  archer: {
    name: '弓箭手',
    type: '遠程型',
    color: '#27AE60',
    stages: ['學徒', '弓手', '神射手', '精靈弓王'],
  },
  mage_b: {
    name: '法師',
    type: '魔法型',
    color: '#8E44AD',
    stages: ['魔法學徒', '術士', '法師', '大魔導士'],
  },
  assassin: {
    name: '刺客',
    type: '敏捷型',
    color: '#2C3E50',
    stages: ['影子', '刺客', '暗殺者', '暗影王'],
  },
  paladin: {
    name: '聖騎士',
    type: '神聖型',
    color: '#F39C12',
    stages: ['見習生', '聖騎士', '聖戰士', '光明勇者'],
  },
  healer: {
    name: '治癒師',
    type: '治癒型',
    color: '#1ABC9C',
    stages: ['學徒', '治癒師', '聖治師', '生命守護者'],
  },
  myth_hero: {
    name: '神話勇者',
    type: '神話型',
    color: '#FFD700',
    isMyth: true,
    stages: ['神話英雄', '神話王者', '神話天神', '神話永恆勇者'],
  },
}

// =====================================================
// 週五活動惡勢力定義
// id 對應 assets.config.js 的 enemies 鍵值
// =====================================================
export const ENEMIES = [
  { id: 'enemy_trickster', name: '搗蛋鬼幫派',     emoji: '😜', color: '#FF6B6B', hp: 100 },
  { id: 'enemy_lazy',      name: '懶惰蟲軍團',     emoji: '🐛', color: '#95E67A', hp: 80  },
  { id: 'enemy_chaos',     name: '混亂漩渦精靈',   emoji: '🌀', color: '#74B9FF', hp: 90  },
  { id: 'enemy_fox',       name: '狡猾狐狸偵探社', emoji: '🦊', color: '#FDCB6E', hp: 110 },
  { id: 'enemy_cloud',     name: '忘記雲朵',       emoji: '☁️', color: '#DFE6E9', hp: 70  },
  { id: 'enemy_snail',     name: '拖延蝸牛聯盟',   emoji: '🐌', color: '#A29BFE', hp: 85  },
  { id: 'enemy_mask',      name: '偽裝大師劇團',   emoji: '🎭', color: '#FD79A8', hp: 95  },
  { id: 'enemy_candy',     name: '分心糖果妖精',   emoji: '🍬', color: '#55EFC4', hp: 75  },
]

// =====================================================
// 商店道具定義
// id 對應 assets.config.js 的 items.{game} 鍵值
// =====================================================
export const SHOP_ITEMS = {
  pet: [
    { id: 'ribbon',        name: '蝴蝶結',   price: 5,  category: 'small',  emoji: '🎀', desc: '可愛的蝴蝶結裝飾' },
    { id: 'toy_ball',      name: '毛線球',   price: 8,  category: 'small',  emoji: '🧶', desc: '毛線球玩具' },
    { id: 'bouncy_ball',   name: '彈力球',   price: 10, category: 'small',  emoji: '⚽', desc: '彈來彈去的球' },
    { id: 'special_food',  name: '特殊食物', price: 12, category: 'small',  emoji: '🍖', desc: '美味的特殊食物' },
    { id: 'training_gear', name: '訓練器材', price: 15, category: 'medium', emoji: '🏋️', desc: '讓寵物更強壯' },
    { id: 'cozy_house',    name: '舒適小屋', price: 20, category: 'medium', emoji: '🏠', desc: '溫暖的小屋' },
    { id: 'stage',         name: '表演舞台', price: 25, category: 'medium', emoji: '🎪', desc: '讓寵物表演的舞台' },
    { id: 'castle',        name: '豪華城堡', price: 60, category: 'large',  emoji: '🏯', desc: '最豪華的城堡' },
  ],
  city: [
    { id: 'bench',          name: '長椅',   price: 5,  category: 'small',  emoji: '🪑', desc: '公園長椅' },
    { id: 'garden',         name: '花圃',   price: 6,  category: 'small',  emoji: '🌷', desc: '美麗的花圃' },
    { id: 'streetlight',    name: '路燈',   price: 8,  category: 'small',  emoji: '💡', desc: '城市路燈' },
    { id: 'park',           name: '公園',   price: 20, category: 'medium', emoji: '🌳', desc: '大型公園' },
    { id: 'market',         name: '市集',   price: 25, category: 'medium', emoji: '🛒', desc: '熱鬧的市集' },
    { id: 'library',        name: '圖書館', price: 30, category: 'medium', emoji: '📚', desc: '知識的殿堂' },
    { id: 'bank',           name: '銀行',   price: 45, category: 'large',  emoji: '🏦', desc: '城市銀行' },
    { id: 'concert_hall',   name: '音樂廳', price: 50, category: 'large',  emoji: '🎵', desc: '雄偉的音樂廳' },
    { id: 'amusement_park', name: '遊樂園', price: 60, category: 'large',  emoji: '🎡', desc: '歡樂的遊樂園' },
  ],
  battle: [
    { id: 'crystal',       name: '閃耀結晶', price: 8,  category: 'small',  emoji: '💎', desc: '閃閃發亮的結晶' },
    { id: 'potion',        name: '強化藥水', price: 10, category: 'small',  emoji: '🧪', desc: '提升戰鬥力' },
    { id: 'iron_sword',    name: '鐵劍',     price: 15, category: 'medium', emoji: '⚔️', desc: '鋒利的鐵劍' },
    { id: 'shield',        name: '騎士盾牌', price: 20, category: 'medium', emoji: '🛡️', desc: '堅固的盾牌' },
    { id: 'elf_bow',       name: '精靈弓',   price: 25, category: 'medium', emoji: '🏹', desc: '精準的精靈弓' },
    { id: 'thunder_staff', name: '雷電法杖', price: 30, category: 'medium', emoji: '⚡', desc: '蘊含雷電的法杖' },
    { id: 'magic_crown',   name: '魔法頭冠', price: 35, category: 'large',  emoji: '👑', desc: '神秘的魔法頭冠' },
  ],
}

// =====================================================
// 扭蛋獎勵定義
// =====================================================
export const GACHA_NORMAL = {
  price: 5,
  dailyLimit: 3,
  results: [
    { rarity: '好運獎', weight: 50, type: 'points', min: 5,  max: 8,  label: '好運！獲得', color: '#2ECC71' },
    { rarity: '保底獎', weight: 50, type: 'points', min: 2,  max: 4,  label: '獲得',       color: '#95A5A6' },
  ],
}

export const GACHA_PREMIUM = {
  price: 20,
  dailyLimit: 1,
  results: [
    { rarity: '好運獎', weight: 50, type: 'points',     min: 18, max: 25, label: '好運！獲得',   color: '#2ECC71' },
    { rarity: '保底獎', weight: 30, type: 'points',     min: 8,  max: 12, label: '獲得',         color: '#95A5A6' },
    { rarity: '稀有獎', weight: 15, type: 'decoration', item: '限定造型裝飾', label: '獲得限定！', color: '#9B59B6' },
    { rarity: '神話獎', weight: 5,  type: 'special',    item: '稱號徽章',    label: '神話！',      color: '#FFD700' },
  ],
}

// =====================================================
// 轉生稱號
// =====================================================
export const REBIRTH_TITLES = [
  '',
  '跨時空旅行者⭐',
  '熟練的輪迴者⭐⭐',
  '傳奇重生的學霸⭐⭐⭐',
  '頂禮膜拜的學霸⭐⭐⭐⭐',
  '敬若神明的學霸⭐⭐⭐⭐⭐',
]

// =====================================================
// 工具函數
// =====================================================

/** 根據分數計算基礎點數 */
export function calcPoints(score, doublePoints = false) {
  let base
  if (score >= 9)      base = 3
  else if (score >= 7) base = 2
  else if (score >= 5) base = 1
  else                 base = 1  // 0.5 四捨五入 = 1
  return doublePoints ? base * 2 : base
}

/** 根據點數計算當前進化階段 (0-3) */
export function getStage(points, game = 'pet') {
  const t = EVOLUTION_THRESHOLDS[game] || EVOLUTION_THRESHOLDS.pet
  if (points >= t[3]) return 3
  if (points >= t[2]) return 2
  if (points >= t[1]) return 1
  return 0
}

/** 計算轉生保留點數 */
export function calcRebirthKeep(currentPoints, totalRebirthCount, isEarlyRebirth = false, earlyRebirthCount = 0) {
  if (isEarlyRebirth) {
    if (earlyRebirthCount === 0) return currentPoints              // 首次：保留100%
    const ratio = Math.max(0.5, 1.0 - earlyRebirthCount * 0.1)
    return Math.floor(currentPoints * ratio)
  }
  const retainRatio = totalRebirthCount * 0.1
  return Math.floor(currentPoints * retainRatio) + 30
}

/** 取得轉生稱號 */
export function getRebirthTitle(totalRebirthCount) {
  if (totalRebirthCount >= 5) return REBIRTH_TITLES[5]
  return REBIRTH_TITLES[totalRebirthCount] || ''
}

/** 取得角色設定（跨遊戲） */
export function getCharConfig(game, character) {
  if (game === 'pet')    return PET_CHARACTERS[character]    || null
  if (game === 'city')   return CITY_CHARACTERS[character]   || null
  if (game === 'battle') return BATTLE_CHARACTERS[character] || null
  return null
}

/** 取得所有可選角色清單 */
export function getAvailableCharacters(game, unlockedMyth = {}) {
  let chars = {}
  if (game === 'pet') {
    chars = { ...PET_CHARACTERS }
    if (!unlockedMyth.pet) delete chars.myth_pet
  } else if (game === 'city') {
    chars = { ...CITY_CHARACTERS }
    if (!unlockedMyth.city) delete chars.myth_city
  } else if (game === 'battle') {
    chars = { ...BATTLE_CHARACTERS }
    if (!unlockedMyth.battle) delete chars.myth_hero
  }
  return chars
}

/** 取得城市/戰鬥角色是否有性別選項 */
export function hasGender(character) {
  return !['normal_city', 'myth_city'].includes(character)
}

/** 本週對應的惡勢力（依週次輪換） */
export function getWeeklyEnemy(weekDate) {
  const d = new Date(weekDate)
  const weekNum = Math.floor(d.getTime() / (7 * 24 * 3600 * 1000))
  return ENEMIES[weekNum % ENEMIES.length]
}
