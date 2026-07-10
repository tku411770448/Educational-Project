# Patch 1:BLUEPRINT_POINTS_AND_ROUND_DESIGN.md §4.4.9 新增

**插入位置**:在 §4.4.8「設計推測標註」段落結尾之後(現有 line 363 之後)、§4.5「Fallback:抽不到配分」之前(現有 line 365 之前)。

**動作**:純新增,不取代任何現有內容。

**改動類型**:文字 caveat,**不動演算法、不動 schema、不動 enum、不動 migration**。

---

## 要插入的段落(直接 paste,從 `#### 4.4.9` 開始到分隔線結束)

```markdown
#### 4.4.9 已知限制:per_X 非整數時的 positional bias(W4 Day 5 新增 caveat,Sprint B 處理)

§4.4.1(case 1 跨層下放)與 `_distribute_sub_q_to_pos`(case 2/3/4 標準下放)的均分演算法,在 `per_pos = total / N` **非整數**時,採「N-1 個取 floor、最後一個吃餘數」策略。此策略有兩個已知缺陷,Sprint A 不修,留債到 Sprint B:

**缺陷 1:位置敏感(positional bias)**

「最後一個吃餘數」會讓 `answer_positions[]` 內**最後一個 pos** 的配分異常偏高,前 N-1 個取下界。實際 pos 在陣列內的順序由 Pass 2(空間抽取)決定,排版又由出版社頁面決定 → 變相把「卷面排版位置」引入了配分,違反「配分歸屬應由出版社語意決定」這條原則。

真實 case(W4 pivot-23-paper Page 1 重跑後預期):
- Q2(big_q=6, 4 pos, case 1):per_pos=1.5 → server 算出 `1 / 1 / 1 / 3`(case 1 跨層直接均分,最後一個 pos 吃所有餘數 6 - 1×3 = 3),出題者本意可能是「每 pos 2 分,共 4 pos 但部分不計分」
- Q3(big_q=6, 5 pos checkbox, case 1):per_pos=1.2 → server 算出 `1 / 1 / 1 / 1 / 2`,出題者本意是「5 選 3,正解各 2 分、干擾選項 0 分」
- Q4(big_q=10, 8 pos, case 1):per_pos=1.25 → server 算出 `1 / 1 / 1 / 1 / 1 / 1 / 1 / 3`(case 1 跨層直接均分,最後一個 pos 吃所有餘數 10 - 1×7 = 3),出題者本意是「每 pos 2 分,共 8 pos 但 3 個不計分」。**注意**:Q4 是 case 1「跨 sub_q 邊界一次均分到 pos」最極端的位置敏感案例 — 整題只有最後一格特別高分

**缺陷 2:無法區分「均分對」vs「配分歸屬模糊」**

當 `per_pos` 整除時,均分結果 = 真實(例:Q1, big_q=14, 7 pos → 2/2/2/2/2/2/2)。當 `per_pos` 不整除時,**任何均分結果都不會等於真實**,演算法仍會輸出一組數字。這組數字是「強行填數」,不是「正確均分」。

**影響範圍評估**

| 系統 | 是否受影響 |
|---|---|
| 鎖定 #16「對題數 / 總題數」點數公式 | ❌ 不受影響(公式不看 pos.points) |
| 學生實得點數 / 扭蛋 / 等級 | ❌ 不受影響 |
| TeacherPage 統計(score) | ⚠️ 受影響(顯示精度) |
| BaselineDetailPage 顯示的 score | ⚠️ 受影響(顯示精度) |
| Production ResultPage「得 X 分 / 共 Y 分」 | ⚠️ 受影響(顯示精度,Sprint B 任務) |
| 老師人工 override 看到的分數基準 | ⚠️ 受影響(顯示精度) |

**Sprint A Day 5 處置**

- §4.4.1 / `_distribute_sub_q_to_pos` 演算法本身**不動**(保留「最後吃餘數」)
- **不**新增 `pos.points_source` enum 值(避免 migration / 避免 INTERFACE_CONTRACT §10.6 衝擊)
- 在 `SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md` §3.5 觀察性 log 記錄非整除 case(見該文件 §3.5 / L1 uneven log)
- 留債到 Sprint B 解決

**Sprint B 候選修法**

- 重新設計 pos 層配分邏輯(例如對 checkbox 題型走特殊路徑,對齊 SPRINT_A_DAY5_KICKOFF §3.2.4 的 Q3 干擾選項配分歧義)
- 引入 `publisher_derived_uneven` enum + UI 警示
- 把餘數平均散布到前 K 個 pos(緩解位置敏感)
- 改用浮點 + UI 顯示時 round(違反塊 2 §5 S3,不建議)

**翻案信號**

若實測 §3.5 L1 uneven log 在 W4 重跑後幾乎不觸發(例如真實卷面 per_pos 整除的占比 > 90%),則此缺陷影響面有限,Sprint B 也可降優先序;反之若 uneven 占多數 → Sprint B 必修。

```

---

## paste 完後的章節結構

```
#### 4.4.7 新增 source 值(INTERFACE_CONTRACT §10.6 同步)
#### 4.4.8 設計推測標註(將來 bug 回頭看用)
#### 4.4.9 已知限制:per_X 非整數時的 positional bias  ← 新增
### 4.5 Fallback:抽不到配分
```

---

## 連動影響清單

| 文件 | 影響 | 動作 |
|---|---|---|
| 本檔(BLUEPRINT_POINTS_AND_ROUND_DESIGN.md)| §4.4.9 新增 | Patch 1(本文件) |
| SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md | §3.5 新增 L1 uneven log | Patch 2(下一份)|
| SPRINT_A_INTERFACE_CONTRACT.md §10.6 | **不動**(本 patch 刻意不加 enum) | 不動 |
| 任何 migration | **不需要**(純文字 caveat) | 不動 |
| Pass 3 重跑流程(SPRINT_A_DAY5_SANITY_CHECKLIST_V2.md §4) | Step 4 跑 §5 sanity 時順帶跑 §3.5 L1 log | 由 Patch 2 連動更新 |

---

*End of Patch 1*
