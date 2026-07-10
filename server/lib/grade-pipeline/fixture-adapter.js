import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const PASS_NAMES = Object.freeze(['pass1', 'pass2', 'pass3', 'pass4']);

function resolveInside(baseDir, relativePath, label) {
  if (typeof relativePath !== 'string' || !relativePath.trim()) {
    throw new Error(`${label} 路徑必須是非空字串`);
  }
  const target = resolve(baseDir, relativePath);
  if (target !== baseDir && !target.startsWith(`${baseDir}${sep}`)) {
    throw new Error(`${label} 路徑不可離開 fixture 目錄：${relativePath}`);
  }
  return target;
}

export class FixtureReplayAdapter {
  constructor(caseDir, recordedPaths) {
    this.caseDir = resolve(caseDir);
    this.recordedPaths = recordedPaths;
    this.calls = [];

    for (const passName of PASS_NAMES) {
      if (typeof recordedPaths?.[passName] !== 'string') {
        throw new Error(`manifest.recorded.${passName} 為必填`);
      }
    }
  }

  async run(passName) {
    if (!PASS_NAMES.includes(passName)) throw new Error(`未知 pass：${passName}`);
    const path = resolveInside(this.caseDir, this.recordedPaths[passName], `recorded.${passName}`);
    this.calls.push({ pass: passName, source: path, transport: 'local-file' });
    return JSON.parse(await readFile(path, 'utf8'));
  }

  pass1() { return this.run('pass1'); }
  pass2() { return this.run('pass2'); }
  pass3() { return this.run('pass3'); }
  pass4() { return this.run('pass4'); }
}
