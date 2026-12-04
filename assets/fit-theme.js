(() => {
  'use strict';

  const key = 'fit-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const isTheme = value => value === 'light' || value === 'dark';
  const glyphs = {
    light: '<path d="M20.9 13A9 9 0 0 1 11 3.1a9 9 0 1 0 9.9 9.9Z"/>',
    dark: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/>'
  };
  let button;
  let choice;
  try {
    const saved = localStorage.getItem(key);
    if (isTheme(saved)) choice = saved;
  } catch {
    // The device preference still works when storage is disabled.
  }

  function apply() {
    const theme = choice ?? (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    if (button) {
      button.setAttribute('aria-pressed', String(theme === 'dark'));
      button.title = theme === 'dark' ? 'Helles Design einschalten' : 'Dunkles Design einschalten';
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + glyphs[theme] + '</svg>';
    }
  }

  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    choice = isTheme(event.newValue) ? event.newValue : undefined;
    apply();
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
  }, { once: true });
})();
