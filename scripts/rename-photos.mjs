#!/usr/bin/env node
// scripts/rename-photos.mjs
//
// 互動式照片命名工具（對齊 docs/TEMPLATE_SPRINT_PLAN.md §4.3 命名規則）
//
// 命名規則：{版本}_{年級學期}_{科目}_{類型}_R{回兩位數}_P{1|2}_{卷種}.jpg
// 例：KH_G1S1_MA_PL_R01_P1_BLANK.jpg
//
// 使用方式：node scripts/rename-photos.mjs
// 選項：  --yes     跳過確認直接執行（給 CI / 測試用）
//         --dry-run 強制 dry-run 模式（不複製任何檔案）

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output, argv, exit } from 'node:process';
import { readdir, stat, copyFile, mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';
import { parseArgs } from 'node:util';

// ───────────────────────────────────────────────
// CLI flags
// ───────────────────────────────────────────────
const { values: flags } = parseArgs({
  args: argv.slice(2),
  options: {
    yes:      { type: 'boolean', default: false },
    'dry-run':{ type: 'boolean', default: false },
  },
  strict: false,
});

const FORCE_YES = flags.yes;
const FORCE_DRY = flags['dry-run'];

// ───────────────────────────────────────────────
// 合法值集合
// ───────────────────────────────────────────────
const VALID_VERSIONS  = new Set(['KH', 'HL', 'NA']);
const VALID_GRADES = new Set(
  Array.from({ length: 6 }, (_, index) => index + 1)
    .flatMap((grade) => [`G${grade}S1`, `G${grade}S2`]),
);
const VALID_SUBJECTS  = new Set(['MA', 'CH']);
const VALID_TYPES     = new Set(['PL', 'TS']);
const VALID_KINDS     = new Set(['BLANK', 'ANS']);
const IMG_EXTS        = new Set(['.jpg', '.jpeg', '.png']);

async function loadSharp() {
  const { default: sharp } = await import('sharp');
  return sharp;
}

// ───────────────────────────────────────────────
// EXIF DateTimeOriginal 抽取（純 JS，不需額外套件）
// 從 sharp.metadata().exif Buffer 抓第一個 "YYYY:MM:DD HH:MM:SS" 字串
// ───────────────────────────────────────────────
function parseExifDate(exifBuffer) {
  if (!exifBuffer) return null;
  const s = exifBuffer.toString('binary');
  const m = s.match(/(\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2})/);
  if (!m) return null;
  const [datePart, timePart] = m[1].split(' ');
  const [y, mo, d] = datePart.split(':').map(Number);
  const [h, mi, sec] = timePart.split(':').map(Number);
  const dt = new Date(y, mo - 1, d, h, mi, sec);
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * 取得圖片的排序時間戳。
 * @returns {{ date: Date, source: 'exif' | 'mtime' }}
 */
export async function getImageDate(filepath) {
  try {
    const sharp = await loadSharp();
    const meta = await sharp(filepath).metadata();
    const d = parseExifDate(meta.exif);
    if (d) return { date: d, source: 'exif' };
  } catch { /* silent */ }
  const s = await stat(filepath);
  return { date: s.mtime, source: 'mtime' };
}

// ───────────────────────────────────────────────
// 命名公式
// ───────────────────────────────────────────────
/**
 * 依索引（0-based）產生新檔名。
 * 0→R01_P1, 1→R01_P2, 2→R02_P1, ...
 */
export function buildFilename(params, idx) {
  const { version, grade, subject, type, kind } = params;
  const round = Math.floor(idx / 2) + 1;
  const page = (idx % 2) + 1;
  const r = String(round).padStart(2, '0');
  return `${version}_${grade}_${subject}_${type}_R${r}_P${page}_${kind}.jpg`;
}

// ───────────────────────────────────────────────
// 問答收集參數
// ───────────────────────────────────────────────
async function promptParams(rl) {
  const ask = async (q) => (await rl.question(q)).trim().toUpperCase();
  const askRaw = async (q) => (await rl.question(q)).trim();

  const version = await ask('版本 (KH/HL/NA)：');
  if (!VALID_VERSIONS.has(version)) throw new Error(`版本無效：${version}`);

  const grade = await ask('年級學期 (G1S1~G6S2)：');
  if (!VALID_GRADES.has(grade)) throw new Error(`年級學期無效：${grade}（合法範圍：G1S1~G6S2）`);

  const subject = await ask('科目 (MA=數學 / CH=國語)：');
  if (!VALID_SUBJECTS.has(subject)) throw new Error(`科目無效：${subject}`);

  const type = await ask('類型 (PL=平時評量 / TS=測驗卷)：');
  if (!VALID_TYPES.has(type)) throw new Error(`類型無效：${type}`);

  const kind = await ask('卷種 (BLANK=空白卷 / ANS=標答)：');
  if (!VALID_KINDS.has(kind)) throw new Error(`卷種無效：${kind}`);

  const totalRoundsStr = await askRaw('該本總回數（整數）：');
  const totalRounds = parseInt(totalRoundsStr, 10);
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error(`總回數無效：${totalRoundsStr}`);
  }

  const folder = await askRaw('來源資料夾路徑：');

  console.log('\n檔案排序依據：');
  console.log('  date = 依拍攝時間（EXIF）排序，適合相機直接拍攝的照片');
  console.log('  name = 依檔名自然順序排序，適合掃描檔或已按順序命名的檔案（如 (0)(1)(2)...）');
  const sortRaw = await askRaw('請輸入 date 或 name：');
  const sortMode = sortRaw.toLowerCase().trim();
  if (sortMode !== 'date' && sortMode !== 'name') {
    throw new Error(`排序依據無效：${sortRaw}（請輸入 date 或 name）`);
  }

  return { version, grade, subject, type, kind, totalRounds, folder, sortMode };
}

// ───────────────────────────────────────────────
// 讀取並排序圖片
// ───────────────────────────────────────────────
async function loadSortedImages(folder, sortMode = 'date') {
  const entries = await readdir(folder);
  const imgs = entries.filter((e) => IMG_EXTS.has(extname(e).toLowerCase()));
  if (imgs.length === 0) throw new Error(`資料夾內找不到 .jpg/.jpeg/.png 圖檔：${folder}`);

  if (sortMode === 'name') {
    // 依檔名自然排序（數字優先），適合掃描檔
    const sorted = imgs.slice().sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
    return sorted.map((f) => ({ file: f, path: join(folder, f), date: null, source: 'filename' }));
  }

  // date 模式：讀 EXIF，同時間用檔名自然排序作 tiebreak
  const withDates = await Promise.all(
    imgs.map(async (f) => {
      const fp = join(folder, f);
      const { date, source } = await getImageDate(fp);
      return { file: f, path: fp, date, source };
    })
  );

  withDates.sort((a, b) => {
    const diff = a.date - b.date;
    if (diff !== 0) return diff;
    return a.file.localeCompare(b.file, undefined, { numeric: true, sensitivity: 'base' });
  });
  return withDates;
}

// ───────────────────────────────────────────────
// 產生 preview.html
// ───────────────────────────────────────────────
async function buildPreviewHtml(plan, outDir) {
  const thumbSize = 200;
  const rows = await Promise.all(
    plan.map(async ({ oldPath, newName, source }) => {
      let thumb64 = '';
      try {
        const sharp = await loadSharp();
        const buf = await sharp(oldPath)
          .rotate()
          .resize(thumbSize, thumbSize, { fit: 'inside' })
          .jpeg({ quality: 60 })
          .toBuffer();
        thumb64 = buf.toString('base64');
      } catch { /* 若 sharp 無法讀就略過縮圖 */ }
      const fallbackNote = source === 'mtime'     ? ' <span style="color:orange">[mtime-fallback]</span>'
                         : source === 'filename'  ? ' <span style="color:#2563eb">[filename-sort]</span>'
                         : '';
      const imgTag = thumb64
        ? `<img src="data:image/jpeg;base64,${thumb64}" style="height:${thumbSize}px">`
        : '<div style="height:200px;width:150px;background:#eee;display:flex;align-items:center;justify-content:center">無縮圖</div>';
      return `<tr><td>${imgTag}</td><td style="padding:8px;vertical-align:top"><code>${newName}</code>${fallbackNote}</td></tr>`;
    })
  );

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>rename-photos preview</title>
<style>body{font-family:sans-serif;padding:16px} table{border-collapse:collapse} td{border:1px solid #ccc;padding:4px}</style>
</head><body>
<h2>rename-photos — 預覽（共 ${plan.length} 張）</h2>
<table>${rows.join('\n')}</table>
</body></html>`;

  const htmlPath = join(outDir, 'preview.html');
  await writeFile(htmlPath, html, 'utf-8');
  return htmlPath;
}

// ───────────────────────────────────────────────
// 主流程
// ───────────────────────────────────────────────
async function main() {
  const rl = createInterface({ input, output });

  let params;
  try {
    if (FORCE_YES) {
      // 測試模式：從環境變數讀取（給 test-rename.mjs 用）
      params = JSON.parse(process.env.RENAME_PARAMS_JSON || '{}');
    } else {
      params = await promptParams(rl);
    }
  } catch (e) {
    console.error(`\n❌ 參數錯誤：${e.message}`);
    rl.close();
    exit(1);
  }

  const { totalRounds, folder } = params;

  // 讀取並排序
  let images;
  try {
    images = await loadSortedImages(folder, params.sortMode ?? 'date');
  } catch (e) {
    console.error(`\n❌ ${e.message}`);
    rl.close();
    exit(1);
  }

  // 硬驗證：BLANK = 回數 × 2，ANS = 回數 × 1
  const pagesPerRound = params.kind === 'ANS' ? 1 : 2;
  const expected = totalRounds * pagesPerRound;
  if (images.length !== expected) {
    console.error(`\n❌ 照片數量不符`);
    console.error(`   預期：${totalRounds} 回 × ${pagesPerRound} 面 = ${expected} 張`);
    console.error(`   實際：${images.length} 張`);
    console.error(`   差異：${images.length - expected > 0 ? '+' : ''}${images.length - expected} 張`);
    console.error(`   請補齊或修正後重新執行。`);
    rl.close();
    exit(1);
  }

  // 建立命名計劃
  const plan = images.map((img, i) => ({
    oldPath: img.path,
    oldName: img.file,
    newName: buildFilename(params, i),
    source:  img.source,
  }));

  // 印 dry-run 對照表
  const fallbacks = plan.filter((p) => p.source === 'mtime');
  const sortLabel = (params.sortMode ?? 'date') === 'name' ? '檔名自然排序 [filename-sort]' : 'EXIF 拍攝日期';
  console.log('\n──── 命名預覽（dry-run）────');
  console.log(`排序依據：${sortLabel}`);
  console.log(`\n⚑ 請確認首尾對應正確：`);
  console.log(`  第一筆：${plan[0].oldName}  →  ${plan[0].newName}`);
  console.log(`  最後一筆：${plan[plan.length - 1].oldName}  →  ${plan[plan.length - 1].newName}`);
  console.log('');
  for (const { oldName, newName, source } of plan) {
    const flag = source === 'mtime'    ? ' [mtime-fallback]'
               : source === 'filename' ? ' [filename-sort]'
               : '';
    console.log(`  ${oldName.padEnd(40)} → ${newName}${flag}`);
  }
  if (fallbacks.length > 0) {
    console.log(`\n⚠️  ${fallbacks.length} 張無 EXIF，已 fallback 用檔案修改時間排序。`);
  }

  // 產生 preview.html（放在來源資料夾旁）
  const previewDir = folder;
  const htmlPath = await buildPreviewHtml(plan, previewDir);
  console.log(`\n📄 preview.html 已產出：${htmlPath}`);

  if (FORCE_DRY) {
    console.log('\n（dry-run 模式，不執行實際複製）');
    rl.close();
    return;
  }

  // 確認
  let confirmed = FORCE_YES;
  if (!confirmed) {
    const ans = (await rl.question('\n確認執行？輸入 yes 繼續，其他鍵取消：')).trim().toLowerCase();
    confirmed = ans === 'yes';
  }

  if (!confirmed) {
    console.log('已取消。');
    rl.close();
    return;
  }

  // 執行：複製到 renamed/ 子資料夾，原檔不動
  const outDir = join(folder, 'renamed');
  await mkdir(outDir, { recursive: true });

  for (const { oldPath, newName } of plan) {
    await copyFile(oldPath, join(outDir, newName));
  }

  const { version, grade, subject, type, kind } = params;
  const bookCode = `${version}_${grade}_${subject}_${type}_${kind}`;
  console.log(`\n✅ 完成`);
  console.log(`   本本書代號  ：${bookCode}`);
  console.log(`   回數        ：${totalRounds} 回`);
  console.log(`   檔案數      ：${plan.length} 張`);
  console.log(`   輸出路徑    ：${outDir}`);

  rl.close();
}

main().catch((e) => {
  console.error('未預期錯誤：', e);
  exit(1);
});
