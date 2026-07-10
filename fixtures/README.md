# Fixture replay（不打 live）

fixture 是固定、去識別化的測試資料包，包含來源影像、各 Pass 已錄製的結構化輸出、以及最後的 golden 批改結果。重播時只讀本機檔案，仍執行正式 contract validator、後處理與 deterministic grader；不呼叫 Anthropic、Supabase、Make、Google Drive 或其他 HTTP。

它能證明資料契約與程式回歸穩定，不能單獨證明模型對新照片的辨識準確率。真實感知準確率仍須用獨立標註集與盲測衡量。

執行：

```powershell
npm.cmd run test:fixtures
node scripts/run-grade-pipeline.mjs --grade 6 --case round-30 --mode fixture
```

每個 fixture 的 `manifest.json` 都固定 grade、assessment、來源 SHA-256、Pass1～Pass4 schema 版本與 golden result。任何檔案被誤換、跨年級混用或改成 live mode，重播都會失敗。
