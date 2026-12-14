(() => {
  'use strict';

  function setupVersionHistory() {
    const button = document.querySelector('[data-fit-versions]');
    if (!button) return;
    const versions = [
      { version: '1.0.0', text: 'Start mit sieben Kapiteln, Kapitelchecks, lokalen Profilen und Fortschrittsdateien.' },
      { version: '1.1.0', text: 'Vier Lernblöcke pro Kapitel, kurze Kartenübungen, Skizzenfeld, sieben Fotomotive und Tablet-Layout.' },
      { version: '1.2.0', text: 'Gesprächsbogen für Lehrkräfte mit gemeinsamer Ansicht und manuell eingetragener Note.' },
      { version: '1.2.1', text: 'Wiedereinstieg am aktuellen Lernblock und verbessertes Lernpfad-Menü.' },
      { version: '1.2.2', text: 'Gut erkennbare Symbole für Speichern und Laden.' },
      { version: '1.3.0', text: 'Helles und dunkles Design auf allen Seiten mit gespeicherter Auswahl.' },
      { version: '1.4.0', text: 'Darstellungsoptionen für Hintergrund, Schriftfarbe und Schriftgröße.' },
      { version: '1.5.0', text: 'FiT-Profil mit Lern-XP, Leveln, Erfahrungspunkten und Lernnachweis.' },
      { version: '1.6.0', text: 'Textmarker in den Lernkapiteln mit vier Farben, Radierer und lokal gespeicherten Markierungen.' },
      { version: '1.7.0', text: 'Notizbuch für handschriftliche Notizen und Skizzen mit dem Tablet-Stift.' },
      { version: '1.7.1', text: 'Notizbuch-Sicherungen für alle beschriebenen Seiten auf einem Gerät speichern und auf einem anderen laden.' },
      { version: '1.7.2', text: 'Schneller zu den Abschnitten im Lehrkraftbogen und verlässlichere Notizbuch-Sicherungen bei Speicherproblemen.' },
      { version: '1.7.3', text: 'Einzelne Notizbuchseiten als PNG für den Lernnachweis speichern.' },
      { version: '1.7.4', text: 'Den Lernnachweis mit Kapitelstand und Gesprächsfragen als Textdatei speichern.' },
      { version: '1.8.0', text: 'Den Lernbereich einmal online laden und danach auch ohne Internet öffnen.' },
      { version: '1.8.1', text: 'Das aktive Lernprofil vor dem ersten Lernblock sehen und auf geteilten Tablets direkt wechseln.' },
      { version: '1.8.2', text: 'Nächste Lücke und Startpunkt bei Fehlern in den Kartenübungen leichter erkennen.' },
      { version: '1.8.3', text: 'Fotorealistisches FiT-Logo mit offenem Notizbuch und Bleistift in der Kopfzeile.' },
      { version: '1.8.4', text: 'Das FiT-Notizbuch ist auch als Symbol im Browser-Tab zu sehen.' },
      { version: '1.8.5', text: 'Neues Startbild zum selbstständigen Lernen und Dranbleiben.' },
      { version: '1.9.0', text: 'Gebürstetes Metall in Kopfzeile und Lernbereichen sowie Lichtreflexe auf interaktiven Schaltflächen.' },
      { version: '1.9.1', text: 'Flüssiger schreiben im Notizbuch. Fingerberührungen auf dem Papier sind standardmäßig ausgeschaltet.' },
      { version: '1.10.0', text: 'Eigene Einschätzung zu neun Kriterien vorbereiten und im Lerngespräch vergleichen.' },
      { version: '1.10.1', text: 'Die eigene Selbsteinschätzung als PDF auf dem Tablet speichern.' },
      { version: '1.10.2', text: 'Direkt zur Selbsteinschätzung über die Startseite oder das Klemmbrett in der Kopfzeile.' },
      { version: '1.11.0', text: 'Ruhige Leseflächen, größere Schrift und mehr Platz zum Tippen auf dem Tablet.' },
      { version: '1.11.1', text: 'Gläserne Schaltflächen und Werkzeugleisten mit feinen Lichtkanten.' }
    ];
    button.textContent = 'Version ' + versions.at(-1).version;
    const history = document.createElement('dialog');
    history.className = 'fit-profile-dialog fit-version-dialog';
    history.setAttribute('aria-labelledby', 'fit-version-title');
    history.innerHTML = `
      <button class="fit-close" type="button" aria-label="Schließen">×</button>
      <h2 id="fit-version-title">Was ist neu bei FiT?</h2>
      <ol class="fit-version-list">
        ${versions.map(entry => `<li><strong>Version ${entry.version}</strong><p>${entry.text}</p></li>`).join('')}
      </ol>`;
    document.body.append(history);
    button.addEventListener('click', () => history.showModal());
    history.querySelector('button').addEventListener('click', () => history.close());
  }

  setupVersionHistory();
})();
