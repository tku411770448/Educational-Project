# 年級接口

本目錄是年級隔離邊界。每個年級都有獨立 `profile.json`，執行程式不得用自由字串把不同年級的規則、fixture 或產物混在一起。

- `grade-01`：既有一年級數學藍圖產物，已由舊 `output/KH_G1S2_MA_PL` 搬入。
- `grade-02`～`grade-05`：接口已建立，狀態為 `interface_only`，未提供 fixture 時會明確拒絕執行。
- `grade-06`：六年級數學 Pass1～Pass4 契約、題型政策與 fixture replay 已啟用。

正式 runtime output 仍屬暫存資料，寫入被 `.gitignore` 排除的 `output/`；只有人工挑選、去識別化、可重播的資料才能進 `fixtures/` 或本目錄的 `artifacts/`。
