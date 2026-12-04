
(() => {
  'use strict';

  const fit = window.Fit;
  const header = document.querySelector('[data-fit-header]');
  if (!fit || !header) return;

  let storage;
  try { storage = window.localStorage; } catch { storage = null; }
  const store = fit.createStore(storage);
  const chapterId = document.body.dataset.fitChapter;
  const prefix = chapterId ? '../' : '';
  const chapterUrl = id => prefix + 'kapitel/' + id + '.html';
  const courseUrl = prefix + 'index.html#lernweg';
  const onHome = document.body.hasAttribute('data-fit-home');
  const statusLabels = {
    locked: 'Gesperrt', ready: 'Als Nächstes', started: 'In Arbeit', completed: 'Abgeschlossen'
  };
  const icons = {
    book: '<path d="M3 5.5C6.5 4 9 4.5 12 7c3-2.5 5.5-3 9-1.5v13c-3.5-1.5-6-1-9 1.5-3-2.5-5.5-3-9-1.5zM12 7v13"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    save: '<path d="M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM7 3v6h10V3M7 21v-7h10v7"/>',
    load: '<path d="M3 7V5a1 1 0 0 1 1-1h5l2 2h8a2 2 0 0 1 2 2v3M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3m-9-5v7m-3-3 3 3 3-3"/>',
    profile: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>'
  };
  const icon = type => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[type] + '</svg>';

  header.innerHTML = `
    <div class="fit-bar fit-width">
      <a class="fit-brand" href="${prefix}index.html" aria-label="FiT Startseite"><span class="fit-brand-icon">${icon('book')}</span><strong>FiT</strong></a>
      <nav class="fit-top-nav" aria-label="Hauptnavigation">
        <div class="fit-dropdown">
          <button type="button" class="fit-nav-toggle" aria-expanded="false" aria-controls="fit-nav-list">Lernpfad ${icon('chevron')}</button>
          <div class="fit-nav-list" id="fit-nav-list" hidden></div>
        </div>
      </nav>
      <div class="fit-tools">
        <button type="button" class="fit-icon-button" data-fit-save aria-label="Fortschritt speichern" title="Fortschritt speichern">${icon('save')}<span>Speichern</span></button>
        <button type="button" class="fit-icon-button" data-fit-load aria-label="Fortschritt laden" title="Fortschritt laden">${icon('load')}<span>Laden</span></button>
        <button type="button" class="fit-icon-button fit-profile" data-fit-profile>${icon('profile')}<span>Anmelden</span></button>
        <input type="file" accept=".json,application/json" hidden data-fit-file aria-label="FiT-Fortschrittsdatei">
      </div>
    </div>
    <p class="fit-flash fit-width" data-fit-flash role="status" hidden></p>
  `;

  const dropdown = header.querySelector('.fit-dropdown');
  const toggle = header.querySelector('.fit-nav-toggle');
  const menu = header.querySelector('.fit-nav-list');
  const profileButton = header.querySelector('[data-fit-profile]');
  const fileInput = header.querySelector('[data-fit-file]');
  const flash = header.querySelector('[data-fit-flash]');
  const lesson = document.querySelector('[data-fit-lesson]');
  const locked = document.querySelector('[data-fit-locked]');
  const chapterStatus = document.querySelector('[data-fit-chapter-status]');
  const course = document.querySelector('[data-fit-course]');
  const summary = document.querySelector('[data-fit-summary]');
  const form = document.querySelector('[data-fit-check]');
  const result = document.querySelector('[data-fit-result]');
  const nextLink = document.querySelector('[data-fit-next]');
  let renderedIdentity;
  let renderSignature;
  let flashTimer;
  let flashText = '';

  function announce(message) {
    clearTimeout(flashTimer);
    flashText = message;
    updateFlash();
    flashTimer = setTimeout(() => {
      flashText = '';
      updateFlash();
    }, 8500);
  }

  function updateFlash() {
    const warning = location.protocol === 'file:'
      ? 'Öffne FiT über eine Webadresse, damit der Fortschritt zwischen Kapitelseiten erhalten bleibt.'
      : store.durable ? '' : 'Der Browser speichert gerade nicht dauerhaft. Sichere deinen Stand über Speichern.';
    const content = [flashText, warning].filter(Boolean).join(' ');
    flash.hidden = !content;
    flash.textContent = content;
  }

  function menuOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
  }

  toggle.addEventListener('click', event => {
    if (event.detail > 0 && !menu.hidden && matchMedia('(hover: hover)').matches) {
      menu.querySelector('a')?.focus();
    } else {
      menuOpen(menu.hidden);
    }
  });
  toggle.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      menuOpen(true);
      menu.querySelector('a')?.focus();
    }
  });
  dropdown.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') menuOpen(true);
  });
  dropdown.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !menu.contains(document.activeElement)) menuOpen(false);
  });
  dropdown.addEventListener('focusout', event => {
    if (!dropdown.contains(event.relatedTarget) && !dropdown.matches(':hover')) menuOpen(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!dropdown.contains(event.target)) menuOpen(false);
  });
  dropdown.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      menuOpen(false);
      toggle.focus();
    }
  });

  function render(profile = store.profile) {
    const identity = fit.keyOf(profile);
    const signature = JSON.stringify(profile);
    updateFlash();
    if (signature === renderSignature) return;

    if (identity !== renderedIdentity) {
      form?.reset();
      if (result) result.textContent = '';
      form?.querySelectorAll('fieldset').forEach(field => {
        field.removeAttribute('data-result');
        field.querySelector('.fit-question-feedback').textContent = '';
      });
      if (nextLink) nextLink.hidden = true;
    }
    renderedIdentity = identity;
    renderSignature = signature;
    const current = fit.currentChapter(profile);
    const count = profile.completed.length;
    const accountLabel = profile.alias ? profile.alias + ' · ' + profile.schoolClass : 'Anmelden';
    profileButton.querySelector('span').textContent = accountLabel;
    profileButton.setAttribute('aria-label', profile.alias ? 'Profil ' + accountLabel + ' verwalten' : 'Anmelden');

    menu.innerHTML = `<a class="fit-nav-overview" href="${courseUrl}">Kapitelübersicht</a><ol>` +
      fit.chapters.map((chapter, i) => {
        const status = fit.chapterStatus(profile, chapter.id);
        const item = `<span class="fit-nav-number">${i + 1}</span><span>${chapter.title}</span><small>${statusLabels[status]}</small>`;
        return status === 'locked'
          ? `<li><span class="fit-nav-locked">${item}</span></li>`
          : `<li><a href="${chapterUrl(chapter.id)}"${chapterId === chapter.id ? ' aria-current="page"' : ''}>${item}</a></li>`;
      }).join('') + '</ol>';
    menu.querySelector('.fit-nav-overview').addEventListener('click', () => menuOpen(false));

    if (course) {
      course.innerHTML = fit.chapters.map((chapter, i) => {
        const status = fit.chapterStatus(profile, chapter.id);
        const stateIcon = status === 'completed' ? 'check' : status === 'locked' ? 'lock' : 'arrow';
        const content = `<div class="fit-card-top"><span class="fit-card-number">${String(i+1).padStart(2, '0')}</span><span class="fit-card-icon">${icon(stateIcon)}</span></div>
          <div><h3>${chapter.title}</h3><p>${chapter.teaser}</p></div>
          <div class="fit-card-bottom"><span class="fit-card-status">${statusLabels[status]}</span><span>${chapter.minutes} Min.</span></div>`;
        return `<li class="fit-card is-${status}">` + (status === 'locked'
          ? `<div class="fit-card-body" id="${chapter.id}">${content}</div>`
          : `<a class="fit-card-body" id="${chapter.id}" href="${chapterUrl(chapter.id)}"${chapter.id === current?.id ? ' aria-current="step"' : ''}>${content}</a>`) + '</li>';
      }).join('');
    }

    if (summary) {
      summary.innerHTML = `<div class="fit-progress-label"><strong>${count} von ${fit.chapters.length} abgeschlossen</strong><span>${Math.round(100 * count / fit.chapters.length)} %</span></div>
        <progress value="${count}" max="${fit.chapters.length}" aria-label="Abgeschlossene Kapitel"></progress>
        <p class="fit-progress-current">${current ? (profile.started === current.id ? "In Arbeit: " : "Als Nächstes: ") + current.short : "Lernpfad abgeschlossen"}</p>`;
    }

    for (const link of document.querySelectorAll('[data-fit-continue]')) {
      link.href = current ? chapterUrl(current.id) : courseUrl;
      link.textContent = current
        ? (profile.started === current.id ? 'Kapitel fortsetzen' : count ? 'Nächstes Kapitel öffnen' : 'Erstes Kapitel starten')
        : 'Alle Kapitel ansehen';
    }

    if (chapterId) {
      const status = fit.chapterStatus(profile, chapterId);
      lesson.hidden = status === 'locked';
      locked.hidden = status !== 'locked';
      if (status === 'locked') {
        locked.querySelector('[data-fit-lock-info]').textContent = '„' + current.title + '“ ist dein nächstes Kapitel. Danach geht es der Reihe nach weiter.';
      }
      chapterStatus.textContent = statusLabels[status];
      if (status === 'completed') showChapterNext();
    }

    followHomeAnchor();
  }

  function followHomeAnchor() {
    if (!onHome || !location.hash || location.hash === '#lernweg') return;
    const anchor = location.hash.slice(1);
    if (anchor === 'koerperliste' || anchor === 'team') {
      location.replace('lernen.html#' + anchor);
      return;
    }
    const destination = anchor === 'weg' ? document.querySelector('#lernweg') : document.getElementById(anchor);
    if (destination) destination.scrollIntoView();
  }

  function syncChapter() {
    const profile = store.profile;
    if (chapterId && fit.chapterStatus(profile, chapterId) === 'ready') store.start(chapterId);
    render();
  }

  function showChapterNext() {
    const next = fit.chapters[fit.chapters.findIndex(chapter => chapter.id === chapterId) + 1];
    nextLink.href = next ? chapterUrl(next.id) : courseUrl;
    nextLink.textContent = next ? 'Weiter: ' + next.short : 'Zur Kapitelübersicht';
    nextLink.hidden = false;
  }

  form?.addEventListener('submit', event => {
    event.preventDefault();
    const profile = store.profile;
    if (fit.chapterStatus(profile, chapterId) === 'locked') {
      render(profile);
      return;
    }
    const fields = [...form.querySelectorAll('fieldset')];
    const answers = fields.map(field => field.querySelector('input:checked')?.value);
    const complete = fields.every((_, index) => answers[index] !== undefined);
    let correct = 0;
    for (const [index, field] of fields.entries()) {
      const answer = answers[index];
      const right = answer === field.dataset.answer;
      const feedback = field.querySelector('.fit-question-feedback');
      if (right) correct++;
      field.dataset.result = answer === undefined ? 'empty' : right ? 'correct' : 'retry';
      feedback.textContent = answer === undefined
        ? 'Wähle eine Antwort.'
        : right ? 'Richtig. ' + field.dataset.feedback
          : 'Schau das Beispiel noch einmal an. ' + field.dataset.feedback;
    }
    if (!complete) result.textContent = 'Beantworte noch alle offenen Fragen.';
    else if (correct !== fields.length) result.textContent = correct + ' von ' + fields.length + ' richtig. Lies die Hinweise und versuche es erneut.';
    else if (!form.elements.geuebt.checked) result.textContent = 'Alle Antworten sind richtig. Halte jetzt dein Ergebnis aus der Übung fest und bestätige den Transfer oben.';
    else {
      store.complete(chapterId);
      result.textContent = 'Bestanden. Alle Antworten sind richtig.';
      showChapterNext();
      render();
    }
    result.focus();
  });

  const dialog = document.createElement('dialog');
  dialog.className = 'fit-profile-dialog';
  dialog.setAttribute('aria-labelledby', 'fit-profile-title');
  dialog.innerHTML = `
    <form class="fit-profile-form">
      <button class="fit-close" type="button" aria-label="Schließen">×</button>
      <h2 id="fit-profile-title">Dein FiT-Profil</h2>
      <p>Mit Kürzel und Klasse findest du deinen Fortschritt in diesem Browser wieder. Nutze ein Kürzel ohne deinen vollständigen Namen.</p>
      <label>Kürzel<input name="alias" maxlength="16" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. JS" required></label>
      <label>Klasse<input name="schoolClass" maxlength="20" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. 2BfW1" required></label>
      <p data-fit-profile-error role="status"></p>
      <div class="fit-dialog-actions">
        <button class="fit-primary" type="submit">Profil öffnen</button>
        <button class="fit-secondary" type="button" data-fit-sign-out>Als Gast weiter</button>
      </div>
      <p class="fit-small">FiT speichert Kürzel, Klasse und Kapitelstand lokal. Deine Antworten und Notizen bleiben bei dir.</p>
    </form>`;
  document.body.append(dialog);
  const profileForm = dialog.querySelector('form');
  const profileError = dialog.querySelector('[data-fit-profile-error]');
  profileButton.addEventListener('click', () => {
    const profile = store.profile;
    profileForm.elements.alias.value = profile.alias;
    profileForm.elements.schoolClass.value = profile.schoolClass;
    dialog.querySelector('[data-fit-sign-out]').hidden = !profile.alias;
    profileError.textContent = '';
    dialog.showModal();
    profileForm.elements.alias.focus();
  });
  dialog.querySelector('.fit-close').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-fit-sign-out]').addEventListener('click', () => {
    store.signOut();
    dialog.close();
    syncChapter();
    announce('Gastprofil geöffnet.');
  });
  profileForm.addEventListener('submit', event => {
    event.preventDefault();
    const status = store.signIn(profileForm.elements.alias.value, profileForm.elements.schoolClass.value);
    if (status !== 'ok') {
      profileError.textContent = status === 'invalid'
        ? 'Verwende je 1 bis 16 Buchstaben, Ziffern, Punkte, Binde- oder Unterstriche.'
        : 'In diesem Browser sind bereits zu viele FiT-Profile gespeichert.';
      return;
    }
    dialog.close();
    syncChapter();
    announce('Profil geöffnet.');
  });

  header.querySelector('[data-fit-save]').addEventListener('click', () => {
    const blob = new Blob([fit.exportProgress(store.profile)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'fit-lernfortschritt.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('Fortschrittsdatei zum Speichern bereitgestellt.');
  });

  header.querySelector('[data-fit-load]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    fileInput.value = '';
    if (!file) return;
    if (file.size > fit.maxFileSize) {
      announce('Diese Datei ist zu groß für einen FiT-Fortschrittsstand.');
      return;
    }
    try {
      const status = store.restore(await file.text());
      if (status === 'ok') syncChapter();
      announce({
        ok: 'Fortschritt geladen. Bereits erreichte Kapitel bleiben erhalten.',
        different: 'Die Datei gehört zu einem anderen FiT-Profil. Öffne zuerst das passende Profil.',
        invalid: 'Diese Datei enthält keinen gültigen FiT-Fortschrittsstand.',
        full: 'In diesem Browser sind bereits zu viele FiT-Profile gespeichert.'
      }[status]);
    } catch {
      announce('Die Fortschrittsdatei konnte nicht gelesen werden.');
    }
  });

  window.addEventListener('storage', event => {
    if (event.key === fit.storageKey || event.key === null) syncChapter();
  });
  window.addEventListener('hashchange', followHomeAnchor);
  window.addEventListener('pageshow', syncChapter);
  syncChapter();
})();
