#!/usr/bin/env node
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(repoRoot, 'output', 'KH_G1S2_MA_PL');
const destination = resolve(repoRoot, 'grades', 'grade-01', 'math', 'artifacts', 'KH_G1S2_MA_PL');

if (existsSync(source) && existsSync(destination)) {
  throw new Error('來源與目的地同時存在，拒絕覆寫一年級產物');
}
if (existsSync(source)) {
  await mkdir(dirname(destination), { recursive: true });
  await rename(source, destination);
}
if (!existsSync(destination)) throw new Error('找不到一年級既有產物');

let sanitized = 0;
for (const entry of await readdir(destination, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
  const path = join(destination, entry.name);
  const data = JSON.parse(await readFile(path, 'utf8'));
  let changed = false;
  for (const key of ['blank_folder', 'ans_folder']) {
    if (key in data && data[key] !== null) {
      data[key] = null;
      changed = true;
    }
  }
  if (changed) {
    data.source_note = 'Legacy source scans were not included in the repository export.';
    await writeFile(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    sanitized += 1;
  }
}

console.log(`grade-01 artifacts: ${destination}`);
console.log(`sanitized absolute source paths: ${sanitized}`);
