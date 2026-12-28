/*
 * Скрипты подключаются как обычные файлы (без ES-модулей), чтобы опросник
 * работал при открытии index.html через file://. Поэтому данные и функции
 * из data.js, descriptions.js и scoring.js доступны в глобальной области.
 */
(function initLeonhardQuestionnaire() {
  const form = document.getElementById('questionnaire');
  const questionsList = document.getElementById('questions-list');
  const resultsSection = document.getElementById('results');
  const resultsTitle = document.getElementById('results-title');
  const resultsBody = document.getElementById('results-body');
  const accentuationsBody = document.getElementById('accentuations-body');
  const validationMessage = document.getElementById('validation-message');
  const resetBtn = document.getElementById('reset-btn');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const keyCheck = validateKeyCoverage();
  const questionnaireReady = keyCheck.ok;

  function getScrollBehavior() {
    return reducedMotionQuery.matches ? 'auto' : 'smooth';
  }

  function renderQuestions() {
    const fragment = document.createDocumentFragment();
    for (const q of QUESTIONS) {
      const item = document.createElement('fieldset');
      item.className = 'question-item';
      item.dataset.questionId = String(q.id);
      item.id = `question-${q.id}`;

      const legend = document.createElement('legend');
      legend.className = 'question-text';
      legend.innerHTML = `<span class="question-num">${q.id}.</span> ${escapeHtml(q.text)}`;

      const options = document.createElement('div');
      options.className = 'question-options';

      options.appendChild(createRadio(q.id, 'yes', 'Да'));
      options.appendChild(createRadio(q.id, 'no', 'Нет'));

      item.appendChild(legend);
      item.appendChild(options);
      fragment.appendChild(item);
    }
    questionsList.appendChild(fragment);
  }

  function createRadio(questionId, value, label) {
    const id = `q${questionId}-${value}`;
    const wrapper = document.createElement('label');
    wrapper.className = 'option-label';
    wrapper.htmlFor = id;

    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `q${questionId}`;
    input.id = id;
    input.value = value;
    input.required = true;

    wrapper.appendChild(input);
    wrapper.appendChild(document.createTextNode(label));
    return wrapper;
  }

  /**
   * Экранирует спецсимволы для вставки в HTML-разметку, включая атрибуты.
   * HTML собирается вручную только из доверенной разметки и экранированных данных.
   */
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function collectAnswers() {
    /** @type {Record<number, boolean|undefined>} */
    const answers = {};
    for (const q of QUESTIONS) {
      const selected = form.querySelector(`input[name="q${q.id}"]:checked`);
      if (!selected) {
        answers[q.id] = undefined;
      } else {
        answers[q.id] = selected.value === 'yes';
      }
    }
    return answers;
  }

  function clearHighlights() {
    validationMessage.hidden = true;
    validationMessage.textContent = '';
    questionsList.querySelectorAll('.question-item.unanswered').forEach((el) => {
      el.classList.remove('unanswered');
    });
  }

  function highlightMissing(missing) {
    for (const id of missing) {
      const el = document.getElementById(`question-${id}`);
      if (el) el.classList.add('unanswered');
    }
    const list = missing.slice(0, 15).join(', ');
    const suffix = missing.length > 15 ? ` и ещё ${missing.length - 15}` : '';
    validationMessage.textContent = `Ответьте на все вопросы. Не заполнены: ${list}${suffix}.`;
    validationMessage.hidden = false;
    const first = document.getElementById(`question-${missing[0]}`);
    if (first) {
      first.scrollIntoView({ behavior: getScrollBehavior(), block: 'center' });
      const firstRadio = first.querySelector('input[type="radio"]');
      if (firstRadio) {
        firstRadio.focus({ preventScroll: true });
      }
    }
  }

  function renderAccentuationsTable(scales) {
    const scoreById = Object.fromEntries(scales.map((s) => [s.id, s]));
    accentuationsBody.innerHTML = '';

    for (const item of ACCENTUATION_DESCRIPTIONS) {
      const score = scoreById[item.scaleId];
      const tr = document.createElement('tr');
      if (score) {
        tr.className = `accent-row level-${score.level}`;
      }

      const descriptionParts = [];
      if (item.brief) {
        descriptionParts.push(`<p class="accent-brief">${escapeHtml(item.brief)}</p>`);
      }
      if (item.description && item.description !== item.brief) {
        descriptionParts.push(`<p class="accent-detail">${escapeHtml(item.description)}</p>`);
      }

      tr.innerHTML = `
        <td class="accent-num">${item.scaleId}</td>
        <td class="accent-name">${escapeHtml(item.name)}</td>
        <td class="accent-score">${score ? score.total : '—'}</td>
        <td class="accent-description">${descriptionParts.join('')}</td>
      `;
      accentuationsBody.appendChild(tr);
    }
  }

  function clearResults() {
    resultsSection.hidden = true;
    resultsBody.innerHTML = '';
    accentuationsBody.innerHTML = '';
  }

  function renderResults(scales) {
    resultsBody.innerHTML = '';
    for (const row of scales) {
      const tr = document.createElement('tr');
      tr.className = `level-${row.level}`;
      tr.innerHTML = `
        <td>${row.id}</td>
        <td>${escapeHtml(row.name)}</td>
        <td>${row.total}</td>
        <td>${escapeHtml(row.levelLabel)}</td>
      `;
      resultsBody.appendChild(tr);
    }
    renderAccentuationsTable(scales);
    resultsSection.hidden = false;
    resultsSection.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
    resultsTitle.focus({ preventScroll: true });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!questionnaireReady) return;
    clearHighlights();
    const answers = collectAnswers();
    const result = calculateScores(answers);
    if (!result.complete) {
      highlightMissing(result.missing);
      return;
    }
    renderResults(result.scales);
  });

  form.addEventListener('change', (event) => {
    if (!resultsSection.hidden) {
      clearResults();
    }

    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'radio') {
      const item = target.closest('.question-item.unanswered');
      if (item) {
        item.classList.remove('unanswered');
      }
      if (!questionsList.querySelector('.question-item.unanswered')) {
        validationMessage.hidden = true;
        validationMessage.textContent = '';
      }
    }
  });

  resetBtn.addEventListener('click', () => {
    form.reset();
    clearHighlights();
    clearResults();
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  });

  if (!questionnaireReady) {
    console.error('Ошибка ключа опросника:', keyCheck.reason);
    validationMessage.textContent = `Не удалось проверить данные опросника: ${keyCheck.reason}. Результаты недоступны.`;
    validationMessage.hidden = false;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
  }

  renderQuestions();
})();
