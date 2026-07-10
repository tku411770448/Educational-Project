# 智慧作業批改與遊戲化系統

這是一個 React + Vite 前端、Node.js + Express 後端的作業批改專案。既有產品包含學生上傳、教師管理、Supabase 資料與遊戲化介面；批改核心採 Pass1～Pass4 將試卷結構、標準答案、配分與學生作答分離。

目前 repository 另加入「一至六年級接口」與預設不打 live 的 fixture replay。現階段已整理一年級既有產物，並完成六年級數學第 30 回第 1 大題的真實素材 Pass1～Pass4 重播與 deterministic grading。

## 目前狀態

| 範圍 | 狀態 |
|---|---|
| Web UI / Express / Supabase 舊流程 | 保留既有功能 |
| Pass1～Pass3 live batch | 既有功能；需要 Anthropic key 與人工預算控管 |
| Pass4 核心 grader | 既有元件保留 |
| 年級接口 | grade-01～grade-06 已建立 |
| 一年級數學 | 42 份既有 Pass1～Pass3 產物已隔離到年級目錄 |
| 六年級數學 | 第 30 回第 1 大題 Pass1～Pass4 fixture、題型政策、來源影像與測試已啟用 |
| 二至五年級 | 接口存在；無 fixture 時明確拒絕執行 |
| fixture replay | 預設零 live、驗影像 hash、比對 golden result |

重要限制：fixture replay 驗證資料契約與 code regression，不代表 CV/VLM 對未見照片的真實準確率。真實準確率需要獨立標註集與盲測。

## Pass1～Pass4

```text
空白卷 ── Pass1：辨識題目與填答位置
解答卷 ── Pass2：把標準答案對回每個 pos_id
空白卷 ── Pass3：建立配分與 rubric
學生卷 ── Pass4：轉錄學生作答／視覺狀態
                     ↓
              deterministic grader
                     ↓
           correct / incorrect / needs_human
```

六年級 fixture 中，Pass4 另包含公式、計算過程、`A:` 最終答案、單位與圖表幾何量測。詳細契約與 CV 規劃見 [docs/WEEK1_FIXTURE_REPLAY_AND_GRADE6.md](docs/WEEK1_FIXTURE_REPLAY_AND_GRADE6.md)。

## 年級隔離

```text
grades/
├── grade-01/math/profile.json
│   └── artifacts/KH_G1S2_MA_PL/   # 既有一年級產物
├── grade-02/math/profile.json
├── grade-03/math/profile.json
├── grade-04/math/profile.json
├── grade-05/math/profile.json
└── grade-06/math/profile.json      # 小六題型與嚴格圖表政策

fixtures/grades/
└── grade-06/math/round-30/
    ├── manifest.json               # grade、來源 hash、Pass 與 golden
    ├── source/                     # 空白／解答／學生卷（已挑選、無姓名）
    ├── recorded/pass1.json ... pass4.json
    └── golden/result.json
```

`output/` 和 `logs/` 只供 runtime，已被 Git 忽略；刻意保存的產物必須放進正確年級接口，避免跨年級污染。

## 快速開始

需求：Node.js 20.19 以上或相容的新版 Node（建議依 `.nvmrc` / `.node-version`）。

```powershell
npm.cmd ci
npm.cmd run dev
```

預設位址：

- 前端：`http://localhost:5173`
- 後端：`http://localhost:3000`

Windows PowerShell 若阻擋 `npm.ps1`，使用本 README 的 `npm.cmd` 指令即可。

## 離線 fixture replay（建議第一個執行）

```powershell
npm.cmd run test:fixtures
node scripts/run-grade-pipeline.mjs --grade 6 --case round-30 --mode fixture
```

預期摘要：

```text
[fixture] grade-06-math-round-30-q1 PASS
score: 56/56
sources: 3, passes: 4
live clients: none, common network transports: guarded, golden: matched
```

此 runner 只允許 `mode=fixture`。傳入 `mode=live` 會立即失敗；它不會 import Anthropic、Supabase 或 Drive client，並在重播期間阻斷 `fetch`、Node HTTP/HTTPS/TCP/TLS 常用入口與移除 live keys。

## 六年級評分政策

- 應用／素養／計算題：分別計入列式、計算過程、`A:` 最終答案與單位。
- `A:`：若 rubric 要求 marker，一律取最後一個 `A:` 後方內容。
- 單位：中文、英文與正確換算可互通；換算後數值錯誤仍判錯。
- 簡答／理由／圖名：依必要概念與同義詞評分，不做逐字 equality；中英文皆可。
- 百分圖：分類順序不限，但格數 tolerance 為 0。
- 圓形圖：分類順序不限，但角度 tolerance 為 0；量測信心不足時 `needs_human`，不能硬猜。
- 圈選、圈叉、多選：以狀態或集合比對。
- 連連看：輸出 endpoint mapping；交叉／斷線不唯一時 `needs_human`。

## 測試與驗證

```powershell
npm.cmd run test           # Node 內建單元測試
npm.cmd run test:fixtures  # 真實來源 hash + Pass1~Pass4 + golden
npm.cmd run test:legacy    # 既有 rename/batch mock，輸出導向 OS temp
npm.cmd run lint
npm.cmd run build
npm.cmd run validate       # 依序執行以上全部
```

既有 batch runner 也支援 `--output-root` 與 `--logs-root`，測試不再污染 repository。

## Live 路徑與成本

Live Anthropic 呼叫不是 fixture replay 的一部分。只有在明確的人工核准、dev key、預算上限與 cache 策略下才應執行既有 live batch。不要把 production key、`.env`、credentials、學生個資或未挑選的原始掃描檔提交進 repository。

一年級 legacy runner 不再包含個人電腦絕對路徑：

```powershell
$env:GRADE1_BLANK_FOLDER = 'C:\path\to\blank'
$env:GRADE1_ANSWER_KEY_FOLDER = 'C:\path\to\answer-key'
node scripts/run-all.mjs
```

## 專案結構

```text
src/                         React 前端
server/                      Express API 與批改核心
server/lib/grade-pipeline/   年級 fixture 契約、離線 guard、grader
scripts/                     batch、replay、測試與 ZIP 封裝
tests/                       grade / evaluator / fixture 自動測試
grades/                      年級 profile 與刻意保存的 artifacts
fixtures/                    可重播、去識別化測試資料
docs/                        設計、Sprint 歷史與本次規劃
migrations/                  既有 DB migrations
supabase/                    Supabase migrations / seed
```

## 封裝

本地 commit 完成且工作樹乾淨後：

```powershell
npm.cmd run package:zip
```

封裝使用 `git archive HEAD`，不包含 `.git`、`.env`、credentials、`node_modules`、`dist`、`logs` 或 runtime `output`，並會驗證 ZIP entries。

## Git 規則

本專案依 `AGENTS.md` 僅使用本地 Git。請勿執行 `git push`、`git pull`、新增／移除 remote 或 Publish Branch。
