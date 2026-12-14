
(() => {
  'use strict';

  const start = document.querySelector('[data-review-start]');
  const form = document.querySelector('[data-review-form]');
  const overview = document.querySelector('[data-review-overview]');
  const summary = document.querySelector('[data-review-summary]');
  const status = document.querySelector('[data-review-status]');
  const dialog = document.querySelector('[data-review-dialog]');
  const newButton = start.querySelector('button');
  const editTitle = form.querySelector('[data-review-edit-title]');
  const groups = [...form.querySelectorAll('.fit-review-group')];
  const noteFields = [...form.querySelectorAll('[data-review-note]')];
  let editPosition = editTitle;

  const pupil = new URLSearchParams(location.search).has('selbst');
  const selfView = document.querySelector('[data-self]');
  const compare = overview.querySelector('[data-compare]');
  const ready = selfView.querySelector('[data-ready]');
  const count = selfView.querySelector('[data-count]');
  const ratings = [...form.querySelectorAll('[data-review-rating]')];
  const answers = new Map();
  const statements = [
    'Ich bleibe bei der Aufgabe.',
    'Ich strenge mich auch an, wenn es schwierig wird.',
    'Ich frage nach, wenn ich etwas nicht verstehe.',
    'Ich fange von selbst an.',
    'Ich komme pünktlich.',
    'Ich habe mein Material dabei und gehe sorgfältig damit um.',
    'Ich nehme Hilfe an und nutze sie.',
    'Ich setze mir eigene Ziele.',
    'Ich bringe Aufgaben zu Ende.'
  ];

  function progress() {
    const done = [...answers.values()].filter(input => input.value).length;
    count.textContent = done + ' von ' + answers.size + ' beantwortet';
    ready.disabled = done !== answers.size;
  }

  if (pupil) {
    document.title = 'Meine Selbsteinschätzung · FiT';
    document.querySelector('.fit-kicker').textContent = 'Mein Lerngespräch';
    document.querySelector('h1').textContent = 'Meine Selbsteinschätzung';
    document.querySelector('h1 + p').textContent = 'Denk an die letzten Wochen in FiT. Was gelingt dir schon? Überlege dir ein Beispiel aus deinem Portfolio für das Gespräch.';
    document.querySelector('.fit-review-note').textContent = 'Lass diesen Tab bis zum Gespräch offen. Beim Neuladen oder Verlassen gehen die Antworten verloren. Es wird nichts verschickt. Deine Lehrkraft legt die Note fest.';
    for (const group of groups) {
      const copy = group.cloneNode(true);
      for (const input of copy.querySelectorAll('select')) {
        const index = answers.size;
        input.previousElementSibling.textContent = statements[index];
        input.replaceChildren(new Option('Auswählen', ''), ...['Fast immer', 'Manchmal', 'Selten oder nie', 'Kann ich noch nicht einschätzen'].map(text => new Option(text)));
        answers.set(ratings[index], input);
        const hint = document.createElement('small');
        ratings[index].previousElementSibling.append(document.createElement('br'), hint);
      }
      selfView.querySelector('.fit-review-groups').append(copy);
    }
    selfView.addEventListener('change', progress);
    ready.addEventListener('click', () => {
      summary.replaceChildren();
      for (const group of groups) {
        appendSummary(group.querySelector('legend').textContent,
          [...group.querySelectorAll('select')].map(input => rowFor(answers.get(input))));
      }
      compare.hidden = false;
      overview.querySelector('h2').textContent = 'Meine Antworten – zeige diese Seite deiner Lehrkraft';
      setView('talk');
      overview.querySelector('h2').focus();
    });
    compare.addEventListener('click', () => {
      compare.hidden = true;
      for (const [rating, answer] of answers) {
        rating.closest('label').querySelector('small').textContent = 'Meine Einschätzung · ' + answer.value;
      }
      overview.querySelector('h2').textContent = 'Gemeinsam besprechen';
      editTitle.textContent = 'Einschätzung der Lehrkraft';
      newButton.click();
    });
  }

  function setView(view) {
    selfView.hidden = view !== 'self';
    start.hidden = view !== 'start';
    form.hidden = view !== 'edit';
    overview.hidden = view !== 'talk';
  }

  function reset() {
    editPosition = editTitle;
    form.reset();
    summary.replaceChildren();
    status.textContent = '';
    if (dialog.open) dialog.close();
    compare.hidden = true;
    for (const [rating, input] of answers) {
      input.value = '';
      rating.closest('label').querySelector('small').textContent = '';
    }
    if (pupil) progress();
    setView(pupil ? 'self' : 'start');
  }

  function rowFor(input) {
    const label = input.closest('label').querySelector('span').firstChild.textContent;
    if (answers.has(input)) return [label, 'Ich · ' + answers.get(input).value + '\nLehrkraft · ' + (input.value || 'Noch offen')];
    return [label, input.value.trim()];
  }

  function appendSummary(title, entries) {
    const rows = entries.filter(([, value]) => value);
    if (!rows.length) return;
    const section = document.createElement('section');
    section.className = 'fit-review-summary-part';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const list = document.createElement('dl');
    for (const [label, value] of rows) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = label;
      detail.textContent = value;
      list.append(term, detail);
    }
    section.append(heading, list);
    summary.append(section);
  }

  newButton.addEventListener('click', () => {
    status.textContent = '';
    setView('edit');
    editTitle.focus();
  });

  function rememberEditPosition(event) {
    if (event.target.matches('select, textarea, #review-criteria, #review-grade-title')) {
      editPosition = event.target;
    }
  }

  form.addEventListener('focus', rememberEditPosition, true);
  form.addEventListener('input', rememberEditPosition);

  form.addEventListener('submit', event => {
    event.preventDefault();
    summary.replaceChildren();
    for (const group of groups) {
      appendSummary(group.querySelector('legend').textContent,
        [...group.querySelectorAll('[data-review-rating]')].map(rowFor));
    }
    appendSummary('Portfolio und Gespräch', noteFields.slice(0, 3).map(rowFor));
    appendSummary('Note für die Arbeitsleistung', noteFields.slice(3).map(rowFor));
    if (!summary.children.length) summary.textContent = 'Für dieses Gespräch wurde noch nichts eingetragen.';
    setView('talk');
    overview.querySelector('h2').focus();
  });

  overview.querySelector('[data-review-edit]').addEventListener('click', () => {
    setView('edit');
    if (!compare.hidden) {
      setView('self');
      selfView.querySelector('select').focus();
    } else editPosition.focus();
  });

  document.querySelectorAll('[data-review-end]').forEach(button => {
    button.addEventListener('click', () => dialog.showModal());
  });
  dialog.querySelector('[data-review-cancel]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-review-clear]').addEventListener('click', () => {
    reset();
    status.textContent = 'Die Eingaben wurden geleert.';
    (pupil ? selfView.querySelector('select') : newButton).focus();
  });

  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', event => {
    if (event.persisted) reset();
  });
  reset();
})();
