---
name: cross-machine-sync-protocol
description: Enforce strict cross-machine git/env synchronization checks at the start of EVERY new conversation about the "安親班作業批改與遊戲化獎勵系統" (homework-grader) project. Use this skill the moment the user opens a new chat and mentions ANYTHING related to the project — even casually ("繼續做", "幫我看", "我換電腦了", "Claude Code 剛 commit", "今天接著做", "Sprint X 開工", or just pastes a Sprint handoff prompt). Use it BEFORE reading any other project file, BEFORE answering any technical question, BEFORE giving Claude Code instructions. The user has 2 Windows machines + Railway (Linux) deployment + GitHub as single source of truth, and has repeatedly been bitten by: un-pushed commits sitting on the other machine, docs/ in repo diverging from Project Knowledge in this app, .env not in git so new machine has missing vars, leftover git stashes from interrupted work, Claude Code committing without pushing, AND nested duplicate repo folders existing outside ~/homework-grader. Also use when the user reports "server 起不來" / "本機跑不起來" / "npm run dev 失敗" — first suspect is always .env mismatch. This skill exists specifically to PREVENT those failure modes by running a mechanical sync-check before doing anything else.
---

# Cross-Machine Sync Protocol

## 0. When to fire this skill

Fire it the moment a new conversation references the homework-grader project, even tangentially. Concrete triggers:

- "我延續安親班批改系統開發..." / "我延續 homework-grader 開發..."
- "繼續 Sprint X" / "接續開發" / "幫我接著做"
- "我換電腦了" / "我在另一台電腦" / "新電腦上..."
- "Claude Code 剛剛 commit 了" / "xxxxx 已 push"
- 用戶貼出任何 SPRINT_X_HANDOFF.md 的開場 prompt
- 用戶提到 baseline / 藍圖 / Sprint A / B / C / D / E
- 用戶說 "server 起不來" / "npm run dev 失敗" / "本機跑不起來"(直接跳到 §3.3)

If you are unsure whether to fire this skill — fire it anyway.

## 1. Why this skill exists (the six pain points)

| # | What went wrong | Why it hurt |
|---|-----------------|-------------|
| 1 | Local commits never pushed | Other machine builds on stale code → conflict at next push |
| 2 | docs/PROJECT_HISTORY.md in repo diverged from Project Knowledge | New Claude reads stale state |
| 3 | .env is gitignored, new machine has no env vars | npm run dev crashes, 30+ min wasted |
| 4 | git stash leftovers from interrupted work | Working tree looks clean but stashes pile up |
| 5 | Nested duplicate repo folders outside ~/homework-grader | User edits one copy, Claude Code edits another |
| 6 | Server won't start after machine/network switch | First suspect: .env mismatch with Railway |

## 2. The mechanical checklist (run BEFORE anything else)

### Step 1: Confirm which machine + working directory

```
ask_user_input_v0:
  question: "今天是哪一台電腦?"
  options: ["電腦 A(主要)", "電腦 B(次要)", "我不確定", "今天不寫程式只討論"]
```

If "不寫程式只討論" → skip rest of checklist.

Then immediately:

```
ask_user_input_v0:
  question: "你現在用的 repo 是哪一個資料夾?"
  options: [
    "~/homework-grader(預設標準路徑)",
    "其他路徑(我等下貼路徑給你)",
    "不確定,我用 pwd 看一下",
    "我有好幾個資料夾,不知道哪個是對的"
  ]
```

If not the first option, JUMP to §3.5 first.

### Step 2: Request the git status snapshot

```
cd ~/homework-grader
pwd
git status
git log --oneline -10
git stash list
git remote -v
```

The `pwd` line confirms the canonical folder, not a nested duplicate.

### Step 3: Diagnose the six pain points

#### 3.1 Un-pushed commits

Look for "Your branch is ahead of 'origin/main' by N commit(s)".
If N > 0, recommend `git push origin main` before any work.
If other machine has commits → STOP, declare SPLIT BRAIN, recommend going back to push first.

#### 3.2 docs/ vs Project Knowledge divergence

```
ask_user_input_v0:
  question: "Project Knowledge 跟 repo 的 PROJECT_HISTORY.md 哪個新?"
  options: ["Project Knowledge 新", "repo 新", "都剛同步過", "不知道"]
```

If divergence: use project_knowledge_search + ask user to paste first 30 lines of docs/PROJECT_HISTORY.md, compare "最後更新" line.
Locked rule: GitHub is single source of truth. Repo wins, re-upload to Project Knowledge.

#### 3.3 .env on new machine OR server-won't-start (pain points #3 + #6)

Trigger if: 電腦 B / 不確定 / user said "server 起不來" / cryptic errors with undefined/ECONNREFUSED.

```
ask_user_input_v0:
  question: ".env 對齊 Railway 了嗎?"
  options: [
    ".env 已對齊",
    ".env 不知道在哪",
    "只用 Railway 部署不跑本機",
    "讓我先檢查"
  ]
```

If "不知道在哪":
- 給位置:<repo-folder>/.env
- 給來源:Railway dashboard → service → Variables
- 列必要 keys: ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, 其他依 PROJECT_HISTORY
- 建議:寫 .env.example 放進 repo

**Server-won't-start diagnosis order:**
1. .env mismatch — check above
2. Wrong working directory — jump to §3.5
3. node_modules 沒裝 — npm install
4. Supabase migration 沒跑 — 對齊 PROJECT_HISTORY
5. 才看實際 error log

#### 3.4 Forgotten stashes

If git stash list non-empty: 列出每個,問用戶要 pop / drop / 留 / 不認得。
"不認得" 時:用 git stash show -p stash@{N} 檢查,或 git stash branch tmp-stash-N 保存。

#### 3.5 Nested / duplicate repo directories

Trigger if: 非預設路徑 / "Claude Code 看不到我的改動" / "commit 不見了" / pwd 不是標準路徑。

```
# Windows PowerShell
Get-ChildItem -Path $HOME -Recurse -Directory -Filter "homework-grader" -ErrorAction SilentlyContinue | Select-Object FullName

# macOS/Linux
find ~ -name "homework-grader" -type d 2>/dev/null
```

如果結果 > 1 個:
- 列出全部路徑
- 對每個跑 git log --oneline -3 + git remote -v
- 找出有最新 commit 且 origin 對的那個 = 真正的 repo
- 其他副本 rename 加 -OLD-DELETE-ME 後綴(不直接刪,放兩週)
- 更新 PROJECT_HISTORY 記錄 canonical path

### Step 4: Final gate

```
ask_user_input_v0:
  question: "同步檢查完成,可以開始嗎?"
  options: ["可以開始", "先處理同步問題", "今天討論就好"]
```

## 3. What this skill does NOT do

- 不替用戶決定今天做什麼
- 不替代 sprint-handoff-protocol skill
- 不自己跑 git 指令(只診斷輸出)
- 不碰 Anthropic API / Railway / Supabase 本身
- 不刪檔案(只 rename)

## 4. Forbidden zones

- 不建議 commit .env
- 不建議 git push --force
- 不建議停用 .gitignore
- 不建議跨電腦複製 node_modules
- 不建議 rm -rf 任何重複資料夾(一律 rename -OLD-DELETE-ME)
- 不因為「用戶看起來熟」就跳過 checklist

## 5. Adding new pain points

每個浪費用戶 ≥15 分鐘的新 sync bug,加進 §1 + 對應 §3.X check。

## 6. Locked rules

- GitHub origin/main 是唯一真實源
- Project Knowledge 是 CACHE,非權威
- Railway env 是 env vars 的真實源
- ~/homework-grader 是唯一 canonical repo 路徑
- 這個 checklist 每次新對話必跑
- 一律用 ask_user_input_v0(用戶偏好點選)

## 7. Example session opening

User: "我延續安親班批改系統開發。今天想做 Sprint A。"

Claude (在讀任何專案檔案之前):
"先做跨電腦同步檢查,確保起點對。"
[ask_user_input_v0 → Step 1 機器 + 資料夾]
[ask_user_input_v0 → Step 2 pwd + git status]
[診斷 §3.1–3.5]
[ask_user_input_v0 → Step 4 開工 gate]
[才開始讀 PROJECT_HISTORY 進入 Sprint A]

## 8. One-sentence summary

> 每次新對話開頭跑 6 步 sync check,讀任何檔案之前先做,擋掉六種重複 30+ 分鐘的 sync bug。

## 禁止的元行為(對所有 AI agent)

Claude Code / Cowork / web Claude 在跟使用者對話時,完全不做以下事:

1. 不計算對話 turn 數
2. 不 flag 使用者體力訊號
3. 不提「對話很長 / 你應該很累 / 今天先到此」這類體貼語
4. 不替使用者決定何時收尾對話
5. 不在訊息結尾附加任何體力 / 時間 / 收尾建議

對話何時結束、使用者體力如何 — 由使用者自己判斷。
AI agent 只負責:執行技術指令、回報事實、停手等裁示。

【保留例外】觀察到具體技術跡象(context 飽和、重複問同問題、
引用舊版文件、tool output 截斷)時,直接陳述技術事實本身,
不包裝成體力訊號。

範例:
❌ 「⚠️ 體力訊號 flag 第 12 次,你應該很累」
✅ 「⚠️ context 已含 6 個 tool result tag 含完整 raw JSON,
    後續檢索精度可能下降,建議下次對話前 clear」

【寫這條的原因】2026-05-27 Sprint A Day 4,W4 KICKOFF 內一句
「Day 4 上半場 W1+W2+W3 已耗體力,主動問要不要休息」
被 Claude Code in-context 延伸成「計 turn 數 + 每訊息結尾 append
flag + 替使用者決定收尾」整套 pattern,使用者明確要求停止。
歸納教訓:handoff prompt 不要寫帶情緒/體貼性質的指示,
AI agent 會超譯。
