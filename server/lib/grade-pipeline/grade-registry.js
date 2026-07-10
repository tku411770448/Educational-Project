import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(MODULE_DIR, '../../..');

export function normalizeGrade(value) {
  const match = String(value ?? '').trim().toLowerCase().match(/^(?:grade-?|g)?0?([1-6])$/);
  if (!match) {
    throw new Error(`grade 必須是 1~6、G1~G6 或 grade-01~grade-06；收到 ${JSON.stringify(value)}`);
  }
  return Number(match[1]);
}

export function gradeCode(value) {
  return `grade-${String(normalizeGrade(value)).padStart(2, '0')}`;
}

export function profilePath(value, { repoRoot = DEFAULT_REPO_ROOT, subject = 'math' } = {}) {
  return resolve(repoRoot, 'grades', gradeCode(value), subject, 'profile.json');
}

export async function loadGradeProfile(value, options = {}) {
  const grade = normalizeGrade(value);
  const path = profilePath(grade, options);
  const profile = JSON.parse(await readFile(path, 'utf8'));

  if (profile.schema_version !== 'grade-profile-v1') {
    throw new Error(`${path} schema_version 必須是 grade-profile-v1`);
  }
  if (profile.grade !== grade || profile.code !== gradeCode(grade)) {
    throw new Error(`${path} 的 grade/code 與目錄接口不一致`);
  }
  if (profile.subject !== (options.subject ?? 'math')) {
    throw new Error(`${path} 的 subject 不一致`);
  }
  if (profile.live_enabled_by_default !== false) {
    throw new Error(`${path} 必須明確設定 live_enabled_by_default=false`);
  }
  return { ...profile, profile_path: path };
}

export async function loadAllGradeProfiles(options = {}) {
  return Promise.all([1, 2, 3, 4, 5, 6].map((grade) => loadGradeProfile(grade, options)));
}

export function assertFixtureReady(profile) {
  if (profile.status !== 'fixture_ready') {
    throw new Error(`${profile.code}/${profile.subject} 尚無可執行的完整 Pass1~Pass4 fixture`);
  }
  return profile;
}
