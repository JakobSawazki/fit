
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
    const exportBox = overview.querySelector('[data-self-export]');
    exportBox.hidden = false;
    exportBox.querySelector('button').addEventListener('click', () => {
      if (ready.disabled) return;
      const sections = groups.map(group => ({
        title: group.querySelector('legend').textContent,
        rows: [...group.querySelectorAll('[data-review-rating]')].map(input => rowFor(answers.get(input)))
      }));
      const today = new Date();
      const date = today.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(selfAssessmentPdf(sections, date));
      link.download = 'FiT-Selbsteinschaetzung-' + date.split('.').reverse().join('-') + '.pdf';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    });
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
        input.replaceChildren(new Option('Auswählen', ''), ...['Fast immer', 'Manchmal', 'Selten oder nie'].map(text => new Option(text)), new Option('Noch unsicher', 'Kann ich noch nicht einschätzen'));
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

  // Single A4 page. Fixed German labels use WinAnsi hex strings so all PDF offsets count ASCII bytes.
  function selfAssessmentPdf(sections, date) {
    const green = '0.06 0.29 0.23';
    const ink = '0.09 0.19 0.16';
    const ops = [];
    function rect(x, top, w, h, color) {
      ops.push(`${color} rg ${x} ${842 - top - h} ${w} ${h} re f`);
    }
    function text(x, top, size, value, bold = false, color = ink) {
      const hex = Array.from(value, c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
      ops.push(`${color} rg BT /${bold ? 'B' : 'R'} ${size} Tf ${x} ${842 - top} Td <${hex}> Tj ET`);
    }
    rect(0, 0, 595, 113, green);
    text(36, 39, 13, 'FiT   /   MEIN LERNGESPRÄCH', true, '0.74 0.94 0.82');
    text(488, 39, 12, date, false, '1 1 1');
    text(36, 83, 27, 'Meine Selbsteinschätzung', true, '1 1 1');
    let y = 132;
    for (const section of sections) {
      rect(36, y, 523, 31, '0.87 0.94 0.90');
      text(46, y + 21, 14, section.title, true, green);
      y += 31;
      for (const [statement, answer] of section.rows) {
        text(46, y + 20, 12, statement);
        text(46, y + 38, 12, answer, true, green);
        rect(36, y + 49, 523, 0.5, '0.78 0.85 0.81');
        y += 50;
      }
      y += 15;
    }
    text(36, 754, 13, 'Für das Gespräch', true, green);
    text(36, 775, 12, 'Welches Beispiel aus meinem Portfolio zeigt, was mir schon gut gelingt?');
    rect(36, 805, 523, 0.6, '0.65 0.76 0.70');
    const stream = ops.join('\n') + '\n';
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
      ...['Helvetica', 'Helvetica-Bold'].map(font => `<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`),
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = ['0000000000 65535 f '];
    objects.forEach((obj, index) => {
      offsets.push(String(pdf.length).padStart(10, '0') + ' 00000 n ');
      pdf += `${index + 1} 0 obj\n${obj}\nendobj\n`;
    });
    const startXref = pdf.length;
    pdf += `xref\n0 ${offsets.length}\n${offsets.join('\n')}\ntrailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
    return new Blob([pdf], { type: 'application/pdf' });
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
