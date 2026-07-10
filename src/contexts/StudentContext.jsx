import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { calcPoints, calcRebirthKeep, getStage, REBIRTH_THRESHOLD } from '../config/games.config'
import { addItemToInventory, isItemOwned } from '../utils/inventory'

const StudentContext = createContext(null)

export function StudentProvider({ children }) {
  const [currentStudentId, setCurrentStudentId] = useState(
    () => localStorage.getItem('currentStudent') || null
  )
  const [student, setStudent] = useState(null)
  const [loading, setLoading] = useState(false)

  // 載入學生資料
  const loadStudent = useCallback(async (id) => {
    if (!id) { setStudent(null); return }
    setLoading(true)
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('id', id)
      .single()
    if (!error && data) setStudent(data)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadStudent(currentStudentId)
  }, [currentStudentId, loadStudent])

  // 訂閱學生資料變更
  useEffect(() => {
    if (!currentStudentId) return
    const channel = supabase
      .channel(`student-${currentStudentId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'students',
        filter: `id=eq.${currentStudentId}`,
      }, payload => {
        setStudent(payload.new)
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [currentStudentId])

  // 選擇學生
  const selectStudent = useCallback((id) => {
    localStorage.setItem('currentStudent', id)
    setCurrentStudentId(id)
  }, [])

  // 更新學生欄位
  const updateStudent = useCallback(async (updates) => {
    if (!currentStudentId) return
    const { data, error } = await supabase
      .from('students')
      .update(updates)
      .eq('id', currentStudentId)
      .select()
      .single()
    if (!error && data) setStudent(data)
    return { data, error }
  }, [currentStudentId])

  // 加點數（批改後呼叫）
  const addPoints = useCallback(async (score) => {
    if (!student) return 0
    const pts = calcPoints(score, student.double_points_next)
    const newPoints = student.game_points + pts
    const prevStage = getStage(student.game_points, student.current_game)
    const newStage  = getStage(newPoints, student.current_game)
    const leveledUp = newStage > prevStage
    const reachedMax = newPoints >= REBIRTH_THRESHOLD

    const updates = {
      game_points: Math.min(newPoints, REBIRTH_THRESHOLD),
      double_points_next: false,
    }
    if (reachedMax) updates.rebirth_pending = true

    await updateStudent(updates)
    return { pts, newPoints: updates.game_points, leveledUp, reachedMax }
  }, [student, updateStudent])

  // 購買商店道具
  const buyItem = useCallback(async (itemId, price) => {
    if (!student || student.game_points < price) return { error: '點數不足' }
    const game = student.current_game
    if (isItemOwned(student.inventory, game, itemId)) {
      return { error: '已擁有此道具' }
    }
    const newInventory = addItemToInventory(student.inventory, game, itemId)
    return updateStudent({
      game_points: student.game_points - price,
      inventory:   newInventory,
    })
  }, [student, updateStudent])

  // 執行轉生
  const executeRebirth = useCallback(async ({ rebirthType, newGame, newCharacter, newGender }) => {
    if (!student) return
    const totalCount = student.total_rebirth_count + 1
    const keepPoints = calcRebirthKeep(student.game_points, totalCount, false, 0)
    const mythBonus  = rebirthType === 'myth' ? 10 : 0
    const finalPoints = keepPoints + mythBonus

    // 將當前角色加入英雄陣容
    const hero = {
      game:      student.current_game,
      character: student.current_character,
      gender:    student.current_gender,
      points:    student.game_points,
      inventory: student.inventory,
      stage:     getStage(student.game_points, student.current_game),
      rebirthCount: totalCount,
      savedAt:   new Date().toISOString(),
    }
    const heroRoster = [...(student.hero_roster || []), hero]

    // 神話解鎖更新
    const unlockedMyth = { ...student.unlocked_myth }
    if (!unlockedMyth[student.current_game]) {
      unlockedMyth[student.current_game] = true
    }

    await updateStudent({
      current_game:        newGame,
      current_character:   newCharacter,
      current_gender:      newGender,
      game_points:         finalPoints,
      total_rebirth_count: totalCount,
      rebirth_pending:     false,
      rebirth_approved:    false,
      rebirth_type:        null,
      hero_roster:         heroRoster,
      inventory:           {},
      unlocked_myth:       unlockedMyth,
    })
  }, [student, updateStudent])

  // 扭蛋：重置每日次數
  const resetGachaIfNeeded = useCallback(async () => {
    if (!student) return
    const today = new Date().toISOString().slice(0, 10)
    if (student.last_gacha_reset !== today) {
      await updateStudent({
        gacha_count_today:   0,
        gacha_premium_today: 0,
        last_gacha_reset:    today,
      })
    }
  }, [student, updateStudent])

  const value = {
    student,
    loading,
    currentStudentId,
    selectStudent,
    updateStudent,
    addPoints,
    buyItem,
    executeRebirth,
    resetGachaIfNeeded,
    reload: () => loadStudent(currentStudentId),
  }

  return (
    <StudentContext.Provider value={value}>
      {children}
    </StudentContext.Provider>
  )
}

export function useStudent() {
  const ctx = useContext(StudentContext)
  if (!ctx) throw new Error('useStudent must be used within StudentProvider')
  return ctx
}
