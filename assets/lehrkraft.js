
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

  function setView(view) {
    start.hidden = view !== 'start';
    form.hidden = view !== 'edit';
    overview.hidden = view !== 'talk';
  }

  function reset() {
    form.reset();
    summary.replaceChildren();
    status.textContent = '';
    if (dialog.open) dialog.close();
    setView('start');
  }

  function rowFor(input) {
    return [input.closest('label').querySelector('span').textContent, input.value.trim()];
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
    editTitle.focus();
  });

  document.querySelectorAll('[data-review-end]').forEach(button => {
    button.addEventListener('click', () => dialog.showModal());
  });
  dialog.querySelector('[data-review-cancel]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-review-clear]').addEventListener('click', () => {
    reset();
    status.textContent = 'Die Eingaben wurden geleert.';
    newButton.focus();
  });

  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', event => {
    if (event.persisted) reset();
  });
  reset();
})();
