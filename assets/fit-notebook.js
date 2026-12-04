(() => {
  'use strict';

  const width = 1400;
  const height = 1860;
  const sizes = [4, 7, 12];
  const pens = [
    ['Schwarz', '#172a22'], ['Grün', '#146044'], ['Blau', '#174e9e'],
    ['Violett', '#623aa1'], ['Rot', '#a42039']
  ];
  const maxStrokes = 600;
  const maxPoints = 1800;
  const maxHistory = 24;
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
      });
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
        <p class="fit-notebook-hint" id="fit-notebook-hint">Schreib oder zeichne mit dem Stift. Mit dem Finger blätterst du nach unten oder oben.</p>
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
    const unsaved = new Map();
    const back = [];
    const forward = [];
    let strokes = [];
    let key;
    let raw = null;
    let active;
    let scroll;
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

    function read() {
      try { return storage?.getItem(key) ?? null; } catch { return raw; }
    }

    function pageKey() {
      return 'fit-notizbuch-v1:' + encodeURIComponent(fit.keyOf(store.profile)) + ':' + page.value;
    }

    function switchPage(resetScroll = true) {
      const next = pageKey();
      if (key !== next) raw = null;
      key = next;
      raw = read();
      strokes = unsaved.get(key) ?? decode(raw);
      back.length = 0;
      forward.length = 0;
      status.textContent = unsaved.has(key) ? 'Diese Seite konnte im Browser noch nicht gespeichert werden.' :
        'Die Notizen bleiben in diesem Browser.';
      if (resetScroll) dialog.scrollTop = 0;
      paint();
      updateTools();
    }

    function edit(before, after) {
      const latest = read();
      if (latest !== raw && !unsaved.has(key)) {
        const previousIds = new Set(before.map(stroke => stroke.id));
        const retainedIds = new Set(after.map(stroke => stroke.id));
        const combined = decode(latest).filter(stroke => !previousIds.has(stroke.id) || retainedIds.has(stroke.id));
        const present = new Set(combined.map(stroke => stroke.id));
        for (const stroke of after) {
          if (!previousIds.has(stroke.id) && !present.has(stroke.id)) combined.push(stroke);
        }
        strokes = combined;
        back.length = 0;
        forward.length = 0;
      } else {
        strokes = after;
      }
      try {
        if (!storage || strokes.length > maxStrokes) throw new Error('Storage unavailable');
        const next = JSON.stringify(strokes);
        storage.setItem(key, next);
        raw = next;
        unsaved.delete(key);
        status.textContent = 'Gespeichert auf diesem Gerät.';
      } catch {
        unsaved.set(key, strokes);
        status.textContent = 'Speichern ist gerade nicht möglich. Deine Änderungen sind bis zum Neuladen sichtbar.';
      }
      paint();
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
        if (!scroll) {
          scroll = { id: event.pointerId, y: event.clientY };
          canvas.setPointerCapture(event.pointerId);
        }
        return;
      }
      if (event.pointerType !== 'pen') return;
      event.preventDefault();
      if (!erasing && strokes.length >= maxStrokes) {
        status.textContent = 'Diese Seite ist voll. Radiere einen Strich oder wähle eine andere Notizbuchseite.';
        return;
      }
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
      if (before === strokes) return;
      back.push(before);
      if (back.length > maxHistory) back.shift();
      forward.length = 0;
      edit(before, strokes);
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, finish);

    tools.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      commitStroke();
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

    opener.addEventListener('click', () => {
      switchPage();
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    page.addEventListener('change', () => {
      commitStroke();
      switchPage();
    });
    dialog.querySelector('.fit-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      commitStroke();
      scroll = undefined;
    });
    window.addEventListener('storage', event => {
      if (dialog.open && !active && !unsaved.has(key) && (event.key === key || event.key === null)) switchPage(false);
    });

    if (!ink || !('PointerEvent' in window)) {
      canvas.hidden = true;
      tools.hidden = true;
      dialog.querySelector('.fit-notebook-hint').textContent = 'Öffne FiT in einem Browser mit Stifteingabe.';
    }

    return {
      syncProfile() {
        if (!dialog.open || key === pageKey()) return;
        commitStroke();
        switchPage(false);
      }
    };
  }

  window.FitNotebook = { create };
})();
