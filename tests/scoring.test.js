const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const jsDir = path.join(__dirname, '..', 'js');

function loadQuestionnaire() {
  const context = vm.createContext({});
  for (const file of ['data.js', 'descriptions.js', 'scoring.js']) {
    const code = fs.readFileSync(path.join(jsDir, file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }

  return vm.runInContext(
    `({
      QUESTIONS,
      SCALES,
      ACCENTUATION_DESCRIPTIONS,
      calculateScores,
      interpretScore,
      scoreScaleRaw,
      validateKeyCoverage,
    })`,
    context
  );
}

test('questionnaire data is complete and consistent', () => {
  const data = loadQuestionnaire();

  assert.equal(data.QUESTIONS.length, 88);
  assert.deepEqual(
    Array.from(data.QUESTIONS, (question) => question.id),
    Array.from({ length: 88 }, (_, index) => index + 1)
  );

  assert.equal(data.SCALES.length, 10);
  for (const scale of data.SCALES) {
    const maxScore = (scale.yes.length + scale.no.length) * scale.coefficient;
    assert.equal(maxScore, 24, `scale ${scale.id} max score`);
  }

  assert.equal(data.validateKeyCoverage().ok, true);
});

test('every scale has a matching description', () => {
  const data = loadQuestionnaire();
  const descriptions = new Map(
    data.ACCENTUATION_DESCRIPTIONS.map((item) => [item.scaleId, item])
  );

  assert.equal(descriptions.size, data.SCALES.length);
  for (const scale of data.SCALES) {
    const description = descriptions.get(scale.id);
    assert.ok(description, `missing description for scale ${scale.id}`);
    assert.equal(description.name, scale.name);
  }
});

test('interpretScore uses correct level boundaries', () => {
  const { interpretScore } = loadQuestionnaire();
  const cases = [
    [0, 'norm'],
    [12, 'norm'],
    [13, 'tendency'],
    [18, 'tendency'],
    [19, 'accent'],
    [24, 'accent'],
  ];

  for (const [score, level] of cases) {
    assert.equal(interpretScore(score).level, level, `score ${score}`);
  }
});

test('calculateScores reports missing answers', () => {
  const { calculateScores } = loadQuestionnaire();
  const result = calculateScores({ 1: true, 3: false });

  assert.equal(result.complete, false);
  assert.equal(result.scales.length, 0);
  assert.equal(result.missing.length, 86);
  assert.ok(!result.missing.includes(1));
  assert.ok(!result.missing.includes(3));
  assert.ok(result.missing.includes(2));
});

test('calculateScores totals all-yes and all-no answers', () => {
  const { QUESTIONS, calculateScores } = loadQuestionnaire();
  const yesAnswers = Object.fromEntries(QUESTIONS.map((question) => [question.id, true]));
  const noAnswers = Object.fromEntries(QUESTIONS.map((question) => [question.id, false]));

  const yesTotals = Object.fromEntries(
    calculateScores(yesAnswers).scales.map((scale) => [scale.id, scale.total])
  );
  const noTotals = Object.fromEntries(
    calculateScores(noAnswers).scales.map((scale) => [scale.id, scale.total])
  );

  assert.deepEqual(yesTotals, {
    1: 24,
    2: 18,
    3: 21,
    4: 22,
    5: 21,
    6: 24,
    7: 22,
    8: 24,
    9: 15,
    10: 24,
  });
  assert.deepEqual(noTotals, {
    1: 0,
    2: 6,
    3: 3,
    4: 2,
    5: 3,
    6: 0,
    7: 2,
    8: 0,
    9: 9,
    10: 0,
  });
});

test('validateKeyCoverage rejects broken questionnaire data', async (t) => {
  await t.test('missing question', () => {
    const data = loadQuestionnaire();
    data.QUESTIONS.pop();
    assert.equal(data.validateKeyCoverage().ok, false);
  });

  await t.test('duplicate question id', () => {
    const data = loadQuestionnaire();
    data.QUESTIONS[1].id = 1;
    assert.equal(data.validateKeyCoverage().ok, false);
  });

  await t.test('question outside 1-88', () => {
    const data = loadQuestionnaire();
    data.QUESTIONS[0].id = 99;
    assert.equal(data.validateKeyCoverage().ok, false);
  });

  await t.test('duplicate key entry', () => {
    const data = loadQuestionnaire();
    data.SCALES[0].yes.push(1);
    assert.equal(data.validateKeyCoverage().ok, false);
  });

  await t.test('missing key coverage', () => {
    const data = loadQuestionnaire();
    data.SCALES[6].yes.pop();
    assert.equal(data.validateKeyCoverage().ok, false);
  });

  await t.test('missing description', () => {
    const data = loadQuestionnaire();
    data.ACCENTUATION_DESCRIPTIONS.pop();
    assert.equal(data.validateKeyCoverage().ok, false);
  });
});
