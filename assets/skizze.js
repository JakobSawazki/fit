
(() => {
  'use strict';

  const maxStrokes = 60;
  const maxPoints = 280;

  function createSketch(element, storage, chapterId) {
    const canvas = element.querySelector('canvas');
    const ink = canvas?.getContext('2d');
    const undo = element.querySelector('[data-sketch-undo]');
    const clear = element.querySelector('[data-sketch-clear]');
    const feedback = element.querySelector('[data-sketch-feedback]');
    if (!ink || !('PointerEvent' in window)) {
      if (canvas) canvas.hidden = true;
      feedback.textContent = 'Nutze für deine Skizze dein Heft.';
      return { open() {} };
    }

    let strokes = [];
    let erased = null;
    let activePointer = null;
    let storageKey;
    let activeIdentity;

    function paint() {
      ink.clearRect(0, 0, canvas.width, canvas.height);
      ink.lineWidth = 3;
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      ink.strokeStyle = '#184738';
      ink.fillStyle = '#184738';

      for (const stroke of strokes) {
        ink.beginPath();
        if (stroke.length === 1) {
          ink.arc(stroke[0][0], stroke[0][1], 1.5, 0, 2 * Math.PI);
          ink.fill();
          continue;
        }
        ink.moveTo(...stroke[0]);
        for (const point of stroke.slice(1)) ink.lineTo(...point);
        ink.stroke();
      }

      undo.disabled = !strokes.length && !erased;
      undo.textContent = erased ? 'Löschen rückgängig' : 'Strich zurück';
      clear.disabled = !strokes.length;
    }

    function validDrawing(value) {
      return Array.isArray(value) && value.length <= maxStrokes &&
        value.every(stroke => Array.isArray(stroke) && stroke.length > 0 && stroke.length <= maxPoints &&
          stroke.every(point => Array.isArray(point) && point.length === 2 &&
            point.every((coord, index) => Number.isInteger(coord) && coord >= 0 &&
              coord <= (index ? canvas.height : canvas.width))));
    }

    function open(identity) {
      if (activeIdentity === identity) return;
      activeIdentity = identity;
      activePointer = null;
      erased = null;
      storageKey = 'fit-skizze-v1:' + encodeURIComponent(identity) + ':' + chapterId;
      strokes = [];
      feedback.textContent = '';
      try {
        const saved = JSON.parse(storage?.getItem(storageKey) ?? 'null');
        if (validDrawing(saved)) strokes = saved;
      } catch {
        // A missing or unreadable drawing can be replaced by a new one.
      }
      paint();
    }

    function save() {
      try {
        if (!storage) throw new Error('Storage unavailable');
        if (strokes.length) storage.setItem(storageKey, JSON.stringify(strokes));
        else storage.removeItem(storageKey);
        feedback.textContent = '';
      } catch {
        feedback.textContent = 'Diese Skizze ist gerade nur hier sichtbar. Nutze bei Bedarf dein Heft.';
      }
    }

    function locate(event) {
      const area = canvas.getBoundingClientRect();
      return [
        Math.round(Math.max(0, Math.min(canvas.width, (event.clientX - area.left) * canvas.width / area.width))),
        Math.round(Math.max(0, Math.min(canvas.height, (event.clientY - area.top) * canvas.height / area.height)))
      ];
    }

    canvas.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' && !element.querySelector('[data-sketch-touch]').checked) return;
      if (activePointer !== null || event.button !== 0) return;
      if (strokes.length >= maxStrokes) {
        feedback.textContent = 'Das Skizzenfeld ist voll. Nimm einen Strich zurück oder nutze dein Heft.';
        return;
      }
      event.preventDefault();
      activePointer = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      erased = null;
      strokes.push([locate(event)]);
      paint();
    });

    canvas.addEventListener('pointermove', event => {
      if (activePointer !== event.pointerId) return;
      const stroke = strokes.at(-1);
      const point = locate(event);
      const last = stroke.at(-1);
      if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 2) return;
      if (stroke.length < maxPoints) stroke.push(point);
      else stroke[stroke.length - 1] = point;
      ink.beginPath();
      ink.moveTo(...last);
      ink.lineTo(...point);
      ink.stroke();
    });

    function finish(event) {
      if (activePointer !== event.pointerId) return;
      activePointer = null;
      paint();
      save();
    }

    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, finish);
    }
    undo.addEventListener('click', () => {
      if (erased) {
        strokes = erased;
        erased = null;
      } else {
        strokes.pop();
      }
      paint();
      save();
    });
    clear.addEventListener('click', () => {
      erased = strokes;
      strokes = [];
      paint();
      save();
      if (!feedback.textContent) feedback.textContent = 'Skizze gelöscht. Du kannst das Löschen rückgängig machen.';
    });

    return { open };
  }

  window.FitSketch = { create: createSketch };
})();
