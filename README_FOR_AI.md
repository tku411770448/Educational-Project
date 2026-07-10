# AI 工作交接文件位置

任何 AI(Claude Code / Cowork / web Claude)接手這個專案前,請先讀:

## 必讀
- `docs/PROJECT_HISTORY.md` — 整體系統現況、技術棧、locked decisions、forbidden zones
- `docs/SPRINT_0_HANDOFF.md` — 當前 Sprint 進度與下一步

## 參考
- `docs/test_commands/` — 歷史 Sprint 留下的 API 測試指令,需要回歸測試時可用

## 更新規則
- 每個 Sprint 結束時,更新 PROJECT_HISTORY.md(§9 已完成、§10 待辦、§11 禁區)
- 新 Sprint 開始前,新增 SPRINT_X_HANDOFF.md,舊的不要刪
- 給 AI 看的 SKILL 文件不放這個 repo,放在 Claude.ai Project Knowledge
