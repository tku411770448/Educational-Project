import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertFixtureReady,
  gradeCode,
  loadAllGradeProfiles,
  normalizeGrade,
} from '../server/lib/grade-pipeline/grade-registry.js';

test('一至六年級接口完整且預設禁止 live', async () => {
  const profiles = await loadAllGradeProfiles();
  assert.deepEqual(profiles.map((profile) => profile.grade), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(profiles.map((profile) => profile.code), [
    'grade-01', 'grade-02', 'grade-03', 'grade-04', 'grade-05', 'grade-06',
  ]);
  assert.ok(profiles.every((profile) => profile.live_enabled_by_default === false));
});

test('grade 輸入正規化且拒絕範圍外值', () => {
  assert.equal(normalizeGrade('G6'), 6);
  assert.equal(normalizeGrade('grade-01'), 1);
  assert.equal(gradeCode(3), 'grade-03');
  assert.throws(() => normalizeGrade('G7'), /grade 必須是 1~6/);
});

test('只有接口但沒有 fixture 的年級會明確拒絕執行', async () => {
  const profiles = await loadAllGradeProfiles();
  assert.throws(() => assertFixtureReady(profiles[0]), /尚無可執行的完整 Pass1~Pass4 fixture/);
  assert.throws(() => assertFixtureReady(profiles[1]), /尚無可執行的完整 Pass1~Pass4 fixture/);
  assert.equal(assertFixtureReady(profiles[5]).status, 'fixture_ready');
});
