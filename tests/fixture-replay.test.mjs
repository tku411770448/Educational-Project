import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { validatePass1 } from '../server/lib/grade-pipeline/contracts.js';
import { FixtureReplayAdapter } from '../server/lib/grade-pipeline/fixture-adapter.js';
import { DEFAULT_REPO_ROOT } from '../server/lib/grade-pipeline/grade-registry.js';
import { withOfflineNetworkGuard } from '../server/lib/grade-pipeline/offline-network-guard.js';
import { discoverFixtureCases, replayFixture } from '../server/lib/grade-pipeline/replay.js';

test('grade-06 fixture 依序重播 Pass1~Pass4、驗 hash 並符合 golden', async () => {
  const cases = await discoverFixtureCases();
  assert.equal(cases.length, 1);
  const replay = await replayFixture({ caseDir: cases[0].case_dir });
  assert.equal(replay.case_id, 'grade-06-math-round-30-q1');
  assert.deepEqual(replay.adapter_calls.map((call) => call.pass), ['pass1', 'pass2', 'pass3', 'pass4']);
  assert.ok(replay.adapter_calls.every((call) => call.transport === 'local-file'));
  assert.equal(replay.verified_sources.length, 3);
  assert.equal(replay.golden_matched, true);
  assert.deepEqual(replay.result.score, { earned: 56, total: 56 });
});

test('fixture runner 拒絕 live mode', async () => {
  const [fixture] = await discoverFixtureCases();
  await assert.rejects(
    replayFixture({ caseDir: fixture.case_dir, mode: 'live' }),
    /僅允許 mode=fixture/,
  );
});

test('offline guard 阻斷常用網路入口且暫時移除 live key', async () => {
  const previous = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'must-not-be-visible';
  try {
    await withOfflineNetworkGuard(async () => {
      assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
      await assert.rejects(fetch('https://example.invalid'), /禁止任何網路呼叫/);
      assert.throws(() => https.get('https://example.invalid'), /禁止任何網路呼叫/);
    });
    assert.equal(process.env.ANTHROPIC_API_KEY, 'must-not-be-visible');
  } finally {
    if (previous === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = previous;
  }
});

test('真實 Pass4 保留影像原文，不虛構 A: marker', async () => {
  const path = resolve(
    DEFAULT_REPO_ROOT,
    'fixtures/grades/grade-06/math/round-30/recorded/pass4.json',
  );
  const pass4 = JSON.parse(await readFile(path, 'utf8'));
  const rawValues = Object.values(pass4.observations)
    .map((observation) => observation.raw)
    .filter(Boolean);
  assert.ok(rawValues.length > 0);
  assert.ok(rawValues.every((raw) => !/\bA\s*[:：]/i.test(raw)));
});

test('Pass1 題型必須先登錄於年級 profile', async () => {
  const fixtureRoot = resolve(DEFAULT_REPO_ROOT, 'fixtures/grades/grade-06/math/round-30');
  const manifest = JSON.parse(await readFile(resolve(fixtureRoot, 'manifest.json'), 'utf8'));
  const pass1 = JSON.parse(await readFile(resolve(fixtureRoot, 'recorded/pass1.json'), 'utf8'));
  assert.throws(
    () => validatePass1(pass1, manifest, { code: 'grade-06', question_types: ['pie_chart'] }),
    /未登錄於 grade-06 profile/,
  );
});

test('fixture adapter 使用 manifest 路徑且拒絕目錄跳脫', async () => {
  const fixtureRoot = resolve(DEFAULT_REPO_ROOT, 'fixtures/grades/grade-06/math/round-30');
  const adapter = new FixtureReplayAdapter(fixtureRoot, {
    pass1: '../manifest.json',
    pass2: 'recorded/pass2.json',
    pass3: 'recorded/pass3.json',
    pass4: 'recorded/pass4.json',
  });
  await assert.rejects(adapter.pass1(), /路徑不可離開 fixture 目錄/);
});

test('一年級既有產物已移入年級接口，舊 output 不再承載正式產物', async () => {
  await access(resolve(DEFAULT_REPO_ROOT, 'grades/grade-01/math/artifacts/KH_G1S2_MA_PL/KH_G1S2_MA_PL_R01.json'));
  await assert.rejects(access(resolve(DEFAULT_REPO_ROOT, 'output/KH_G1S2_MA_PL')));
});
