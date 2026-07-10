import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compareQuantity,
  evaluatePass4,
  evaluateResponse,
  extractMarkedAnswer,
} from '../server/lib/grade-pipeline/evaluator.js';

test('A: 後方答案優先，且中英文單位與正確換算可互通', () => {
  assert.equal(extractMarkedAnswer('草稿 999 kg；A：44.1 kilograms'), '44.1 kilograms');

  const expected = { mode: 'quantity', value: 44.1, unit: '公斤', requires_final_marker: true };
  assert.equal(compareQuantity(expected, { raw: '草稿 999；A: 44.1 kg' }).correct, true);
  assert.equal(compareQuantity(expected, {
    raw: '草稿 999；A: 44.1 kg',
    final_answer: '44.1 kg',
  }).correct, true);
  assert.equal(compareQuantity(expected, { raw: 'A: 44100 g' }).correct, true);

  const wrongConversion = compareQuantity(expected, { raw: 'A: 44.1 g' });
  assert.equal(wrongConversion.correct, false);
  assert.ok(wrongConversion.flags.includes('wrong_value_after_unit_conversion'));

  const missingMarker = compareQuantity(expected, { raw: '44.1 kg' });
  assert.equal(missingMarker.correct, false);
  assert.ok(missingMarker.flags.includes('missing_final_answer_marker'));

  const missingUnit = compareQuantity({ mode: 'quantity', value: 44.1, unit: 'kg' }, { raw: '44.1' });
  assert.equal(missingUnit.numeric_correct, true);
  assert.equal(missingUnit.unit_correct, false);
  assert.throws(
    () => compareQuantity({ mode: 'quantity', value: 10, unit: 'nonsense' }, { raw: '10 kg' }),
    /未支援的標準答案單位/,
  );
});

test('簡答與理由題以概念群組給彈性，中英文皆可', () => {
  const expected = {
    mode: 'semantic',
    concept_groups: [
      { id: 'different_totals', alternatives: ['總數不同', 'different totals'] },
      { id: 'same_percent_not_same_count', alternatives: ['相同百分比不代表相同數量', 'same percentage does not mean same count'] },
    ],
  };
  assert.equal(evaluateResponse(expected, {
    raw: 'The classes have different totals, so the same percentage does not mean same count.',
  }).correct, true);
  assert.equal(evaluateResponse(expected, { raw: '因為總數不同。' }).correct, false);
});

test('百分圖類別順序可不同，但格數少一格或多一格都不通過', () => {
  const expected = {
    mode: 'percentage_chart',
    tolerance_cells: 0,
    tolerance_percent: 0,
    categories: [
      { id: 'paper', grid_cells: 39, percent: 39 },
      { id: 'glass', grid_cells: 18, percent: 18 },
    ],
  };
  assert.equal(evaluateResponse(expected, {
    categories: [
      { id: 'glass', grid_cells: 18, percent: 18 },
      { id: 'paper', grid_cells: 39, percent: 39 },
    ],
  }).correct, true);
  assert.equal(evaluateResponse(expected, {
    categories: [
      { id: 'glass', grid_cells: 17, percent: 18 },
      { id: 'paper', grid_cells: 39, percent: 39 },
    ],
  }).correct, false);
  const duplicate = evaluateResponse(expected, {
    categories: [
      { id: 'paper', grid_cells: 38, percent: 38 },
      { id: 'paper', grid_cells: 39, percent: 39 },
      { id: 'glass', grid_cells: 18, percent: 18 },
    ],
  });
  assert.equal(duplicate.correct, false);
  assert.ok(duplicate.flags.includes('duplicate_category:paper'));
});

test('圓形圖類別順序可不同，但角度零容忍', () => {
  const expected = {
    mode: 'pie_chart',
    tolerance_degrees: 0,
    tolerance_percent: 0,
    categories: [
      { id: 'paper', percent: 40, angle_degrees: 144 },
      { id: 'glass', percent: 20, angle_degrees: 72 },
    ],
  };
  assert.equal(evaluateResponse(expected, {
    categories: [
      { id: 'glass', percent: 20, angle_degrees: 72 },
      { id: 'paper', percent: 40, angle_degrees: 144 },
    ],
  }).correct, true);
  const offByOne = evaluateResponse(expected, {
    categories: [
      { id: 'paper', percent: 40, angle_degrees: 145 },
      { id: 'glass', percent: 20, angle_degrees: 72 },
    ],
  });
  assert.equal(offByOne.correct, false);
  assert.ok(offByOne.flags.includes('wrong_angle:paper'));
});

test('計算題分開計入列式、過程、A: 最終答案與單位', () => {
  const manifest = { assessment_id: 'T', grade: 6, subject: 'math' };
  const profile = { confidence_threshold: 0.9, policies: { final_answer_marker: 'A:' } };
  const pass1 = {
    questions: [{ question_id: 'Q1', answer_positions: [{ pos_id: 'Q1-a', kind: 'quantity_with_process' }] }],
  };
  const pass2 = { answers: { 'Q1-a': { mode: 'quantity', value: 2, unit: 'kg', requires_final_marker: true } } };
  const pass3 = {
    total_points: 10,
    rubrics: { 'Q1-a': { points: 10, components: { formula: 3, calculation: 3, final_answer: 2, unit: 2 } } },
  };
  const pass4 = {
    observations: {
      'Q1-a': {
        raw: 'A: 2000 g',
        confidence: 0.99,
        process: { formula_status: 'valid', calculation_status: 'invalid' },
      },
    },
  };
  const result = evaluatePass4({ manifest, profile, pass1, pass2, pass3, pass4 });
  assert.equal(result.score.earned, 7);
  assert.deepEqual(result.positions['Q1-a'].component_scores, {
    formula: 3,
    calculation: 0,
    final_answer: 2,
    unit: 2,
  });
  assert.equal(result.positions['Q1-a'].verdict, 'incorrect');
  assert.ok(result.positions['Q1-a'].flags.includes('component_failed:calculation'));
});

test('連連看只比較 endpoint mapping，不受 JSON key 順序影響', () => {
  const expected = { mode: 'matching', links: { left_a: 'right_1', left_b: 'right_2' } };
  const observed = { links: { left_b: 'right_2', left_a: 'right_1' } };
  assert.equal(evaluateResponse(expected, observed).correct, true);
  assert.equal(evaluateResponse(expected, { links: { left_a: 'right_2', left_b: 'right_1' } }).correct, false);
});
