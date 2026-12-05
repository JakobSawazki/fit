(() => {
  'use strict';

  const section = document.querySelector('[data-fit-offline]');
  if (!section || !('serviceWorker' in navigator) || !('caches' in window)) return;
  const workers = navigator.serviceWorker;
  const workerUrl = new URL('fit-offline-worker.js', location.href);
  const scope = new URL('./', workerUrl);
  const prefix = 'fiT-offline:' + scope.pathname + ':';
  const button = section.querySelector('button');
  const status = section.querySelector('[role="status"]');
  section.hidden = false;

  async function cached() {
    const names = await caches.keys();
    const index = new URL('index.html', scope).href;
    for (const name of names.filter(name => name.startsWith(prefix))) {
      if (await caches.match(index, { cacheName: name })) return true;
    }
    return false;
  }

  function show(available) {
    status.textContent = available ? 'FiT ist in diesem Browser offline verfügbar.' :
      'Einmal online laden, dann kannst du die Lernkapitel und Übungen ohne Internet öffnen.';
    button.textContent = available ? 'Offline-Paket entfernen' : 'Für offline laden';
  }

  function activate(registration) {
    if (registration.active?.state === 'activated') return Promise.resolve(registration.active);
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) return Promise.reject(new Error());
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        worker.removeEventListener('statechange', check);
        reject(new Error());
      }, 45000);
      function check() {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return;
        clearTimeout(timeout);
        worker.removeEventListener('statechange', check);
        if (worker.state === 'activated') resolve(worker);
        else reject(new Error());
      }
      worker.addEventListener('statechange', check);
      check();
    });
  }

  function rebuild(worker) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        reject(new Error());
      }, 45000);
      channel.port1.onmessage = event => {
        clearTimeout(timeout);
        channel.port1.close();
        if (event.data === true) resolve();
        else reject(new Error());
      };
      worker.postMessage('prepare-fit-offline', [channel.port2]);
    });
  }

  async function registration() {
    const current = await workers.getRegistration(scope.href);
    const worker = current?.active || current?.installing || current?.waiting;
    return worker?.scriptURL === workerUrl.href ? current : null;
  }

  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const current = await registration();
      if (current && await cached()) {
        await current.unregister();
        const keys = await caches.keys();
        await Promise.all(keys.filter(name => name.startsWith(prefix)).map(name => caches.delete(name)));
        show(false);
        return;
      }

      status.textContent = 'Das Offline-Paket wird geladen …';
      const next = current ?? await workers.register(workerUrl.href, { updateViaCache: 'none' });
      const worker = await activate(next);
      if (!(await cached())) await rebuild(worker);
      show(true);
    } catch {
      status.textContent = 'Das Offline-Paket konnte nicht geändert werden. Prüfe die Internetverbindung und versuche es erneut.';
    } finally {
      button.disabled = false;
    }
  });

  registration().then(async current => {
    if (current && await cached()) show(true);
  }).catch(() => {}).finally(() => { button.disabled = false; });
})();
