import { isSupportedUnit } from './evaluator.js';

const EXPECTED_MODES = new Set([
  'exact',
  'quantity',
  'acceptable',
  'semantic',
  'checkbox',
  'selection_set',
  'matching',
  'percentage_chart',
  'pie_chart',
]);

export class ContractError extends Error {
  constructor(pass, message) {
    super(`${pass} contract: ${message}`);
    this.name = 'ContractError';
    this.pass = pass;
  }
}

function assertObject(value, pass, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ContractError(pass, `${label} 必須是 object`);
  }
}

function assertString(value, pass, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ContractError(pass, `${label} 必須是非空字串`);
  }
}

function collectPositions(pass1, profile) {
  const positions = new Map();
  const allowedTypes = new Set(profile?.question_types ?? []);
  for (const question of pass1.questions) {
    assertString(question.question_id, 'Pass1', 'question_id');
    assertString(question.type, 'Pass1', `${question.question_id}.type`);
    if (profile && !allowedTypes.has(question.type)) {
      throw new ContractError('Pass1', `${question.question_id}.type=${question.type} 未登錄於 ${profile.code} profile`);
    }
    if (!Array.isArray(question.answer_positions) || question.answer_positions.length === 0) {
      throw new ContractError('Pass1', `${question.question_id}.answer_positions 不可為空`);
    }
    for (const position of question.answer_positions) {
      assertString(position.pos_id, 'Pass1', 'pos_id');
      assertString(position.kind, 'Pass1', `${position.pos_id}.kind`);
      if (positions.has(position.pos_id)) {
        throw new ContractError('Pass1', `重複 pos_id=${position.pos_id}`);
      }
      positions.set(position.pos_id, { ...position, question_id: question.question_id });
    }
  }
  return positions;
}

function assertExactIds(pass, object, positions, label) {
  assertObject(object, pass, label);
  const actual = new Set(Object.keys(object));
  const missing = [...positions.keys()].filter((id) => !actual.has(id));
  const extra = [...actual].filter((id) => !positions.has(id));
  if (missing.length || extra.length) {
    throw new ContractError(
      pass,
      `${label} pos_id 不一致；missing=[${missing.join(', ')}] extra=[${extra.join(', ')}]`,
    );
  }
}

export function validatePass1(pass1, manifest, profile) {
  assertObject(pass1, 'Pass1', 'root');
  if (pass1.schema_version !== 'grade-pipeline-pass1-v1') {
    throw new ContractError('Pass1', 'schema_version 必須是 grade-pipeline-pass1-v1');
  }
  assertObject(pass1.assessment, 'Pass1', 'assessment');
  if (pass1.assessment.grade !== manifest.grade || pass1.assessment.subject !== manifest.subject) {
    throw new ContractError('Pass1', 'assessment grade/subject 與 manifest 不一致');
  }
  if (pass1.assessment.assessment_id !== manifest.assessment_id) {
    throw new ContractError('Pass1', 'assessment_id 與 manifest 不一致');
  }
  if (!Array.isArray(pass1.questions) || pass1.questions.length === 0) {
    throw new ContractError('Pass1', 'questions 不可為空');
  }
  return collectPositions(pass1, profile);
}

export function validatePass2(pass2, positions, manifest) {
  assertObject(pass2, 'Pass2', 'root');
  if (pass2.schema_version !== 'grade-pipeline-pass2-v1') {
    throw new ContractError('Pass2', 'schema_version 必須是 grade-pipeline-pass2-v1');
  }
  if (pass2.assessment_id !== manifest.assessment_id) {
    throw new ContractError('Pass2', 'assessment_id 與 manifest 不一致');
  }
  assertExactIds('Pass2', pass2.answers, positions, 'answers');
  for (const [posId, expected] of Object.entries(pass2.answers)) {
    assertObject(expected, 'Pass2', `answers.${posId}`);
    if (!EXPECTED_MODES.has(expected.mode)) {
      throw new ContractError('Pass2', `${posId}.mode=${expected.mode} 不在允許集合`);
    }
    if (expected.mode === 'quantity' && expected.unit && !isSupportedUnit(expected.unit)) {
      throw new ContractError('Pass2', `${posId}.unit=${expected.unit} 不在支援單位集合`);
    }
    if (['percentage_chart', 'pie_chart'].includes(expected.mode)) {
      if (!Array.isArray(expected.categories) || expected.categories.length === 0) {
        throw new ContractError('Pass2', `${posId}.categories 不可為空`);
      }
      const categoryIds = new Set();
      for (const category of expected.categories) {
        assertString(category.id, 'Pass2', `${posId}.categories.id`);
        if (categoryIds.has(category.id)) {
          throw new ContractError('Pass2', `${posId}.categories 重複 id=${category.id}`);
        }
        categoryIds.add(category.id);
      }
    }
  }
}

export function validatePass3(pass3, positions, manifest) {
  assertObject(pass3, 'Pass3', 'root');
  if (pass3.schema_version !== 'grade-pipeline-pass3-v1') {
    throw new ContractError('Pass3', 'schema_version 必須是 grade-pipeline-pass3-v1');
  }
  if (pass3.assessment_id !== manifest.assessment_id) {
    throw new ContractError('Pass3', 'assessment_id 與 manifest 不一致');
  }
  assertExactIds('Pass3', pass3.rubrics, positions, 'rubrics');
  let points = 0;
  for (const [posId, rubric] of Object.entries(pass3.rubrics)) {
    assertObject(rubric, 'Pass3', `rubrics.${posId}`);
    if (!Number.isFinite(rubric.points) || rubric.points < 0) {
      throw new ContractError('Pass3', `${posId}.points 必須是非負數`);
    }
    points += rubric.points;
  }
  if (Math.abs(points - pass3.total_points) > 1e-9) {
    throw new ContractError('Pass3', `rubric points=${points} 與 total_points=${pass3.total_points} 不一致`);
  }
}

export function validatePass4(pass4, positions, manifest) {
  assertObject(pass4, 'Pass4', 'root');
  if (pass4.schema_version !== 'grade-pipeline-pass4-v1') {
    throw new ContractError('Pass4', 'schema_version 必須是 grade-pipeline-pass4-v1');
  }
  if (pass4.assessment_id !== manifest.assessment_id) {
    throw new ContractError('Pass4', 'assessment_id 與 manifest 不一致');
  }
  assertExactIds('Pass4', pass4.observations, positions, 'observations');
  for (const [posId, observed] of Object.entries(pass4.observations)) {
    assertObject(observed, 'Pass4', `observations.${posId}`);
    if (!Number.isFinite(observed.confidence) || observed.confidence < 0 || observed.confidence > 1) {
      throw new ContractError('Pass4', `${posId}.confidence 必須介於 0~1`);
    }
  }
}

export function validatePassBundle({ manifest, profile, pass1, pass2, pass3, pass4 }) {
  const positions = validatePass1(pass1, manifest, profile);
  validatePass2(pass2, positions, manifest);
  validatePass3(pass3, positions, manifest);
  validatePass4(pass4, positions, manifest);
  return positions;
}
