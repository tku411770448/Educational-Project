# 專案文件導覽 — Claude Code / Cowork / web Claude 都看這裡

> **這個 docs/ 資料夾的存在原因**:過去所有 Sprint 文件 / 設計文件只存 Claude Project Knowledge,而 **Claude Code 看不到 Project Knowledge**。導致 Sprint 0 期間多次 UI / Code 跟設計規格脫節(例如 Commit B 縮減版的 UI 落差)。2026-05-21 對話 B 收尾時改為 repo 內統一存放。
>
> **同步規則**:這個資料夾的內容應跟 Project Knowledge 保持一致。任何更新都該兩邊同步。如有衝突,以這個 docs/ 內的版本為準(因為它在 repo 內有 git 版本控制)。

---

## 你是誰 → 該讀什麼

### 🚀 接手新 Sprint 的 agent(最重要,先讀這個)

1. **必先讀**:當前 Sprint 的 KICKOFF 文件
   - 目前是 `SPRINT_A_KICKOFF.md`
2. **必先讀**:上個 Sprint 的最終結論
   - 目前是 `SPRINT_0_FINAL_PIVOT.md` §19(Sprint 0 正式收尾聲明)
3. **必先讀**:`PROJECT_HISTORY.md` §8 鎖定決策清單(#1-#19)
4. **參考用**:`BLUEPRINT_SYSTEM_DESIGN.md`、`PROMPT_V2_DESIGN_NOTES.md`

### ✍️ 寫 prompt 的 agent

1. `PROMPT_V2_DESIGN_NOTES.md`(設計目標 — four-phase 架構)
2. `SPRINT_0_FINAL_PIVOT.md` §10-§17(新發現的 failure mode #21-#25)
3. `SPRINT_A_KICKOFF.md` §1.1 A-3(prompt v2 草稿範圍)

### 🗂️ 動藍圖系統的 agent

1. `BLUEPRINT_SYSTEM_DESIGN.md`(架構)
2. `SPRINT_0_FINAL_PIVOT.md` §11(tag 歸屬層級)
3. `SPRINT_A_KICKOFF.md` §1.1 A-1(藍圖 MVP 範圍)

### 📊 動 baseline / 跑樣本的 agent

1. `baseline-sample-collection-SKILL.md`
2. `SPRINT_0_FINAL_PIVOT.md` §10(對抗式選樣設計)
3. `SPRINT_0_FINAL_PIVOT.md` §14, §15(第 1+第 2 份完整結果)

### 🎮 動點數 / 遊戲化的 agent

1. `GAMIFICATION_VISUAL_ROADMAP.md`(注意:點數公式待對齊「對題數 / 總題數」)
2. `SPRINT_0_FINAL_PIVOT.md` §3.4(新點數公式)
3. `PROJECT_HISTORY.md` 鎖定決策 #16

---

## 文件清單(時間順序)

| 文件 | 階段 | 狀態 |
|---|---|---|
| `PROJECT_HISTORY.md` | 全期 | 持續更新,當前 v5(2026-05-21 對話 B) |
| `BLUEPRINT_SYSTEM_DESIGN.md` | 設計期(2026-05-18) | 設計凍結 |
| `PROMPT_V2_DESIGN_NOTES.md` | 設計期 | 設計凍結 |
| `GAMIFICATION_VISUAL_ROADMAP.md` | 設計期 | 點數公式待對齊 Sprint A |
| `ANSWER_FLOW_REDESIGN.md` | 設計期 | 設計凍結 |
| `RESULT_PAGE_REDESIGN_NOTES.md` | 設計期 | 設計凍結 |
| `SPRINT_0_MID_CLOSURE.md` | Sprint 0 中期(2026-05-21) | 已封存(歷史證據) |
| `SPRINT_0_FINAL_PIVOT.md` | Sprint 0 收尾(2026-05-21 對話 B) | **🟢 最新真相來源,800+ 行** |
| `SPRINT_A_KICKOFF.md` | Sprint A 開頭(2026-05-22) | **🟢 當前活躍** |
| `baseline-sample-collection-SKILL.md` | Skill | 對齊對話 B 後可能要更新 |
| `cross-machine-sync-protocol-SKILL.md` | Skill | 對話 B 後可能要更新 |

---

## 禁區提醒(對所有 agent)

詳見 `SPRINT_A_KICKOFF.md` §1.3 與 `SPRINT_0_FINAL_PIVOT.md` §8。重點:

### 絕對不要動
- `/api/upload`(學生上傳路由,production 中)
- `homework_status` 表(正式系統,跟 baseline 完全隔離)
- `grading-prompt.js` v1(直到讀完 SPRINT_A_KICKOFF.md)
- `baseline_tests` 主 schema(只能擴 jsonb 子物件)

### 絕對不要建議
- 「再多跑幾份 baseline」— Sprint 0 已收尾,2 份對抗式樣本已定罪
- 「重新評估 Sprint 0 結論」— 結論明確,證據充足
- 「順便修其他 mode」— focus #24 #25,其他留 Sprint B
- 「補 `human_truth_score` 必填欄位」— 已被鎖定決策 #13 廢止
- 「以分數差距重新分析既有 baseline」— 已換尺,不要回去用舊尺

---

## 元教訓 4 問(每個 agent 做重大決定前自問)

這 4 個問題是對話 B 累積 6 次「使用者比 AI 早一步」失誤的濃縮教訓。
詳見 `SPRINT_0_FINAL_PIVOT.md` §19.5。

1. **「我現在規劃的這步,在 production 階段會擴展不出去嗎?」**
   (對應失誤 2:failure_mode_tags 在 baseline 階段勉強行,production 上完全擴不出去)

2. **「我做的這件事的好壞,什麼時候能驗證?如果要等很久才驗證,是不是該換順序?」**
   (對應失誤 5:先 prompt v2 後藍圖系統 → prompt 寫完後仍要等藍圖才能驗證 → 順序錯)

3. **「我現在量的指標,會不會被某種隱形現象騙過?」**
   (對應失誤 1:逐題一致率會被「AI 抽到一半就判對」騙過,需要雙指標)

4. **「我預設的工作流程本身,有沒有可能是錯的?」**
   (對應失誤 6:預設 Claude Code 跟 web Claude 用同一套文件存放,沒檢查 Claude Code 實際可讀範圍)

---

## 如何更新這個資料夾

1. **每次 Sprint 收尾**:撰寫 `SPRINT_X_CLOSURE.md`,放這裡 + 同步到 Project Knowledge
2. **每次 Sprint 啟動**:撰寫 `SPRINT_X_KICKOFF.md`,放這裡 + 同步到 Project Knowledge
3. **新增鎖定決策**:更新 `PROJECT_HISTORY.md` §8 鎖定決策清單,版本號 +1(目前 v5)
4. **新增 failure mode**:更新 `SPRINT_0_FINAL_PIVOT.md`(或之後該 Sprint 的對應檔)+ 更新 PROJECT_HISTORY 鎖定決策 #19 的編號上限

git commit message 建議格式:
```
docs(sprint-X): <簡短描述變更>

例:
docs(sprint-a): kickoff 文件 + Sprint 0 收尾結論
docs(sprint-a): 新增 failure mode #26 hallucinated_observation
```

---

*Last updated: 2026-05-21 對話 B 收尾*
