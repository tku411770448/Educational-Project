// server/routes/review.js — Blueprint 人工審核 API
import { Router } from 'express';
import { readdir, readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream } from 'node:fs';

const __dirname = resolve(fileURLToPath(import.meta.url), '..', '..');
const OUTPUT_DIR = resolve(__dirname, '..', 'output');

const router = Router();

// ── 列出所有 blueprint prefix ──────────────────────────────
router.get('/prefixes', async (req, res) => {
  try {
    if (!existsSync(OUTPUT_DIR)) return res.json({ prefixes: [] });
    const entries = await readdir(OUTPUT_DIR, { withFileTypes: true });
    const prefixes = entries.filter(e => e.isDirectory()).map(e => e.name);
    res.json({ prefixes });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── 列出某 prefix 下所有 round，含審核狀態 ──────────────────
router.get('/:prefix/rounds', async (req, res) => {
  try {
    const dir = join(OUTPUT_DIR, req.params.prefix);
    if (!existsSync(dir)) return res.status(404).json({ error: 'prefix not found' });
    const files = await readdir(dir);
    const rounds = files
      .filter(f => f.endsWith('.json') && !f.endsWith('_review.json') && f !== 'config.json')
      .sort()
      .map(f => {
        const id = f.replace('.json', '');
        const reviewed = existsSync(join(dir, `${id}_review.json`));
        return { id, reviewed };
      });
    res.json({ rounds });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── 取得單一 round 完整資料 ─────────────────────────────────
router.get('/:prefix/:roundId', async (req, res) => {
  try {
    const filePath = join(OUTPUT_DIR, req.params.prefix, `${req.params.roundId}.json`);
    if (!existsSync(filePath)) return res.status(404).json({ error: 'round not found' });
    const raw = await readFile(filePath, 'utf-8');
    const data = JSON.parse(raw);

    // 一併回傳已有的審核結果（如果有）
    const reviewPath = join(OUTPUT_DIR, req.params.prefix, `${req.params.roundId}_review.json`);
    let review = null;
    if (existsSync(reviewPath)) {
      review = JSON.parse(await readFile(reviewPath, 'utf-8'));
    }

    res.json({ ...data, review });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── 提供圖片（從本機 Blueprints 資料夾）──────────────────────
// kind: BLANK | ANS,  page: 1 | 2
router.get('/:prefix/:roundId/image/:kind/:page', async (req, res) => {
  try {
    const filePath = join(OUTPUT_DIR, req.params.prefix, `${req.params.roundId}.json`);
    if (!existsSync(filePath)) return res.status(404).json({ error: 'round not found' });

    const data = JSON.parse(await readFile(filePath, 'utf-8'));
    const { kind, page } = req.params;
    let folder = kind === 'ANS' ? data.ans_folder : data.blank_folder;

    // R01-R34 的 JSON 沒有 folder 欄位 → fallback 讀 config.json
    if (!folder) {
      const configPath = join(OUTPUT_DIR, req.params.prefix, 'config.json');
      if (existsSync(configPath)) {
        const config = JSON.parse(await readFile(configPath, 'utf-8'));
        folder = kind === 'ANS' ? config.ans_folder : config.blank_folder;
      }
    }

    if (!folder) return res.status(404).json({ error: 'image folder not in round data' });

    // 找出符合 _R{nn}_P{page}_{kind} 的圖片
    const rPart = req.params.roundId.match(/_R(\d+)$/)?.[1];
    if (!rPart) return res.status(400).json({ error: 'cannot parse round number from id' });
    const pattern = `_R${rPart}_P${page}_${kind}`;

    const files = await readdir(folder);
    const match = files.find(f => f.includes(pattern));
    if (!match) return res.status(404).json({ error: `image not found: ${pattern}` });

    const imgPath = join(folder, match);
    const ext = extname(match).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    createReadStream(imgPath).pipe(res);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── 儲存審核結果 ─────────────────────────────────────────────
router.post('/:prefix/:roundId', async (req, res) => {
  try {
    const dir = join(OUTPUT_DIR, req.params.prefix);
    await mkdir(dir, { recursive: true });
    const reviewPath = join(dir, `${req.params.roundId}_review.json`);
    const payload = {
      blueprint_id:  req.params.roundId,
      reviewed_at:   new Date().toISOString(),
      ...req.body,
    };
    await writeFile(reviewPath, JSON.stringify(payload, null, 2), 'utf-8');
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
