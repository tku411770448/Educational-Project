import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { validatePassBundle } from './contracts.js';
import { evaluatePass4 } from './evaluator.js';
import { FixtureReplayAdapter } from './fixture-adapter.js';
import { assertFixtureReady, DEFAULT_REPO_ROOT, loadGradeProfile } from './grade-registry.js';
import { assertFixtureMode, withOfflineNetworkGuard } from './offline-network-guard.js';

async function loadJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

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

async function verifySourceFiles(caseDir, sources = []) {
  const verified = [];
  for (const source of sources) {
    const path = resolveInside(caseDir, source.path, `source.${source.role ?? 'unknown'}`);
    const bytes = await readFile(path);
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (actual !== source.sha256) {
      throw new Error(`source hash 不一致：${source.path} expected=${source.sha256} actual=${actual}`);
    }
    verified.push({ role: source.role, path: source.path, sha256: actual, bytes: bytes.length });
  }
  return verified;
}

export async function replayFixture({
  caseDir,
  repoRoot = DEFAULT_REPO_ROOT,
  mode = 'fixture',
  verifyGolden = true,
} = {}) {
  if (!caseDir) throw new Error('caseDir 為必填');
  assertFixtureMode(mode);
  const absoluteCaseDir = resolve(caseDir);
  const manifest = await loadJson(resolve(absoluteCaseDir, 'manifest.json'));
  if (manifest.schema_version !== 'fixture-manifest-v1' || manifest.mode !== 'fixture') {
    throw new Error('fixture manifest 必須是 fixture-manifest-v1 且 mode=fixture');
  }

  const profile = assertFixtureReady(await loadGradeProfile(manifest.grade, {
    repoRoot,
    subject: manifest.subject,
  }));
  if (profile.pipeline_contract !== manifest.pipeline_contract) {
    throw new Error('profile 與 fixture 的 pipeline_contract 不一致');
  }

  return withOfflineNetworkGuard(async () => {
    const sources = await verifySourceFiles(absoluteCaseDir, manifest.sources);
    const adapter = new FixtureReplayAdapter(absoluteCaseDir, manifest.recorded);
    const pass1 = await adapter.pass1();
    const pass2 = await adapter.pass2();
    const pass3 = await adapter.pass3();
    const pass4 = await adapter.pass4();

    validatePassBundle({ manifest, profile, pass1, pass2, pass3, pass4 });
    const result = evaluatePass4({ manifest, profile, pass1, pass2, pass3, pass4 });

    let goldenMatched = null;
    if (verifyGolden) {
      const goldenPath = resolveInside(absoluteCaseDir, manifest.golden_result, 'golden_result');
      const golden = await loadJson(goldenPath);
      goldenMatched = isDeepStrictEqual(result, golden);
      if (!goldenMatched) {
        const error = new Error(`fixture golden mismatch：${manifest.case_id}`);
        error.actual = result;
        error.expected = golden;
        throw error;
      }
    }

    return {
      case_id: manifest.case_id,
      grade: manifest.grade,
      subject: manifest.subject,
      assessment_id: manifest.assessment_id,
      adapter_calls: adapter.calls,
      verified_sources: sources,
      golden_matched: goldenMatched,
      result,
    };
  });
}

async function walkForManifests(dir, found) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walkForManifests(path, found);
    else if (entry.isFile() && entry.name === 'manifest.json') found.push(path);
  }
}

export async function discoverFixtureCases({ repoRoot = DEFAULT_REPO_ROOT } = {}) {
  const root = resolve(repoRoot, 'fixtures', 'grades');
  const manifests = [];
  await walkForManifests(root, manifests);
  return manifests.sort().map((path) => ({
    manifest_path: path,
    case_dir: dirname(path),
    relative_path: relative(repoRoot, dirname(path)).replaceAll('\\', '/'),
  }));
}
