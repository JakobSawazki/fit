(() => {
  'use strict';

  const width = 1400;
  const height = 1860;
  const gridStep = 28;
  const sizes = [4, 7, 12];
  const pens = [
    ['Schwarz', '#172a22'], ['Grün', '#146044'], ['Blau', '#174e9e'],
    ['Violett', '#623aa1'], ['Rot', '#a42039']
  ];
  const maxStrokes = 600;
  const maxPoints = 1800;
  const maxHistory = 24;
  const maxBackupBytes = 24 * 1024 * 1024;
  const backupFormat = 'FiT-Notizbuch';
  const eraser = '<path d="m3 14 8-9 8 7-6 7H8zm5-5 8 7m-3 3h8"/>';
  const arrow = '<path d="m9 6-5 5 5 5m-5-5h10a5 5 0 0 1 5 5v2"/>';
  const svg = path => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';

  function decode(raw) {
    try {
      const strokes = JSON.parse(raw);
      if (!Array.isArray(strokes) || strokes.length > maxStrokes) return [];
      const ids = new Set();
      return strokes.filter(stroke => {
        if (!stroke || typeof stroke.id !== 'string' || stroke.id.length > 64 || ids.has(stroke.id) ||
            !Number.isInteger(stroke.pen) || !pens[stroke.pen] || !sizes.includes(stroke.size) ||
            !Array.isArray(stroke.points) || stroke.points.length < 2 || stroke.points.length > maxPoints * 2 ||
            stroke.points.length % 2 !== 0 || !stroke.points.every((n, i) =>
              Number.isInteger(n) && n >= 0 && n <= (i % 2 ? height : width))) return false;
        ids.add(stroke.id);
        return true;
      }).map(({ id, pen, size, points }) => ({ id, pen, size, points }));
    } catch {
      return [];
    }
  }

  function distanceSquared(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
    return (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
  }

  function hits(stroke, x, y, radius) {
    const points = stroke.points;
    const threshold = (radius + stroke.size / 2) ** 2;
    for (let i = 0; i < points.length; i += 2) {
      const last = Math.max(0, i - 2);
      if (distanceSquared(x, y, points[last], points[last + 1], points[i], points[i + 1]) <= threshold) return true;
    }
    return false;
  }

  function create(opener, storage, store, fit, chapterId) {
    const dialog = document.createElement('dialog');
    dialog.className = 'fit-profile-dialog fit-notebook';
    dialog.setAttribute('aria-labelledby', 'fit-notebook-title');
    dialog.innerHTML = `
      <div class="fit-notebook-header">
        <h2 id="fit-notebook-title">Notizbuch</h2>
        <button class="fit-close" type="button" aria-label="Schließen" autofocus>×</button>
        <label class="fit-notebook-page">Seite<select></select></label>
        <div class="fit-notebook-tools" role="group" aria-label="Stiftwerkzeuge">
          ${pens.map(([name], index) => '<button type="button" data-notebook-pen="' + index +
            '" title="' + name + '" aria-label="Stiftfarbe ' + name + '"><span aria-hidden="true"></span></button>').join('')}
          ${['Dünn', 'Mittel', 'Dick'].map((name, index) => '<button type="button" data-notebook-size="' + sizes[index] +
            '" title="' + name + '" aria-label="Strichstärke ' + name + '"><span aria-hidden="true"></span></button>').join('')}
          <button type="button" data-notebook-erase aria-label="Radierer" title="Radierer">${svg(eraser)}</button>
          <button type="button" data-notebook-undo aria-label="Rückgängig" title="Rückgängig">${svg(arrow)}</button>
          <button type="button" data-notebook-redo aria-label="Wiederholen" title="Wiederholen">${svg(arrow)}</button>
        </div>
        <p class="fit-notebook-hint" id="fit-notebook-hint">Schreib oder zeichne mit dem Stift. <label><input type="checkbox" data-scroll> Mit dem Finger scrollen</label> (endet beim nächsten Stiftstrich)</p>
        <details class="fit-notebook-backup">
          <summary>Export und Sicherung</summary>
          <div class="fit-dialog-actions">
            <button type="button" class="fit-secondary" data-notebook-image>Seite als PNG speichern</button>
            <button type="button" class="fit-secondary" data-notebook-save>Sicherung speichern</button>
            <button type="button" class="fit-secondary" data-notebook-load>Sicherung laden</button>
            <input type="file" accept=".json,application/json" hidden aria-label="Notizbuch-Sicherung">
          </div>
          <p>Das Bild zeigt die gewählte Seite. Die Sicherung enthält alle beschriebenen Seiten dieses Profils.</p>
        </details>
        <p class="fit-notebook-status" role="status">Die Notizen bleiben in diesem Browser.</p>
      </div>
      <canvas width="${width}" height="${height}" aria-label="Kariertes Blatt für handschriftliche Notizen" aria-describedby="fit-notebook-hint"></canvas>
    `;
    document.body.append(dialog);

    const canvas = dialog.querySelector('canvas');
    const ink = canvas.getContext('2d');
    const page = dialog.querySelector('select');
    page.add(new Option('Allgemein', 'general'));
    fit.chapters.forEach((chapter, i) => page.add(new Option('Kapitel ' + (i + 1) + ' · ' + chapter.title, chapter.id)));
    page.value = chapterId ?? 'general';
    const erase = dialog.querySelector('[data-notebook-erase]');
    const undo = dialog.querySelector('[data-notebook-undo]');
    const redo = dialog.querySelector('[data-notebook-redo]');
    const status = dialog.querySelector('[role="status"]');
    const tools = dialog.querySelector('.fit-notebook-tools');
    const files = dialog.querySelector('.fit-notebook-backup');
    const fileInput = files.querySelector('input');
    const pageIds = Array.from(page.options, option => option.value);
    const unsaved = new Map();
    const back = [];
    const forward = [];
    let strokes = [];
    let key;
    let raw = null;
    let active;
    let scroll;
    const fingerScroll = dialog.querySelector('[data-scroll]');
    let base;
    let timer;

    function flush() {
      if (!base) return;
      clearTimeout(timer);
      const before = base;
      base = undefined;
      edit(before, strokes, false);
    }

    function settle() {
      commitStroke();
      flush();
    }

    window.addEventListener('pagehide', settle);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) settle();
    });
    let pen = 0;
    let size = sizes[1];
    let erasing = false;

    function point(event) {
      const box = canvas.getBoundingClientRect();
      return [
        Math.round(Math.max(0, Math.min(width, (event.clientX - box.left) * width / box.width))),
        Math.round(Math.max(0, Math.min(height, (event.clientY - box.top) * height / box.height)))
      ];
    }

    function draw(stroke, from = 0) {
      const points = stroke.points;
      const color = pens[stroke.pen][1];
      ink.lineWidth = stroke.size;
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      ink.strokeStyle = color;
      ink.fillStyle = color;
      ink.beginPath();
      if (points.length === 2) {
        ink.arc(points[0], points[1], stroke.size / 2, 0, Math.PI * 2);
        ink.fill();
        return;
      }
      ink.moveTo(points[from], points[from + 1]);
      for (let i = from + 2; i < points.length; i += 2) ink.lineTo(points[i], points[i + 1]);
      ink.stroke();
    }

    function paint() {
      if (!ink) return;
      ink.clearRect(0, 0, width, height);
      strokes.forEach(stroke => draw(stroke));
    }

    function updateTools() {
      undo.disabled = !back.length;
      redo.disabled = !forward.length;
      erase.setAttribute('aria-pressed', String(erasing));
      for (const button of tools.querySelectorAll('[data-notebook-pen]')) {
        button.setAttribute('aria-pressed', String(!erasing && Number(button.dataset.notebookPen) === pen));
      }
      for (const button of tools.querySelectorAll('[data-notebook-size]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.notebookSize) === size));
      }
    }

    function keyFor(identity, pageId) {
      return 'fit-notizbuch-v1:' + encodeURIComponent(identity) + ':' + pageId;
    }

    function pageKey() {
      return keyFor(fit.keyOf(store.profile), page.value);
    }

    function showStatus(message) {
      const identity = fit.keyOf(store.profile);
      const pending = Array.from(page.options)
        .filter(option => unsaved.has(keyFor(identity, option.value)))
        .map(option => option.text);
      const warning = pending.length
        ? 'Änderungen auf diesen Seiten sind nur bis zum Neuladen sichtbar: ' + pending.join(', ') + '.'
        : '';
      status.textContent = [message, warning].filter(Boolean).join(' ');
    }

    function applyChanges(before, after, current) {
      const previous = new Set(before.map(stroke => stroke.id));
      const retained = new Set(after.map(stroke => stroke.id));
      const combined = current.filter(stroke => !previous.has(stroke.id) || retained.has(stroke.id));
      const present = new Set(combined.map(stroke => stroke.id));
      return combined.concat(after.filter(stroke => !previous.has(stroke.id) && !present.has(stroke.id)));
    }

    function localPage(storageKey) {
      const pending = unsaved.get(storageKey);
      let stored = pending ? pending.base : (storageKey === key ? raw : null);
      let readable = false;
      if (storage) {
        try {
          stored = storage.getItem(storageKey);
          readable = true;
        } catch { /* Keep the last known base until storage can be read again. */ }
      }
      const current = pending && pending.base === stored ? pending.strokes : decode(stored);
      const entries = pending && pending.base !== stored
        ? applyChanges(decode(pending.base), pending.strokes, current) : current;
      return { stored, readable, entries };
    }

    function persist(storageKey, state, entries) {
      try {
        if (!state.readable || entries.length > maxStrokes) throw new Error();
        const next = JSON.stringify(entries);
        if (state.stored !== next) storage.setItem(storageKey, next);
        if (key === storageKey) raw = next;
        unsaved.delete(storageKey);
        return true;
      } catch {
        unsaved.set(storageKey, { base: state.stored, strokes: entries });
        if (key === storageKey) raw = state.stored;
        return false;
      }
    }

    function switchPage(resetScroll = true) {
      const next = pageKey();
      if (key !== next) raw = null;
      key = next;
      const state = localPage(key);
      raw = state.stored;
      strokes = state.entries;
      if (unsaved.has(key)) unsaved.set(key, { base: raw, strokes });
      back.length = 0;
      forward.length = 0;
      showStatus(unsaved.has(key) ? '' : 'Notizbuchseite geöffnet.');
      if (resetScroll) dialog.scrollTop = 0;
      paint();
      updateTools();
    }

    function edit(before, after, repaint = true) {
      const state = localPage(key);
      if (state.stored !== raw) {
        repaint = true;
        strokes = applyChanges(before, after, state.entries);
        back.length = 0;
        forward.length = 0;
      } else {
        strokes = after;
      }
      showStatus(persist(key, state, strokes) ? 'Gespeichert auf diesem Gerät.' : 'Speichern ist gerade nicht möglich.');
      if (repaint) paint();
      updateTools();
    }

    function eraseAt(event) {
      const [x, y] = point(event);
      const radius = 14 * width / canvas.getBoundingClientRect().width;
      const remaining = strokes.filter(stroke => !hits(stroke, x, y, radius));
      if (remaining.length === strokes.length) return;
      strokes = remaining;
      paint();
    }

    function trace(event) {
      if (erasing) {
        eraseAt(event);
        return;
      }
      const stroke = active.stroke;
      const [x, y] = point(event);
      const points = stroke.points;
      if (points.length >= maxPoints * 2 || Math.hypot(x - points.at(-2), y - points.at(-1)) < 2) return;
      const from = points.length - 2;
      points.push(x, y);
      draw(stroke, from);
    }

    canvas.addEventListener('pointerdown', event => {
      if (!ink || active || event.button !== 0) return;
      if (event.pointerType === 'touch') {
        if (fingerScroll.checked && !scroll) {
          scroll = { id: event.pointerId, y: event.clientY };
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      if (event.pointerType !== 'pen') return;
      event.preventDefault();
      if (!erasing && strokes.length >= maxStrokes) {
        showStatus('Diese Seite ist voll. Radiere einen Strich oder wähle eine andere Notizbuchseite.');
        return;
      }
      fingerScroll.checked = false;
      clearTimeout(timer);
      scroll = undefined;
      canvas.setPointerCapture(event.pointerId);
      active = { id: event.pointerId, before: strokes };
      if (erasing) {
        eraseAt(event);
        return;
      }
      const id = window.crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2);
      const stroke = { id, pen, size, points: point(event) };
      active.stroke = stroke;
      strokes = [...strokes, stroke];
      draw(stroke);
    });

    canvas.addEventListener('pointermove', event => {
      if (active?.id === event.pointerId) {
        const samples = event.getCoalescedEvents?.();
        for (const sample of samples?.length ? samples : [event]) trace(sample);
      } else if (scroll?.id === event.pointerId) {
        dialog.scrollTop += scroll.y - event.clientY;
        scroll.y = event.clientY;
      }
    });

    function finish(event) {
      if (scroll?.id === event.pointerId) scroll = undefined;
      if (active?.id !== event.pointerId) return;
      if (event.type === 'pointerup') trace(event);
      commitStroke();
    }

    function commitStroke() {
      if (!active) return;
      const { before } = active;
      active = undefined;
      if (base) timer = setTimeout(flush, 400);
      if (before === strokes) return;
      back.push(before);
      if (back.length > maxHistory) back.shift();
      forward.length = 0;
      if (!base) {
        base = before;
        showStatus('Wird gespeichert …');
        timer = setTimeout(flush, 400);
      }
      undo.disabled = false;
      redo.disabled = true;
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, finish);

    tools.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      settle();
      if (button.hasAttribute('data-notebook-undo')) {
        if (back.length) {
          forward.push(strokes);
          edit(strokes, back.pop());
        }
      } else if (button.hasAttribute('data-notebook-redo')) {
        if (forward.length) {
          back.push(strokes);
          edit(strokes, forward.pop());
        }
      } else if (button.hasAttribute('data-notebook-erase')) {
        erasing = !erasing;
      } else if (button.hasAttribute('data-notebook-pen')) {
        erasing = false;
        pen = Number(button.dataset.notebookPen);
      } else if (button.hasAttribute('data-notebook-size')) {
        erasing = false;
        size = Number(button.dataset.notebookSize);
      }
      updateTools();
    });

    function download(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      dialog.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    files.querySelector('[data-notebook-image]').addEventListener('click', () => {
      settle();
      if (!strokes.length) {
        showStatus('Diese Seite ist leer.');
        return;
      }

      try {
        const image = document.createElement('canvas');
        image.width = width;
        image.height = height;
        const paper = image.getContext('2d');
        paper.fillStyle = '#fffefa';
        paper.fillRect(0, 0, width, height);
        paper.fillStyle = '#dce6db';
        for (let x = 0; x < width; x += gridStep) paper.fillRect(x, 0, 1, height);
        for (let y = 0; y < height; y += gridStep) paper.fillRect(0, y, width, 1);
        paper.drawImage(canvas, 0, 0);

        const filename = 'fit-notizbuch-' + page.value + '.png';
        const selectedKey = key;
        image.toBlob(blob => {
          try {
            if (!blob) throw new Error();
            download(blob, filename);
            if (key === selectedKey) showStatus('Notizbuchseite zum Speichern als PNG bereitgestellt.');
          } catch {
            if (key === selectedKey) showStatus('Die Notizbuchseite konnte nicht als Bild gespeichert werden.');
          }
        }, 'image/png');
      } catch {
        showStatus('Die Notizbuchseite konnte nicht als Bild gespeichert werden.');
      }
    });

    files.querySelector('[data-notebook-save]').addEventListener('click', () => {
      settle();
      try {
        const identity = fit.keyOf(store.profile);
        const pages = {};
        for (const id of pageIds) {
          const storageKey = keyFor(identity, id);
          const { entries, readable } = localPage(storageKey);
          if (storage && !readable && !unsaved.has(storageKey)) throw new Error();
          if (entries.length > maxStrokes) {
            showStatus('Eine Seite enthält zu viele Striche für die Sicherungsdatei. Radiere dort Striche, bevor du sicherst.');
            return;
          }
          if (entries.length) pages[id] = entries;
        }
        if (!Object.keys(pages).length) {
          showStatus('Das Notizbuch enthält noch keine Striche.');
          return;
        }
        const backup = new Blob([JSON.stringify({ format: backupFormat, version: 1, identity, pages })],
          { type: 'application/json' });
        if (backup.size > maxBackupBytes) {
          showStatus('Das Notizbuch ist zu groß für eine Sicherungsdatei.');
          return;
        }
        download(backup, 'fit-notizbuch.json');
        showStatus('Notizbuch-Sicherung zum Speichern bereitgestellt.');
      } catch {
        showStatus('Das Notizbuch konnte nicht als Datei gespeichert werden.');
      }
    });
    let requestedIdentity;
    files.querySelector('[data-notebook-load]').addEventListener('click', () => {
      requestedIdentity = fit.keyOf(store.profile);
      fileInput.click();
    });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      const identity = requestedIdentity;
      fileInput.value = '';
      if (!file) return;
      if (file.size > maxBackupBytes) {
        showStatus('Diese Datei ist zu groß für eine FiT-Notizbuch-Sicherung.');
        return;
      }

      try {
        const backup = JSON.parse(await file.text());
        if (backup?.format !== backupFormat || backup.version !== 1 || typeof backup.identity !== 'string' ||
            !backup.pages || typeof backup.pages !== 'object' || Array.isArray(backup.pages)) throw new Error();
        if (backup.identity !== identity || fit.keyOf(store.profile) !== identity) {
          showStatus('Öffne das Profil, zu dem diese Notizbuch-Sicherung gehört.');
          return;
        }
        const pages = Object.entries(backup.pages).map(([id, entries]) => {
          if (!pageIds.includes(id) || !Array.isArray(entries) || entries.length > maxStrokes) throw new Error();
          const restored = decode(JSON.stringify(entries));
          if (restored.length !== entries.length) throw new Error();
          return [keyFor(identity, id), restored];
        });

        settle();
        let added = 0;
        let savedOnRetry = 0;
        let full = 0;
        for (const [storageKey, incoming] of pages) {
          const state = localPage(storageKey);
          const current = state.entries;
          const wasPending = unsaved.has(storageKey);
          const ids = new Set(current.map(stroke => stroke.id));
          const newStrokes = incoming.filter(stroke => !ids.has(stroke.id));
          let merged = current;
          if (newStrokes.length && current.length + newStrokes.length > maxStrokes) {
            full++;
          } else if (newStrokes.length) {
            merged = current.concat(newStrokes);
            added += newStrokes.length;
          }
          if (!wasPending && merged === current) continue;
          const saved = persist(storageKey, state, merged);
          if (wasPending && saved) savedOnRetry++;
        }
        switchPage(false);
        const message = added ? (added === 1 ? '1 Strich ergänzt.' : added + ' Striche ergänzt.')
          : savedOnRetry ? '' : 'Keine neuen Striche gefunden.';
        const fullMessage = full === 1 ? 'Bei einer vollen Seite sind Striche in der Datei geblieben.'
          : full ? 'Bei ' + full + ' vollen Seiten sind Striche in der Datei geblieben.' : '';
        showStatus([message, savedOnRetry ? 'Vorher nur vorübergehend sichtbare Änderungen sind jetzt auf diesem Gerät gespeichert.' : '',
          fullMessage].filter(Boolean).join(' '));
      } catch {
        showStatus('Die Datei konnte nicht als FiT-Notizbuch-Sicherung geladen werden.');
      }
    });

    opener.addEventListener('click', () => {
      switchPage();
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    page.addEventListener('change', () => {
      settle();
      switchPage();
    });
    dialog.querySelector('.fit-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      settle();
      scroll = undefined;
    });
    window.addEventListener('storage', event => {
      if (dialog.open && !active && !base && (event.key === key || event.key === null)) switchPage(false);
    });

    if (!ink || !('PointerEvent' in window)) {
      canvas.hidden = true;
      tools.hidden = true;
      dialog.querySelector('.fit-notebook-hint').textContent = 'Öffne FiT in einem Browser mit Stifteingabe.';
    }

    return {
      syncProfile() {
        if (!dialog.open || key === pageKey()) return;
        settle();
        switchPage(false);
      }
    };
  }

  window.FitNotebook = { create };
})();
