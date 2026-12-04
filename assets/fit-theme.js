(() => {
  'use strict';

  const key = 'fit-theme';
  const displayKey = 'fit-display';
  const controls = [
    { field: 'background', label: 'Hintergrund', options: [
      ['standard', 'Standard'], ['sage', 'Salbei'], ['slate', 'Blaugrau'],
      ['lavender', 'Lavendel'], ['sand', 'Sand']
    ] },
    { field: 'foreground', label: 'Schriftfarbe', options: [
      ['standard', 'Standard'], ['brown', 'Braun'], ['blue', 'Blau'],
      ['green', 'Grün'], ['violet', 'Violett']
    ] },
    { field: 'size', label: 'Schriftgröße', options: [
      ['standard', 'Normal'], ['medium', 'Größer'], ['large', 'Sehr groß']
    ] }
  ];
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const isTheme = value => value === 'light' || value === 'dark';
  const glyphs = {
    light: '<path d="M20.9 13A9 9 0 0 1 11 3.1a9 9 0 1 0 9.9 9.9Z"/>',
    dark: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/>'
  };
  const sliders = '<path d="M4 6h4m4 0h8M4 12h10m4 0h2M4 18h3m4 0h9"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>';
  let button;
  let dialog;
  let choice;
  let display = readDisplay();
  try {
    const saved = localStorage.getItem(key);
    if (isTheme(saved)) choice = saved;
  } catch {
    // The device preference still works when storage is disabled.
  }

  function readDisplay(raw) {
    let saved;
    try {
      saved = JSON.parse(raw === undefined ? localStorage.getItem(displayKey) : raw);
    } catch {
      // Start with the defaults if storage is unavailable or invalid.
    }
    return Object.fromEntries(controls.map(({ field, options }) => [
      field, options.find(([value]) => value === saved?.[field])?.[0] ?? 'standard'
    ]));
  }

  function svg(glyph) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + glyph + '</svg>';
  }

  function applyDisplay() {
    root.dataset.fitBackground = display.background;
    root.dataset.fitForeground = display.foreground;
    root.dataset.fitSize = display.size;
    dialog?.querySelectorAll('input').forEach(input => {
      input.checked = display[input.name] === input.value;
    });
  }

  function saveDisplay() {
    try { localStorage.setItem(displayKey, JSON.stringify(display)); } catch {
      // The settings still apply to this page.
    }
    applyDisplay();
  }

  function setupDisplay(slot) {
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.className = 'fit-icon-button fit-theme-toggle';
    opener.setAttribute('aria-label', 'Darstellungsoptionen');
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.title = 'Darstellungsoptionen';
    opener.innerHTML = svg(sliders);
    slot.append(opener);

    dialog = document.createElement('dialog');
    dialog.className = 'fit-profile-dialog fit-display-dialog';
    dialog.setAttribute('aria-labelledby', 'fit-display-title');
    dialog.innerHTML = `
      <button class="fit-close" type="button" aria-label="Schließen" autofocus>×</button>
      <h2 id="fit-display-title">Darstellung</h2>
      ${controls.map(({ field, label, options }) => `
        <fieldset class="fit-display-group">
          <legend>${label}</legend>
          <div class="fit-display-choices" data-field="${field}">
            ${options.map(([value, name]) => `
              <label>
                <input type="radio" name="${field}" value="${value}" aria-label="${name}">
                <span class="fit-display-swatch" data-color="${value}">
                  ${field === 'size' ? '<span aria-hidden="true">A</span>' :
                    field === 'foreground' ? '<span aria-hidden="true">Aa</span>' : ''}
                  <small aria-hidden="true">${name}</small>
                </span>
              </label>`).join('')}
          </div>
        </fieldset>`).join('')}
      <button type="button" class="fit-secondary fit-display-reset">Standard wiederherstellen</button>
    `;
    document.body.append(dialog);
    opener.addEventListener('click', () => dialog.showModal());
    dialog.querySelector('.fit-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('change', ({ target }) => {
      display[target.name] = target.value;
      saveDisplay();
    });
    dialog.querySelector('.fit-display-reset').addEventListener('click', () => {
      display = readDisplay(null);
      saveDisplay();
    });
    applyDisplay();
  }

  function apply() {
    const theme = choice ?? (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    if (button) {
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.title = theme === 'dark' ? 'Helles Design einschalten' : 'Dunkles Design einschalten';
      button.innerHTML = svg(glyphs[theme]);
    }
  }

  apply();
  applyDisplay();
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = isTheme(event.newValue) ? event.newValue : undefined;
      apply();
    }
    if (event.key === displayKey || event.key === null) {
      display = readDisplay(event.newValue);
      applyDisplay();
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    const slot = document.querySelector('[data-fit-theme-slot]');
    if (!slot) return;
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'fit-icon-button fit-theme-toggle';
    button.setAttribute('aria-label', 'Dunkelmodus');
    button.addEventListener('click', () => {
      choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, choice); } catch { /* persists for this view */ }
      apply();
    });
    slot.append(button);
    apply();
    setupDisplay(slot);
  }, { once: true });
})();
