# 第一週 fixture replay 與六年級數學接口

## 結論

第一週任務「讀既有 repo 與 `structure_after_pass3.json`、定 CV I/O 契約、建 fixture 重播環境（不打 live）」適合執行，也應優先完成。現有專案已經有 Pass1～Pass4 的部分核心元件與 validator，能用固定 JSON 建立低成本回歸基線；但第一週不適合承諾所有小六題型的真實影像辨識已達正式上線準確率。

本次交付完成的是：

- 一至六年級接口與資料隔離。
- 一年級既有 Pass1～Pass3 產物遷移。
- 六年級 Pass1～Pass4 結構化契約與 deterministic grader。
- 真實六年級第 30 回第 1 大題來源影像、錄製輸出與 golden result。
- 預設零 live、來源 hash 驗證、完整重播與零專案測試輸出。
- 計算過程、`A:` 最終答案、雙語單位、語意答案、百分圖與圓形圖政策的自動測試。

尚未宣稱完成的是：針對所有未見學生照片的 OCR/HTR/CV 感知準確率。那需要標註集、盲測、信心校準與實際影像演算法，不能由 fixture replay 取代。

## 什麼是「建 fixture 重播環境（不打 live）」

fixture 是一包固定、可版本化、去識別化的測試資料：

1. 固定來源影像（空白卷、解答卷、學生卷）及 SHA-256。
2. 已錄製的 Pass1、Pass2、Pass3、Pass4 結構化輸出。
3. 最終應得到的 golden grading result。
4. 可重播 runner：仍跑正式 contract validator、後處理與 deterministic grader。
5. live 防護：重播不 import Anthropic/Supabase/Drive client，執行中阻斷 `fetch`、Node HTTP/HTTPS/TCP/TLS 常用入口並暫時移除 live keys。

它回答的是「同一份輸入經過程式修改後，契約與結果有沒有退步」，而不是「模型今天看一張新照片能不能辨識正確」。前者零 API、可在每次 commit 執行；後者屬準確率實驗，應另用標註資料衡量。

## 修改前的現況

- `run-blueprint-batch.mjs` 只串 Pass1～Pass3，預設會 live 呼叫 Anthropic。
- `--dry-run` 使用空結構並略過 Pass3，不是 recorded replay。
- `test-batch.mjs` 是共用 mock client，沒有固定 fixture、Pass4 或 golden result。
- Pass4 有 prompt、validator 與純 code grader，但沒有可版控的端到端 runner。
- 一年級產物放在共用 `output/`，部分檔案帶另一台電腦的絕對路徑。
- 年級在 UI/DB 只是 metadata，並不參與 pipeline dispatch。
- 舊 ZIP 沒有任何試卷影像或 fixture，且把 `.git` 包進 ZIP。

```mermaid
flowchart LR
    B[空白卷] --> P1[Pass1 live]
    K[解答卷] --> P2[Pass2 live]
    P1 --> P2
    B --> P3[Pass3 live]
    P2 --> P3
    P3 --> O[共用 output]
    S[學生卷] -.未接 CLI.-> P4[Pass4 元件]
    P4 -.未接 runner.-> O
    M[動態 mock] --> T[僅測 Pass1~3]
```

## 修改後的流程

```mermaid
flowchart LR
    G{grade-01 ~ grade-06} --> PF[年級 profile]
    PF --> F[fixture manifest]
    F --> H[來源影像 SHA-256 驗證]
    H --> A[本機 fixture adapter]
    A --> P1[Pass1 結構]
    P1 --> P2[Pass2 標答]
    P2 --> P3[Pass3 配分 rubric]
    P3 --> P4[Pass4 學生觀察]
    P4 --> V[四階段 contract validation]
    V --> D[deterministic grader]
    D --> X{golden 完全相同?}
    X -->|是| OK[PASS]
    X -->|否| NG[FAIL]
    N[網路與 live keys] -- 強制封鎖 --> A
    D --> GA[年級專屬 artifacts]
```

主要改善：年級隔離、完整四 Pass、可驗來源、可重現、預設零成本、測試不留下 runtime output，並把「感知」與「評分決策」分開。

## 年級接口

| 接口 | 狀態 | 內容 |
|---|---|---|
| `grade-01` | `legacy_artifacts` | 42 份既有 Pass1～Pass3 藍圖與 review，已移至年級專屬目錄並移除絕對來源路徑 |
| `grade-02`～`grade-05` | `interface_only` | 目錄與 profile 已存在；沒有 fixture 時明確拒絕執行 |
| `grade-06` | `fixture_ready` | 題型政策、Pass1～Pass4 fixture、來源影像與 grader 已啟用 |

年級 profile 均設定 `live_enabled_by_default=false`。runner 接受 `1`、`G1`、`grade-01` 等輸入，但只允許 1～6。

## 六年級素材放入 Pass1～Pass4 的方式

本次選用 Drive 中可明確配對的第 30 回第 1 大題；第 2、3 大題尚未納入此 fixture，不宣稱整回完成：

| Pass | 輸入 | 固定輸出角色 |
|---|---|---|
| Pass1 | 空白卷第 72 頁 | 題目、表格填答格、圓形百分圖視覺區域、pos_id |
| Pass2 | 解答彙整頁第 30 回區塊 + Pass1 | 22.4/11.2/14/8.4 公斤、128 公斤、39/18/27/16%、各扇形角度 |
| Pass3 | 空白卷配分印刷 + Pass1/Pass2 | 10 格各 5 分、圓形圖 6 分，共 56 分；計算過程 component rubric |
| Pass4 | 學生完成卷第 72 頁 + 前三 Pass | 公式／過程原文、結構化 final answer、單位、表格讀值、分類百分率與角度量測 |

真實 fixture 保留學生卷上的 `kg` 書寫與圓形圖分類順序；另以單元測試覆蓋 `kilograms`、`公斤`、`g` 的等價／錯誤換算，避免把合成案例冒充影像轉錄。

## CV／HTR 題型策略

### 共用取像與定位

所有題型先做頁面偵測、透視校正、旋轉修正、光照正規化，再以空白卷做 feature matching／homography 對位。Pass1 的座標-free `pos_id` 是業務契約；CV 內部可以使用 ROI 與座標，但輸出只能回到 `pos_id` 結構，不建立競爭藍圖。

### 應用題、素養題、計算題

1. 行／區塊分割，把印刷題目、學生算式、計算步驟、`A:` 最終答案分開。
2. HTR/OCR 轉錄數字、分數、小數、運算符號與文字單位。
3. math parser 將算式正規化；檢查公式是否對應題意、每一步是否由前一步合法推導。
4. `A:` 存在時一律只取最後一個 `A:` 後方內容為 final answer；沒有 marker 時依 rubric 扣 final-answer component 或進人工。
5. 分數拆成 `formula`、`calculation`、`final_answer`、`unit`，不再只看最後數字。

### 中英文單位

先映射到量綱與基準單位，再比較數值：例如 `44.1 kg`、`44.1 公斤`、`44100 g` 等價；`44.1 g` 因換算後不等於 44.1 kg，仍判錯。未知單位或量綱不同不能猜，輸出 flag。

### 簡答題、說明理由、書寫圖名

不做逐字 equality。Pass2 提供 concept groups／同義詞（中英文皆可），Pass4 先抽取概念 ID，再由 code 檢查必要概念是否齊全。低信心、互相矛盾或缺關鍵概念時走 `needs_human`。目前 fixture 使用 deterministic concept matching；真正自由長文需另接經校準的 bilingual semantic adapter。

### 填空、圈選、圈圈叉叉、選擇題

以對位後 ROI 做 ink difference、connected components、形態學與 checkbox/circle classifier；多選以 set 比對。印刷底圖從空白卷扣除，避免把題目本身的圓圈或叉號當學生答案。

### 連連看

二值化後做 skeletonization，從左／右 anchor 建 endpoint graph 並追蹤線段。交叉、斷線、多重終點或擦改造成無唯一解時必須 `needs_human`，以防 false positive。

### 畫出百分圖

偵測基準格線、將學生填色 mask 投影到每格、按標籤配對分類。分類順序可不同；每類 `grid_cells` 與 percent 必須完全相等，fixture 設定 `tolerance_cells=0`，少一格或多一格都不通過。

### 畫出圓形圖

使用 ellipse/circle fit 找圓與圓心，透視校正後偵測 radial lines，以 `atan2` 計算相鄰射線角度，再把 OCR 標籤與扇形配對。分類順序可不同；每類 percent 與 `angle_degrees` 必須吻合。本任務依需求設定 `tolerance_degrees=0`；若影像解析度、線寬或圓心不確定使量測無法保證，不放寬答案，而是輸出 `needs_human`。真實部署前必須用量角器標註樣本校準角度誤差。

### 表格、統計、機率與圖形性質

表格先做 row/column line detection 與 cell assignment；機率、比率與統計答案走 quantity/semantic comparator。圖名與幾何性質同時使用輪廓特徵（邊、角、平行／垂直）及概念 ID，避免只靠 OCR 圖名。

## 安全邊界與驗收

- fixture replay 只允許 `mode=fixture`；`mode=live` 直接失敗。
- 每份來源影像都驗 SHA-256。
- 學生影像必須去識別化；本案例頁面未顯示姓名。
- 低於 grade profile 信心門檻一律 `needs_human`。
- 「畫圖零容忍」是 grading threshold，不是允許 CV 在低品質照片上硬猜。
- fixture 綠燈只代表 contract/grader 回歸通過；CV 準確率要另報 precision、recall、false-positive rate 與 needs-human rate。

## 執行與驗證

```powershell
npm.cmd ci
npm.cmd run test
npm.cmd run test:fixtures
npm.cmd run test:legacy
npm.cmd run lint
npm.cmd run build
```

單獨重播第 30 回第 1 大題：

```powershell
node scripts/run-grade-pipeline.mjs --grade 6 --subject math --case round-30 --mode fixture
```

runner 不寫專案輸出。舊 batch 測試的 output/logs 已導向 OS temp，並在結束時清除。
