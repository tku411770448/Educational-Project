#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';

import { DEFAULT_REPO_ROOT, gradeCode, normalizeGrade } from '../server/lib/grade-pipeline/grade-registry.js';
import { replayFixture } from '../server/lib/grade-pipeline/replay.js';

const { values } = parseArgs({
  options: {
    grade: { type: 'string', default: '6' },
    subject: { type: 'string', default: 'math' },
    case: { type: 'string', default: 'round-30' },
    mode: { type: 'string', default: 'fixture' },
    json: { type: 'boolean', default: false },
  },
});

const grade = normalizeGrade(values.grade);
const caseDir = resolve(
  DEFAULT_REPO_ROOT,
  'fixtures',
  'grades',
  gradeCode(grade),
  values.subject,
  values.case,
);

try {
  const replay = await replayFixture({ caseDir, mode: values.mode });
  if (values.json) console.log(JSON.stringify(replay, null, 2));
  else {
    console.log(`[fixture] ${replay.case_id} PASS`);
    console.log(`  score: ${replay.result.score.earned}/${replay.result.score.total}`);
    console.log(`  sources: ${replay.verified_sources.length}, passes: ${replay.adapter_calls.length}`);
    console.log('  live clients: none, common network transports: guarded, golden: matched');
  }
} catch (error) {
  console.error(error.message);
  if (error.actual) console.error(JSON.stringify(error.actual, null, 2));
  process.exitCode = 1;
}
