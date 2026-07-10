const EPSILON = 1e-9;

const UNIT_DEFINITIONS = [
  { canonical: 'mm', dimension: 'length', factor: 0.001, aliases: ['mm', '毫米'] },
  { canonical: 'cm', dimension: 'length', factor: 0.01, aliases: ['cm', '公分', '厘米'] },
  { canonical: 'm', dimension: 'length', factor: 1, aliases: ['m', '公尺', '米'] },
  { canonical: 'km', dimension: 'length', factor: 1000, aliases: ['km', '公里', '千米'] },
  { canonical: 'mg', dimension: 'mass', factor: 0.000001, aliases: ['mg', '毫克'] },
  { canonical: 'g', dimension: 'mass', factor: 0.001, aliases: ['g', 'gram', 'grams', '公克', '克'] },
  { canonical: 'kg', dimension: 'mass', factor: 1, aliases: ['kg', 'kgs', 'kilogram', 'kilograms', '公斤', '千克'] },
  { canonical: 't', dimension: 'mass', factor: 1000, aliases: ['t', 'ton', 'tons', '公噸', '噸'] },
  { canonical: 'ml', dimension: 'volume', factor: 0.001, aliases: ['ml', 'milliliter', 'milliliters', '毫升', '毫公升', 'cc'] },
  { canonical: 'l', dimension: 'volume', factor: 1, aliases: ['l', 'liter', 'liters', 'litre', 'litres', '公升', '升'] },
  { canonical: 'cm2', dimension: 'area', factor: 0.0001, aliases: ['cm2', 'cm²', '平方公分', '平方厘米'] },
  { canonical: 'm2', dimension: 'area', factor: 1, aliases: ['m2', 'm²', '平方公尺', '平方米'] },
  { canonical: 'km2', dimension: 'area', factor: 1000000, aliases: ['km2', 'km²', '平方公里', '平方千米'] },
  { canonical: 's', dimension: 'time', factor: 1, aliases: ['s', 'sec', 'second', 'seconds', '秒', '秒鐘'] },
  { canonical: 'min', dimension: 'time', factor: 60, aliases: ['min', 'minute', 'minutes', '分', '分鐘'] },
  { canonical: 'h', dimension: 'time', factor: 3600, aliases: ['h', 'hr', 'hour', 'hours', '小時'] },
  { canonical: '%', dimension: 'ratio', factor: 0.01, aliases: ['%', '％', 'percent', 'percentage', '百分比'] },
  { canonical: 'deg', dimension: 'angle', factor: 1, aliases: ['deg', 'degree', 'degrees', '°', '度'] },
  { canonical: 'twd', dimension: 'currency_twd', factor: 1, aliases: ['twd', 'nt$', '元', '新臺幣', '新台幣'] },
];

const UNIT_LOOKUP = new Map();
for (const definition of UNIT_DEFINITIONS) {
  for (const alias of definition.aliases) UNIT_LOOKUP.set(normalizeUnitToken(alias), definition);
}

export function isSupportedUnit(value) {
  return UNIT_LOOKUP.has(normalizeUnitToken(value));
}

function fullWidthToAscii(value) {
  return String(value ?? '')
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xFEE0))
    .replace(/％/g, '%')
    .replace(/：/g, ':')
    .replace(/，/g, ',')
    .replace(/．/g, '.');
}

export function normalizeText(value) {
  return fullWidthToAscii(value)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s,，。.!！?？:：;；()（）\[\]{}「」『』'"`]/g, '');
}

function normalizeUnitToken(value) {
  return fullWidthToAscii(value)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s.,，。()（）]/g, '');
}

export function extractMarkedAnswer(value, marker = 'A:') {
  const text = fullWidthToAscii(value);
  const markerLetter = String(marker).trim().charAt(0) || 'A';
  const pattern = new RegExp(`${markerLetter}\\s*[:：]`, 'gi');
  const matches = [...text.matchAll(pattern)];
  if (!matches.length) return null;
  const last = matches.at(-1);
  return text.slice(last.index + last[0].length).trim();
}

function parseNumericToken(token) {
  const value = String(token).trim();
  const mixed = value.match(/^([+-]?\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const fraction = Number(mixed[2]) / Number(mixed[3]);
    return whole < 0 ? whole - fraction : whole + fraction;
  }
  const fraction = value.match(/^([+-]?\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return Number(value.replace(/,/g, ''));
}

export function parseQuantity(value, { marker = 'A:', requireMarker = false } = {}) {
  const raw = fullWidthToAscii(value);
  const marked = extractMarkedAnswer(raw, marker);
  if (requireMarker && marked === null) {
    return { ok: false, issue: 'missing_final_answer_marker', raw };
  }
  const answer = marked ?? raw;
  const numberPattern = /[+-]?(?:\d[\d,]*\s+\d+\/\d+|\d+\/\d+|\d[\d,]*(?:\.\d+)?)/g;
  const matches = [...answer.matchAll(numberPattern)];
  if (!matches.length) return { ok: false, issue: 'number_not_found', raw, answer };

  const numberMatch = matches[0];
  const numeric = parseNumericToken(numberMatch[0]);
  if (!Number.isFinite(numeric)) return { ok: false, issue: 'invalid_number', raw, answer };

  const suffix = answer.slice(numberMatch.index + numberMatch[0].length).trim();
  const unitToken = suffix.match(/^[a-zA-Z$%°²0-9\u3400-\u9fff]+/)?.[0] ?? '';
  const definition = unitToken ? UNIT_LOOKUP.get(normalizeUnitToken(unitToken)) : null;

  return {
    ok: true,
    raw,
    answer,
    value: numeric,
    unit_token: unitToken,
    unit: definition?.canonical ?? (unitToken || null),
    dimension: definition?.dimension ?? null,
    factor: definition?.factor ?? null,
  };
}

function compareNumber(a, b, tolerance = 0) {
  return Math.abs(a - b) <= Math.max(tolerance, EPSILON);
}

export function compareQuantity(expected, observed, policy = {}) {
  const answerSource = expected.requires_final_marker === true
    ? (observed.raw ?? observed.final_answer ?? '')
    : (observed.final_answer ?? observed.raw ?? '');
  const parsed = parseQuantity(answerSource, {
    marker: policy.final_answer_marker ?? 'A:',
    requireMarker: expected.requires_final_marker === true,
  });
  if (!parsed.ok) {
    return { correct: false, numeric_correct: false, unit_correct: false, flags: [parsed.issue], parsed };
  }

  const expectedUnit = expected.unit ? UNIT_LOOKUP.get(normalizeUnitToken(expected.unit)) : null;
  if (expected.unit && !expectedUnit) {
    throw new Error(`未支援的標準答案單位：${expected.unit}`);
  }
  const numericTolerance = expected.tolerance ?? 0;
  let numericCorrect = false;
  let unitCorrect = true;
  const flags = [];

  if (expectedUnit) {
    // The numeric-answer component remains independently scoreable when the
    // student omits or writes a wrong unit. A compatible unit uses base-value
    // conversion; otherwise compare the written number in the expected unit.
    numericCorrect = compareNumber(parsed.value, Number(expected.value), numericTolerance);
    if (!parsed.unit_token) {
      unitCorrect = false;
      flags.push('missing_unit');
    } else if (!parsed.dimension) {
      unitCorrect = false;
      flags.push('unknown_unit');
    } else if (parsed.dimension !== expectedUnit.dimension) {
      unitCorrect = false;
      flags.push('unit_dimension_mismatch');
    } else {
      const actualBase = parsed.value * parsed.factor;
      const expectedBase = Number(expected.value) * expectedUnit.factor;
      numericCorrect = compareNumber(actualBase, expectedBase, numericTolerance * expectedUnit.factor);
      if (!numericCorrect) flags.push('wrong_value_after_unit_conversion');
    }
  } else {
    numericCorrect = compareNumber(parsed.value, Number(expected.value), numericTolerance);
    if (!numericCorrect) flags.push('wrong_value');
  }

  return {
    correct: numericCorrect && unitCorrect,
    numeric_correct: numericCorrect,
    unit_correct: unitCorrect,
    flags,
    parsed,
  };
}

function evaluateSemantic(expected, observed) {
  const concepts = new Set(observed.concepts ?? []);
  const text = normalizeText(observed.final_answer ?? observed.raw ?? '');
  const missing = [];

  for (const group of expected.concept_groups ?? []) {
    const aliases = group.alternatives ?? [];
    const matched = concepts.has(group.id) || aliases.some((alias) => text.includes(normalizeText(alias)));
    if (!matched) missing.push(group.id);
  }
  return {
    correct: missing.length === 0,
    flags: missing.map((id) => `missing_concept:${id}`),
    detail: { missing_concepts: missing },
  };
}

function categoriesById(categories = []) {
  const byId = new Map();
  const duplicates = [];
  for (const category of categories) {
    if (byId.has(category.id)) duplicates.push(category.id);
    else byId.set(category.id, category);
  }
  return { byId, duplicates };
}

function evaluatePercentageChart(expected, observed) {
  const expectedIndex = categoriesById(expected.categories);
  const actualIndex = categoriesById(observed.categories);
  const actual = actualIndex.byId;
  const flags = [
    ...expectedIndex.duplicates.map((id) => `duplicate_expected_category:${id}`),
    ...actualIndex.duplicates.map((id) => `duplicate_category:${id}`),
  ];
  const toleranceCells = expected.tolerance_cells ?? 0;
  const tolerancePercent = expected.tolerance_percent ?? 0;

  for (const category of expected.categories ?? []) {
    const seen = actual.get(category.id);
    if (!seen) {
      flags.push(`missing_category:${category.id}`);
      continue;
    }
    if (category.grid_cells !== undefined && !compareNumber(seen.grid_cells, category.grid_cells, toleranceCells)) {
      flags.push(`wrong_grid_cells:${category.id}`);
    }
    if (category.percent !== undefined && !compareNumber(seen.percent, category.percent, tolerancePercent)) {
      flags.push(`wrong_percent:${category.id}`);
    }
  }
  for (const id of actual.keys()) {
    if (!(expected.categories ?? []).some((category) => category.id === id)) flags.push(`extra_category:${id}`);
  }
  return { correct: flags.length === 0, flags };
}

function evaluatePieChart(expected, observed) {
  const expectedIndex = categoriesById(expected.categories);
  const actualIndex = categoriesById(observed.categories);
  const actual = actualIndex.byId;
  const flags = [
    ...expectedIndex.duplicates.map((id) => `duplicate_expected_category:${id}`),
    ...actualIndex.duplicates.map((id) => `duplicate_category:${id}`),
  ];
  const toleranceDegrees = expected.tolerance_degrees ?? 0;
  const tolerancePercent = expected.tolerance_percent ?? 0;

  for (const category of expected.categories ?? []) {
    const seen = actual.get(category.id);
    if (!seen) {
      flags.push(`missing_category:${category.id}`);
      continue;
    }
    if (category.percent !== undefined && !compareNumber(seen.percent, category.percent, tolerancePercent)) {
      flags.push(`wrong_percent:${category.id}`);
    }
    if (category.angle_degrees !== undefined && !compareNumber(seen.angle_degrees, category.angle_degrees, toleranceDegrees)) {
      flags.push(`wrong_angle:${category.id}`);
    }
  }
  for (const id of actual.keys()) {
    if (!(expected.categories ?? []).some((category) => category.id === id)) flags.push(`extra_category:${id}`);
  }
  return { correct: flags.length === 0, flags };
}

function evaluateExpected(expected, observed, policy) {
  switch (expected.mode) {
    case 'quantity':
      return compareQuantity(expected, observed, policy);
    case 'exact': {
      const actual = extractMarkedAnswer(observed.final_answer ?? observed.raw ?? '', policy.final_answer_marker) ?? observed.raw ?? '';
      const correct = normalizeText(actual) === normalizeText(expected.value);
      return { correct, flags: correct ? [] : ['exact_mismatch'] };
    }
    case 'acceptable': {
      const actual = normalizeText(extractMarkedAnswer(observed.final_answer ?? observed.raw ?? '', policy.final_answer_marker) ?? observed.raw ?? '');
      const correct = (expected.values ?? []).some((value) => normalizeText(value) === actual);
      return { correct, flags: correct ? [] : ['not_in_acceptable_set'] };
    }
    case 'semantic':
      return evaluateSemantic(expected, observed);
    case 'checkbox': {
      const correct = observed.state === expected.state;
      return { correct, flags: correct ? [] : ['checkbox_state_mismatch'] };
    }
    case 'selection_set': {
      const expectedSet = [...(expected.selected ?? [])].sort();
      const actualSet = [...(observed.selected ?? [])].sort();
      const correct = JSON.stringify(actualSet) === JSON.stringify(expectedSet);
      return { correct, flags: correct ? [] : ['selection_set_mismatch'] };
    }
    case 'matching': {
      const actual = observed.links ?? {};
      const wanted = expected.links ?? {};
      const actualKeys = Object.keys(actual);
      const wantedKeys = Object.keys(wanted);
      const correct = actualKeys.length === wantedKeys.length && wantedKeys.every(
        (key) => Object.hasOwn(actual, key) && actual[key] === wanted[key],
      );
      return { correct, flags: correct ? [] : ['matching_mismatch'] };
    }
    case 'percentage_chart':
      return evaluatePercentageChart(expected, observed);
    case 'pie_chart':
      return evaluatePieChart(expected, observed);
    default:
      throw new Error(`未實作 expected.mode=${expected.mode}`);
  }
}

export function evaluateResponse(expected, observed, policy = {}) {
  return evaluateExpected(expected, observed, policy);
}

function scoreWithRubric(evaluation, observed, rubric) {
  const components = rubric.components;
  if (!components) {
    return { earned: evaluation.correct ? rubric.points : 0, component_scores: null };
  }

  const componentTotal = Object.values(components).reduce((sum, value) => sum + value, 0);
  if (!compareNumber(componentTotal, rubric.points)) {
    throw new Error(`rubric component points=${componentTotal} 與 points=${rubric.points} 不一致`);
  }

  const scores = {};
  for (const [component, points] of Object.entries(components)) {
    let passed = false;
    if (component === 'formula') passed = observed.process?.formula_status === 'valid';
    else if (component === 'calculation') passed = observed.process?.calculation_status === 'valid';
    else if (component === 'final_answer') passed = evaluation.numeric_correct ?? evaluation.correct;
    else if (component === 'unit') passed = evaluation.unit_correct ?? evaluation.correct;
    else if (component === 'concept') passed = evaluation.correct;
    else if (component === 'visual') passed = evaluation.correct;
    else throw new Error(`未知 rubric component=${component}`);
    scores[component] = passed ? points : 0;
  }
  return {
    earned: Object.values(scores).reduce((sum, value) => sum + value, 0),
    component_scores: scores,
  };
}

export function evaluatePass4({ manifest, profile, pass1, pass2, pass3, pass4 }) {
  const positions = pass1.questions.flatMap((question) =>
    question.answer_positions.map((position) => ({ ...position, question_id: question.question_id })),
  );
  const threshold = profile.confidence_threshold ?? 0.9;
  const results = {};
  const flags = [];
  let earned = 0;

  for (const position of positions) {
    const posId = position.pos_id;
    const expected = pass2.answers[posId];
    const rubric = pass3.rubrics[posId];
    const observed = pass4.observations[posId];

    if (observed.status === 'needs_human' || observed.confidence < threshold) {
      const reason = observed.reason ?? (observed.confidence < threshold ? 'low_confidence' : 'needs_human');
      results[posId] = {
        verdict: 'needs_human',
        earned_points: 0,
        possible_points: rubric.points,
        flags: [reason],
      };
      flags.push({ pos_id: posId, reason });
      continue;
    }

    const evaluation = evaluateExpected(expected, observed, profile.policies ?? {});
    const scored = scoreWithRubric(evaluation, observed, rubric);
    const fullyCorrect = evaluation.correct && compareNumber(scored.earned, rubric.points);
    const resultFlags = [...(evaluation.flags ?? [])];
    for (const [component, componentScore] of Object.entries(scored.component_scores ?? {})) {
      if ((rubric.components?.[component] ?? 0) > 0 && componentScore === 0) {
        resultFlags.push(`component_failed:${component}`);
      }
    }
    earned += scored.earned;
    results[posId] = {
      verdict: fullyCorrect ? 'correct' : 'incorrect',
      earned_points: scored.earned,
      possible_points: rubric.points,
      component_scores: scored.component_scores,
      flags: resultFlags,
    };
    for (const reason of resultFlags) flags.push({ pos_id: posId, reason });
  }

  const total = pass3.total_points;
  const hasHuman = Object.values(results).some((result) => result.verdict === 'needs_human');
  return {
    schema_version: 'grade-pipeline-result-v1',
    assessment_id: manifest.assessment_id,
    grade: manifest.grade,
    subject: manifest.subject,
    mode: 'fixture',
    verdict: hasHuman ? 'needs_human' : (compareNumber(earned, total) ? 'correct' : 'incorrect'),
    score: { earned, total },
    positions: results,
    flags,
  };
}
