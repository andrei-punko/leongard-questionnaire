/**
 * Подсчёт по методике Леонгарда:
 * совпадение ответа с ключом → +1 балл по шкале, затем × коэффициент.
 */

function scoreScaleRaw(answers, scale) {
  let raw = 0;
  for (const q of scale.yes) {
    if (answers[q] === true) raw += 1;
  }
  for (const q of scale.no) {
    if (answers[q] === false) raw += 1;
  }
  return raw;
}

function interpretScore(total) {
  if (total <= 12) {
    return { level: 'norm', label: 'Норма (слабо выражено)' };
  }
  if (total <= 18) {
    return { level: 'tendency', label: 'Тенденция к акцентуации' };
  }
  return { level: 'accent', label: 'Выраженная акцентуация' };
}

/**
 * @param {Record<number, boolean|undefined>} answers — id вопроса → true (да) / false (нет)
 * @returns {{ complete: boolean, missing: number[], scales: object[] }}
 */
function calculateScores(answers) {
  const missing = [];
  for (let i = 1; i <= 88; i += 1) {
    if (answers[i] !== true && answers[i] !== false) {
      missing.push(i);
    }
  }

  if (missing.length > 0) {
    return { complete: false, missing, scales: [] };
  }

  const scales = SCALES.map((scale) => {
    const raw = scoreScaleRaw(answers, scale);
    const total = raw * scale.coefficient;
    const interpretation = interpretScore(total);
    return {
      id: scale.id,
      name: scale.name,
      raw,
      coefficient: scale.coefficient,
      total,
      level: interpretation.level,
      levelLabel: interpretation.label,
    };
  });

  return { complete: true, missing: [], scales };
}

/** Проверка целостности данных: вопросы, ключ шкал и описания */
function validateKeyCoverage() {
  if (!Array.isArray(QUESTIONS) || !Array.isArray(SCALES)) {
    return { ok: false, reason: 'Данные вопросов или шкал не загружены' };
  }

  const expectedIds = new Set();
  for (let i = 1; i <= 88; i += 1) {
    expectedIds.add(i);
  }

  const questionIds = new Set();
  for (const question of QUESTIONS) {
    if (!question || !Number.isInteger(question.id)) {
      return { ok: false, reason: 'Некорректный id вопроса' };
    }
    if (questionIds.has(question.id)) {
      return { ok: false, reason: `Дубликат вопроса ${question.id}` };
    }
    if (!expectedIds.has(question.id)) {
      return { ok: false, reason: `Вопрос ${question.id} вне диапазона 1–88` };
    }
    questionIds.add(question.id);
  }
  if (questionIds.size !== 88) {
    return { ok: false, reason: `Найдено ${questionIds.size} из 88 вопросов` };
  }

  const covered = new Set();
  const scaleIds = new Set();
  for (const scale of SCALES) {
    if (!scale || !Number.isInteger(scale.id)) {
      return { ok: false, reason: 'Некорректный id шкалы' };
    }
    if (scaleIds.has(scale.id)) {
      return { ok: false, reason: `Дубликат шкалы ${scale.id}` };
    }
    scaleIds.add(scale.id);

    for (const field of ['yes', 'no']) {
      if (!Array.isArray(scale[field])) {
        return { ok: false, reason: `Шкала ${scale.id}: поле ${field} должно быть массивом` };
      }
      for (const q of scale[field]) {
        if (!Number.isInteger(q) || !expectedIds.has(q)) {
          return { ok: false, reason: `Шкала ${scale.id}: некорректный вопрос ${q}` };
        }
        if (covered.has(q)) {
          return { ok: false, reason: `Дубликат для вопроса ${q}` };
        }
        covered.add(q);
      }
    }
  }
  if (covered.size !== 88) {
    return { ok: false, reason: `Покрыто ${covered.size} из 88 вопросов` };
  }

  if (typeof ACCENTUATION_DESCRIPTIONS !== 'undefined') {
    const described = new Set();
    for (const item of ACCENTUATION_DESCRIPTIONS) {
      if (!item || !Number.isInteger(item.scaleId)) {
        return { ok: false, reason: 'Некорректная запись описания акцентуации' };
      }
      if (described.has(item.scaleId)) {
        return { ok: false, reason: `Дубликат описания для шкалы ${item.scaleId}` };
      }
      if (!scaleIds.has(item.scaleId)) {
        return { ok: false, reason: `Описание для неизвестной шкалы ${item.scaleId}` };
      }
      described.add(item.scaleId);
    }
    for (const id of scaleIds) {
      if (!described.has(id)) {
        return { ok: false, reason: `Нет описания для шкалы ${id}` };
      }
    }
  }

  return { ok: true };
}
