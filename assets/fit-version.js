(() => {
  'use strict';

  function setupVersionHistory() {
    const button = document.querySelector('[data-fit-versions]');
    if (!button) return;
    const releases = [
      ['1.11', 'Darstellung', 'Größere Schrift, mehr Platz zum Tippen und gläserne Schaltflächen erleichtern die Bedienung.'],
      ['1.10', 'Selbsteinschätzung', 'Öffne den Bogen über das Klemmbrett und speichere deine Antworten als PDF.'],
      ['1.8 – 1.9', 'Lernen auf dem Tablet', 'Lade Kapitel für unterwegs und schreibe mit dem Stift, während deine Hand auf dem Display liegt.'],
      ['1.5 – 1.7', 'Profil und Notizbuch', 'Sammle Punkte, markiere Text und sichere deine handschriftlichen Notizen.'],
      ['1.3 – 1.4', 'Persönliche Einstellungen', 'Wähle Hell- oder Dunkelmodus, Farben und Schriftgröße.'],
      ['1.0 – 1.2', 'Der Lernpfad', 'Sieben Kapitel mit Übungen, Skizzen und Lernberatung bilden den Anfang von FiT.']
    ];
    const rows = entries => entries.map(([version, title, text]) =>
      `<li><span>${version}</span><div><strong>${title}</strong><p>${text}</p></div></li>`
    ).join('');
    button.setAttribute('aria-haspopup', 'dialog');
    const history = document.createElement('dialog');
    history.className = 'fit-profile-dialog fit-version-dialog';
    history.setAttribute('aria-labelledby', 'fit-version-title');
    history.innerHTML = `
      <button class="fit-close" type="button" aria-label="Schließen">×</button>
      <h2 id="fit-version-title">Was ist neu bei FiT?</h2>
      <ul class="fit-version-list">${rows(releases.slice(0, 3))}</ul>
      <details>
        <summary>Ältere Versionen</summary>
        <ul class="fit-version-list">${rows(releases.slice(3))}</ul>
      </details>`;
    document.body.append(history);
    button.addEventListener('click', () => {
      history.querySelector('details').open = false;
      history.showModal();
      history.scrollTop = 0;
    });
    history.querySelector('button').addEventListener('click', () => history.close());
  }

  setupVersionHistory();
})();
