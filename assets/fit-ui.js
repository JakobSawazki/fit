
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
    clipboard: '<rect x="8" y="2" width="8" height="5" rx="2"/><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 14l3 3 5-6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    save: '<path d="M4 3h12.5L21 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M7 3v6h10V3.5M14 5v2M6.5 21v-8h11v8M9 16h6"/>',
    load: '<path d="M3 19V6a2 2 0 0 1 2-2h4l2.5 2.5H18a2 2 0 0 1 2 2V10M3 19l3-9h16l-3 9a1.5 1.5 0 0 1-1.4 1H4a1 1 0 0 1-1-1Z"/>',
    notebook: '<rect x="6" y="3" width="14" height="18" rx="2"/><path d="M4 7h4m-4 5h4m-4 5h4m4-8h4m-4 4h4"/>',
    profile: '<circle cx="12" cy="8" r="3.3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>'
  };
  const icon = type => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + icons[type] + '</svg>';

  const brand = header.querySelector('.fit-brand');
  header.innerHTML = `
    <div class="fit-bar fit-width">
      <nav class="fit-top-nav" aria-label="Hauptnavigation">
        <div class="fit-dropdown">
          <button type="button" class="fit-nav-toggle" aria-expanded="false" aria-controls="fit-nav-list">Lernpfad ${icon('chevron')}</button>
          <div class="fit-nav-list" id="fit-nav-list" hidden></div>
        </div>
      </nav>
      <a class="fit-secondary fit-self-link" href="${prefix}lehrkraft.html?selbst" aria-label="Meine Selbsteinschätzung" title="Meine Selbsteinschätzung">${icon('clipboard')}<span>Selbsteinschätzung</span></a>
      <div class="fit-tools">
        <button type="button" class="fit-icon-button" data-fit-save aria-label="Fortschritt speichern" title="Fortschritt speichern">${icon('save')}<span>Speichern</span></button>
        <button type="button" class="fit-icon-button" data-fit-load aria-label="Fortschritt laden" title="Fortschritt laden">${icon('load')}<span>Laden</span></button>
        <div class="fit-theme-slot" data-fit-theme-slot></div>
        <button type="button" class="fit-icon-button fit-theme-toggle fit-notebook-button" data-fit-notebook aria-label="Notizbuch" title="Notizbuch" aria-haspopup="dialog">${icon('notebook')}</button>
        <button type="button" class="fit-icon-button fit-profile" data-fit-profile aria-haspopup="dialog">${icon('profile')}<span>Profil</span></button>
        <input type="file" accept=".json,application/json" hidden data-fit-file aria-label="FiT-Fortschrittsdatei">
      </div>
    </div>
    <p class="fit-flash fit-width" data-fit-flash role="status" hidden></p>
  `;

  if (brand) header.querySelector('.fit-bar').prepend(brand);

  const dropdown = header.querySelector('.fit-dropdown');
  const toggle = header.querySelector('.fit-nav-toggle');
  const menu = header.querySelector('.fit-nav-list');
  const profileButton = header.querySelector('[data-fit-profile]');
  const fileInput = header.querySelector('[data-fit-file]');
  const flash = header.querySelector('[data-fit-flash]');
  const course = document.querySelector('[data-fit-course]');
  const summary = document.querySelector('[data-fit-summary]');
  const resumeHint = document.querySelector('[data-fit-resume-hint]');
  const profileContext = document.querySelector('[data-fit-profile-context]');
  let menuMode = null;
  const chapterPage = chapterId
    ? window.FitChapter.create({ fit, store, storage, chapterId, courseUrl, chapterUrl, onProgress: render })
    : null;
  const marker = chapterId
    ? window.FitMarker.create(document.querySelector('[data-fit-lesson]'), storage, chapterId)
    : null;
  const notebook = window.FitNotebook.create(header.querySelector('[data-fit-notebook]'), storage, store, fit, chapterId);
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

  function setMenu(mode) {
    menuMode = mode;
    toggle.setAttribute('aria-expanded', String(Boolean(mode)));
    menu.hidden = !mode;
  }

  toggle.addEventListener('click', () => setMenu(menuMode === 'manual' ? null : 'manual'));
  toggle.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setMenu('manual');
      menu.querySelector('a')?.focus();
    }
  });
  dropdown.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && menuMode === null) setMenu('hover');
  });
  dropdown.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && menuMode === 'hover' && !menu.contains(document.activeElement)) {
      setMenu(null);
    }
  });
  dropdown.addEventListener('focusout', event => {
    if (!dropdown.contains(event.relatedTarget) && !dropdown.matches(':hover')) setMenu(null);
  });
  document.addEventListener('pointerdown', event => {
    if (!dropdown.contains(event.target)) setMenu(null);
  });
  dropdown.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuMode) {
      event.preventDefault();
      setMenu(null);
      toggle.focus();
    }
  });

  function render(profile = store.profile) {
    const signature = JSON.stringify(profile);
    updateFlash();
    if (signature === renderSignature) return;

    renderSignature = signature;
    const current = fit.currentChapter(profile);
    const count = profile.completed.length;
    const isResuming = current && profile.started === current.id;
    const step = fit.blockSteps[profile.blocks];
    const continueUrl = current
      ? chapterUrl(current.id) + (isResuming ? '#' + step.id : '')
      : courseUrl;
    const destinationFor = id => id === current?.id ? continueUrl : chapterUrl(id);

    if (resumeHint) {
      resumeHint.hidden = !isResuming;
      resumeHint.textContent = isResuming
        ? current.short + ' · Block ' + (profile.blocks + 1) + ' von ' + fit.totalBlocks + ' · ' + step.label
        : '';
    }
    const accountLabel = profile.alias ? profile.alias + ' · ' + profile.schoolClass : '';
    profileButton.querySelector('span').textContent = accountLabel || 'Profil';
    profileButton.setAttribute('aria-label', accountLabel ? 'Profil öffnen: ' + accountLabel : 'Profil öffnen');
    if (profileContext) {
      profileContext.querySelector('strong').textContent = accountLabel ? 'Lernstand für ' + accountLabel : 'Du lernst als Gast';
      profileContext.querySelector('p').hidden = Boolean(accountLabel);
      profileContext.querySelector('button').textContent = accountLabel ? 'Profil wechseln' : 'Eigenes Profil öffnen';
      profileContext.hidden = false;
    }
    if (dialog.open) updateProfileDashboard(profile);

    menu.innerHTML = `<a class="fit-nav-overview" href="${courseUrl}">Kapitelübersicht</a><ol>` +
      fit.chapters.map((chapter, i) => {
        const status = fit.chapterStatus(profile, chapter.id);
        const item = `<span class="fit-nav-number">${i + 1}</span><span>${chapter.title}</span><small>${statusLabels[status]}</small>`;
        return status === 'locked'
          ? `<li><span class="fit-nav-locked">${item}</span></li>`
          : `<li><a href="${destinationFor(chapter.id)}"${chapterId === chapter.id ? ' aria-current="page"' : ''}>${item}</a></li>`;
      }).join('') + '</ol>';
    menu.querySelector('.fit-nav-overview').addEventListener('click', () => setMenu(null));

    if (course) {
      course.innerHTML = fit.chapters.map((chapter, i) => {
        const status = fit.chapterStatus(profile, chapter.id);
        const stateIcon = status === 'completed' ? 'check' : status === 'locked' ? 'lock' : 'arrow';
        const content = `<div class="fit-card-top"><span class="fit-card-number">${String(i+1).padStart(2, '0')}</span><span class="fit-card-icon">${icon(stateIcon)}</span></div>
          <div><h3>${chapter.title}</h3><p>${chapter.teaser}</p></div>
          <div class="fit-card-bottom"><span class="fit-card-status">${statusLabels[status]}</span><span>${chapter.minutes} Min.</span></div>`;
        return `<li class="fit-card is-${status}">` + (status === 'locked'
          ? `<div class="fit-card-body" id="${chapter.id}">${content}</div>`
          : `<a class="fit-card-body" id="${chapter.id}" href="${destinationFor(chapter.id)}"${chapter.id === current?.id ? ' aria-current="step"' : ''}>${content}</a>`) + '</li>';
      }).join('');
    }

    if (summary) {
      summary.innerHTML = `<div class="fit-progress-label"><strong>${count} von ${fit.chapters.length} Kapitel fertig</strong><span>${Math.round(100 * count / fit.chapters.length)} %</span></div>
        <progress value="${count}" max="${fit.chapters.length}" aria-label="Abgeschlossene Kapitel"></progress>
        <p class="fit-progress-current">${current ? (profile.started === current.id ? "In Arbeit: " : "Als Nächstes: ") + current.short + " · Block " + (profile.blocks + 1) + " von " + fit.totalBlocks + " (" + step.label + ")" : "Lernpfad abgeschlossen"}</p>`;
    }

    for (const link of document.querySelectorAll('[data-fit-continue]')) {
      link.href = continueUrl;
      link.textContent = current
        ? (profile.started === current.id ? 'Kapitel fortsetzen' : count ? 'Nächstes Kapitel öffnen' : 'Erstes Kapitel starten')
        : 'Alle Kapitel ansehen';
    }

    chapterPage?.render(profile);
    marker?.open(fit.keyOf(profile));
    notebook.syncProfile();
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



  const dialog = document.createElement('dialog');
  dialog.className = 'fit-profile-dialog fit-profile-dashboard';
  dialog.setAttribute('aria-labelledby', 'fit-profile-title');
  dialog.innerHTML = `
    <button class="fit-close" type="button" aria-label="Schließen" autofocus>×</button>
    <h2 id="fit-profile-title">Dein FiT-Profil</h2>
    <div class="fit-profile-summary">
      <div class="fit-profile-identity">
        <span class="fit-profile-avatar" aria-hidden="true"></span>
        <div><strong data-fit-identity></strong><span data-fit-class></span></div>
      </div>
      <div class="fit-profile-meter" data-fit-meter="progress">
        <div><strong>Gesamtfortschritt</strong><strong data-fit-percent></strong></div>
        <progress aria-label="Abgeschlossene Lernblöcke"></progress>
        <small data-fit-count></small>
      </div>
    </div>
    <div class="fit-profile-points">
      <section class="fit-profile-meter" data-fit-meter="xp">
        <h3>Lern-XP</h3>
        <div><strong class="fit-point-total" data-fit-xp></strong><span class="fit-level" data-fit-level></span></div>
        <progress aria-label="Fortschritt zum nächsten Level"></progress>
        <small data-fit-next></small>
        <small>${fit.xpPerBlock} XP pro abgeschlossenem Lernblock</small>
      </section>
      <section class="fit-profile-meter fit-profile-ep" data-fit-meter="ep">
        <h3>Erfahrungspunkte</h3>
        <div><strong class="fit-point-total" data-fit-ep></strong></div>
        <progress aria-label="Fortschritt zum EP-Kursziel"></progress>
        <small data-fit-goal></small>
        <small>${fit.epPerChapter} EP pro abgeschlossenem Kapitel</small>
      </section>
    </div>
    <details class="fit-profile-details" data-fit-record>
      <summary>Lernnachweis und EP-Verlauf</summary>
      <p class="fit-small">Die Erfahrungspunkte zeigen deinen persönlichen Lernfortschritt. Die Note besprichst du mit deiner Lehrkraft.</p>
      <p data-fit-record-empty>Nach deinem ersten Kapitelabschluss erscheint hier der erste Eintrag.</p>
      <ol class="fit-profile-ledger" data-fit-ledger hidden></ol>
      <div class="fit-dialog-actions fit-profile-files">
        <button class="fit-secondary" type="button" data-fit-record-save>Lernnachweis als Text speichern</button>
      </div>
      <p class="fit-small" data-fit-record-status role="status"></p>
    </details>
    <details class="fit-profile-details" data-fit-account>
      <summary data-fit-account-label>Kürzel und Klasse eingeben</summary>
      <form class="fit-profile-form">
        <p>Mit Kürzel und Klasse öffnest du dein Profil in diesem Browser. Nutze ein Kürzel ohne deinen vollständigen Namen.</p>
        <div class="fit-profile-fields">
          <label>Kürzel<input name="alias" maxlength="16" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. JS" required></label>
          <label>Klasse<input name="schoolClass" maxlength="16" type="text" autocomplete="off" spellcheck="false" placeholder="z. B. 2BfW1" required></label>
        </div>
        <p data-fit-profile-error role="status"></p>
        <div class="fit-dialog-actions">
          <button class="fit-primary" type="submit">Profil öffnen</button>
          <button class="fit-secondary" type="button" data-fit-sign-out>Als Gast weiter</button>
        </div>
      </form>
    </details>
    <div class="fit-dialog-actions fit-profile-files">
      <button class="fit-secondary" type="button" data-fit-profile-file="save">${icon('save')} Sicherung speichern</button>
      <button class="fit-secondary" type="button" data-fit-profile-file="load">${icon('load')} Sicherung laden</button>
    </div>
    <p class="fit-small">Dein Fortschritt bleibt in diesem Browser. Die Sicherungsdatei enthält Lernfortschritt und Punkte. Das Notizbuch kannst du separat sichern. Skizzen und Textmarkierungen bleiben im Browser.</p>`;

  document.body.append(dialog);

  const profileForm = dialog.querySelector('form');
  const profileError = dialog.querySelector('[data-fit-profile-error]');
  const account = dialog.querySelector('[data-fit-account]');
  const record = dialog.querySelector('[data-fit-record]');
  const recordStatus = record.querySelector('[data-fit-record-status]');
  const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  const put = (selector, value) => { dialog.querySelector(selector).textContent = value; };

  function setMeter(name, value, max) {
    const meter = dialog.querySelector('[data-fit-meter="' + name + '"] progress');
    meter.max = max;
    meter.value = value;
  }

  function updateProfileDashboard(profile) {
    const points = fit.learningPoints(profile);
    const chapterCount = profile.completed.length;
    put('.fit-profile-avatar', profile.alias ? Array.from(profile.alias).slice(0, 2).join('') : 'FiT');
    put('[data-fit-identity]', profile.alias || 'Gastprofil');
    put('[data-fit-class]', profile.schoolClass);
    put('[data-fit-account-label]', profile.alias ? 'Profil wechseln' : 'Kürzel und Klasse eingeben');
    dialog.querySelector('[data-fit-sign-out]').hidden = !profile.alias;
    put('[data-fit-percent]', Math.round(100 * points.done / points.total) + ' %');
    put('[data-fit-count]', points.done + ' von ' + points.total + ' Lernblöcken · ' + chapterCount + ' von ' + fit.chapters.length + ' Kapiteln');
    setMeter('progress', points.done, points.total);
    put('[data-fit-xp]', points.xp + ' XP');
    put('[data-fit-level]', 'Level ' + points.level);
    put('[data-fit-next]', points.next === null ? 'Höchstes Level erreicht' : 'Noch ' + (points.next - points.xp) + ' XP bis Level ' + (points.level + 1));
    setMeter('xp', points.next === null ? 1 : points.xp - points.floor,
      points.next === null ? 1 : points.next - points.floor);
    put('[data-fit-ep]', points.ep + ' EP');
    put('[data-fit-goal]', points.ep + ' von ' + points.epGoal + ' EP · Kursziel');
    setMeter('ep', points.ep, points.epGoal);

    const ledger = dialog.querySelector('[data-fit-ledger]');
    ledger.hidden = !chapterCount;
    dialog.querySelector('[data-fit-record-empty]').hidden = Boolean(chapterCount);
    ledger.replaceChildren(...fit.chapters.slice(0, chapterCount).map(chapter => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = chapter.title;
      const timestamp = profile.completedAt[chapter.id];
      const date = document.createElement(timestamp ? 'time' : 'span');
      if (timestamp) {
        date.dateTime = new Date(timestamp).toISOString();
        date.textContent = dateFormat.format(timestamp);
      } else {
        date.textContent = 'Datum unbekannt';
      }
      const award = document.createElement('strong');
      award.textContent = '+' + fit.epPerChapter + ' EP';
      row.append(label, date, award);
      return row;
    }));
  }

  function openProfile(focusAccount) {
    const profile = store.profile;
    profileForm.reset();
    profileError.textContent = '';
    account.open = focusAccount || !profile.alias;
    record.open = false;
    recordStatus.textContent = '';
    updateProfileDashboard(profile);
    dialog.showModal();
    if (focusAccount) profileForm.elements.alias.focus();
  }

  profileButton.addEventListener('click', () => openProfile(false));
  profileContext?.querySelector('button').addEventListener('click', () => openProfile(true));
  for (const action of ['save', 'load']) {
    dialog.querySelector('[data-fit-profile-file="' + action + '"]').addEventListener('click', () => {
      dialog.close();
      header.querySelector('[data-fit-' + action + ']').click();
    });
  }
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
    profileForm.reset();
    profileError.textContent = '';
    account.open = false;
    syncChapter();
    dialog.querySelector('.fit-close').focus();
    announce('Profil geöffnet.');
  });

  function download(blob, filename, host) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    host.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  record.querySelector('[data-fit-record-save]').addEventListener('click', () => {
    const blob = new Blob(['\uFEFF', fit.exportLearningRecord(store.profile)], { type: 'text/plain;charset=utf-8' });
    download(blob, 'fit-lernnachweis.txt', dialog);
    recordStatus.textContent = 'Lernnachweis zum Speichern bereitgestellt.';
  });

  header.querySelector('[data-fit-save]').addEventListener('click', () => {
    const blob = new Blob([fit.exportProgress(store.profile)], { type: 'application/json' });
    download(blob, 'fit-lernfortschritt.json', document.body);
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
