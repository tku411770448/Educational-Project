#!/usr/bin/env node
import { discoverFixtureCases, replayFixture } from '../server/lib/grade-pipeline/replay.js';

const cases = await discoverFixtureCases();
if (!cases.length) throw new Error('找不到任何 fixture manifest');

let failed = 0;
for (const fixture of cases) {
  try {
    const replay = await replayFixture({ caseDir: fixture.case_dir });
    console.log(`PASS ${fixture.relative_path} (${replay.result.score.earned}/${replay.result.score.total})`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${fixture.relative_path}: ${error.message}`);
  }
}

console.log(`fixture replay: ${cases.length - failed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
