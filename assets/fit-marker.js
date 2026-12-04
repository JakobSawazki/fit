(() => {
  'use strict';

  const colors = { yellow: 'Gelb', mint: 'Türkis', coral: 'Koralle', green: 'Grün' };
  const maxSpans = 160;
  const markerIcon = '<path d="m6 14 9-9 4 4-9 9H6zm-2 6h13M12 8l4 4"/>';
  const eraserIcon = '<path d="m3 14 8-9 8 7-6 7H8zm5-5 8 7m-3 3h8"/>';
  const undoIcon = '<path d="m9 6-5 5 5 5m-5-5h10a5 5 0 0 1 5 5v2"/>';
  const icon = path => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  const hasColor = color => Object.hasOwn(colors, color);

  function textNodes(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  function fingerprint(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
    return (hash >>> 0).toString(36);
  }

  function changeSpans(spans, start, end, color) {
    const remaining = [];
    for (const [left, right, shade] of spans) {
      if (left < start) remaining.push([left, Math.min(right, start), shade]);
      if (right > end) remaining.push([Math.max(left, end), right, shade]);
    }
    if (hasColor(color)) remaining.push([start, end, color]);
    remaining.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const span of remaining) {
      const last = merged.at(-1);
      if (last && last[1] === span[0] && last[2] === span[2]) last[1] = span[1];
      else merged.push(span);
    }
    return merged;
  }

  function paint(element, spans) {
    for (const mark of element.querySelectorAll('mark[data-fit-mark]')) mark.replaceWith(...mark.childNodes);
    element.normalize();
    let offset = 0;
    for (const node of textNodes(element)) {
      const left = offset;
      offset += node.length;
      const overlaps = spans.filter(([start, end]) => left < end && offset > start);
      if (!overlaps.length) continue;
      const fragment = document.createDocumentFragment();
      let cursor = 0;
      for (const [start, end, color] of overlaps) {
        const from = Math.max(start - left, 0);
        const to = Math.min(end - left, node.length);
        if (from > cursor) fragment.append(node.data.slice(cursor, from));
        const mark = document.createElement('mark');
        mark.dataset.fitMark = color;
        mark.textContent = node.data.slice(from, to);
        fragment.append(mark);
        cursor = to;
      }
      if (cursor < node.length) fragment.append(node.data.slice(cursor));
      node.replaceWith(fragment);
    }
  }

  function rangeOffsets(range, element) {
    if (!range.intersectsNode(element) || !element.getClientRects().length) return null;
    let offset = 0;
    let start;
    let end;
    for (const node of textNodes(element)) {
      if (range.intersectsNode(node)) {
        const from = range.startContainer === node ? range.startOffset : 0;
        const to = range.endContainer === node ? range.endOffset : node.length;
        if (to > from) {
          start ??= offset + from;
          end = offset + to;
        }
      }
      offset += node.length;
    }
    if (start === undefined) return null;
    const excerpt = element.textContent.slice(start, end);
    if (!excerpt.trim()) return null;
    return [start + excerpt.length - excerpt.trimStart().length, end - (excerpt.length - excerpt.trimEnd().length)];
  }

  function create(lesson, storage, chapterId) {
    const targets = new Map();
    for (const block of lesson.querySelectorAll('[data-fit-block]')) {
      const elements = [...block.querySelectorAll('h2, h3, p, li')]
        .filter(element => !element.closest('[data-fit-game], [data-fit-sketch], form, [role="status"], .fit-block-label'))
        .filter(element => element.textContent.trim() && !element.querySelector('h2, h3, p, li'));
      elements.forEach((element, index) => {
        element.setAttribute('data-fit-markable', '');
        targets.set(block.id + ':' + index + ':' + fingerprint(element.textContent), element);
      });
    }

    const toolbar = document.createElement('div');
    toolbar.className = 'fit-marker';
    toolbar.innerHTML = `<div class="fit-marker-tools" role="group" aria-label="Textmarker">
      <button type="button" class="fit-marker-button" data-marker-mode="" aria-label="Marker ausschalten" title="Marker ausschalten">${icon(markerIcon)}</button>
      <button type="button" class="fit-marker-button" data-marker-mode="yellow" aria-label="Gelb" title="Gelb"><span class="fit-marker-color" aria-hidden="true"></span></button>
      <button type="button" class="fit-marker-button" data-marker-mode="mint" aria-label="Türkis" title="Türkis"><span class="fit-marker-color" aria-hidden="true"></span></button>
      <button type="button" class="fit-marker-button" data-marker-mode="coral" aria-label="Koralle" title="Koralle"><span class="fit-marker-color" aria-hidden="true"></span></button>
      <button type="button" class="fit-marker-button" data-marker-mode="green" aria-label="Grün" title="Grün"><span class="fit-marker-color" aria-hidden="true"></span></button>
      <button type="button" class="fit-marker-button" data-marker-mode="erase" aria-label="Radierer" title="Radierer">${icon(eraserIcon)}</button>
      <button type="button" class="fit-marker-button" data-marker-undo aria-label="Letzte Markeraktion rückgängig" title="Letzte Markeraktion rückgängig" disabled>${icon(undoIcon)}</button>
    </div>
    <p class="fit-marker-hint"></p><span class="fit-marker-status" role="status"></span>`;
    lesson.querySelector('.fit-blocks').prepend(toolbar);
    const status = toolbar.querySelector('[role="status"]');
    const hint = toolbar.querySelector('.fit-marker-hint');
    const undo = toolbar.querySelector('[data-marker-undo]');
    const modes = [...toolbar.querySelectorAll('[data-marker-mode]')];
    const unsaved = new Map();
    let key;
    let saved = {};
    let previous;
    let mode = '';
    let drag;
    let mouseStart;

    function read() {
      if (unsaved.has(key)) return unsaved.get(key);
      const result = {};
      try {
        const raw = JSON.parse(storage?.getItem(key) ?? 'null');
        for (const [id, element] of targets) {
          const spans = raw?.[id];
          if (!Array.isArray(spans) || spans.length > maxSpans) continue;
          let last = 0;
          result[id] = spans.filter(span => {
            if (!Array.isArray(span)) return false;
            const [start, end, color] = span;
            if (!Number.isInteger(start) || !Number.isInteger(end) || start < last ||
                start >= end || end > element.textContent.length || !hasColor(color)) return false;
            last = end;
            return true;
          }).map(([start, end, color]) => [start, end, color]);
          if (!result[id].length) delete result[id];
        }
      } catch {
        // An unavailable or damaged entry leaves the chapter text usable.
      }
      return result;
    }

    function repaint(before, after) {
      for (const [id, element] of targets) {
        if (JSON.stringify(before[id]) !== JSON.stringify(after[id])) paint(element, after[id] ?? []);
      }
    }

    function write(next, message) {
      const before = saved;
      saved = next;
      repaint(before, next);
      try {
        if (!storage) throw new Error('Storage unavailable');
        storage.setItem(key, JSON.stringify(next));
        unsaved.delete(key);
        status.textContent = message;
      } catch {
        unsaved.set(key, next);
        status.textContent = message + ' Dauerhaftes Speichern ist in diesem Browser gerade nicht möglich.';
      }
      undo.disabled = !previous;
    }

    function setMode(next) {
      mode = next;
      lesson.classList.toggle('fit-marker-active', Boolean(mode));
      lesson.dataset.markerMode = mode;
      for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.markerMode === mode));
      hint.textContent = mode === 'erase' ? 'Über eine Markierung ziehen oder sie antippen.' :
        mode ? colors[mode] + ' aktiv. Zieh über den Text. Zum Scrollen kannst du den Marker ausschalten.' :
          'Wähle eine Farbe und zieh über den Text.';
    }

    function edit(ranges) {
      const current = read();
      const next = { ...current };
      for (const [id, [start, end]] of ranges) {
        const spans = changeSpans(current[id] ?? [], start, end, mode);
        if (spans.length > maxSpans) {
          status.textContent = 'Dieser Absatz enthält zu viele einzelne Markierungen.';
          return;
        }
        if (spans.length) next[id] = spans;
        else delete next[id];
      }
      if (JSON.stringify(current) === JSON.stringify(next)) return;
      previous = current;
      write(next, mode === 'erase' ? 'Markierung entfernt.' : 'Text markiert.');
    }

    function applySelection(clickedMark) {
      if (!mode || lesson.hidden) return;
      const selection = window.getSelection();
      if (selection?.rangeCount && !selection.isCollapsed) {
        const range = selection.getRangeAt(0);
        if (!lesson.contains(range.startContainer) || !lesson.contains(range.endContainer)) return;
        const ranges = [];
        for (const [id, element] of targets) {
          const offsets = rangeOffsets(range, element);
          if (offsets) ranges.push([id, offsets]);
        }
        if (!ranges.length) return;
        selection.removeAllRanges();
        edit(ranges);
      } else if (mode === 'erase' && clickedMark) {
        for (const [id, element] of targets) {
          if (!element.contains(clickedMark)) continue;
          const range = document.createRange();
          range.selectNodeContents(clickedMark);
          const offsets = rangeOffsets(range, element);
          if (offsets) edit([[id, offsets]]);
          break;
        }
      }
    }

    function caretAt(x, y) {
      const anchor = document.caretPositionFromPoint?.(x, y);
      const fallback = anchor ? null : document.caretRangeFromPoint?.(x, y);
      const node = anchor?.offsetNode ?? fallback?.startContainer;
      const offset = anchor?.offset ?? fallback?.startOffset;
      if (node?.nodeType !== Node.TEXT_NODE || !node.parentElement.closest('[data-fit-markable]') ||
          !lesson.contains(node)) return null;
      return { node, offset };
    }

    function extendDrag(event) {
      const point = caretAt(event.clientX, event.clientY);
      if (point) window.getSelection()?.setBaseAndExtent(drag.start.node, drag.start.offset, point.node, point.offset);
    }

    toolbar.addEventListener('click', event => {
      const button = event.target.closest('[data-marker-mode]');
      if (!button) return;
      setMode(mode === button.dataset.markerMode ? '' : button.dataset.markerMode);
    });
    undo.addEventListener('click', () => {
      if (!previous) return;
      if (JSON.stringify(read()) !== JSON.stringify(saved)) {
        refresh();
        status.textContent = 'Die Markierungen wurden in einem anderen Tab geändert.';
        return;
      }
      const snapshot = previous;
      previous = undefined;
      write(snapshot, 'Letzte Markeraktion rückgängig gemacht.');
    });

    lesson.addEventListener('pointerdown', event => {
      const area = event.target.closest('[data-fit-markable]');
      if (!mode || !area || event.button !== 0 || !event.isPrimary || event.target.closest('a, button')) return;
      if (event.pointerType === 'mouse') {
        mouseStart = event.pointerId;
        return;
      }
      const start = caretAt(event.clientX, event.clientY);
      if (!start) return;
      event.preventDefault();
      area.setPointerCapture(event.pointerId);
      drag = { start, id: event.pointerId, mark: event.target.closest('mark[data-fit-mark]') };
      window.getSelection()?.collapse(start.node, start.offset);
    });
    lesson.addEventListener('pointermove', event => {
      if (drag?.id === event.pointerId) extendDrag(event);
    });
    document.addEventListener('pointerup', event => {
      if (drag?.id === event.pointerId) {
        extendDrag(event);
        const mark = drag.mark;
        drag = undefined;
        applySelection(mark);
      } else if (mouseStart === event.pointerId) {
        mouseStart = undefined;
        const mark = event.target.closest?.('mark[data-fit-mark]');
        requestAnimationFrame(() => applySelection(mark));
      }
    });
    document.addEventListener('pointercancel', event => {
      if (drag?.id === event.pointerId) {
        drag = undefined;
        window.getSelection()?.removeAllRanges();
      }
      if (mouseStart === event.pointerId) mouseStart = undefined;
    });
    lesson.addEventListener('keydown', event => {
      if (event.key === 'Escape' && mode) {
        setMode('');
        window.getSelection()?.removeAllRanges();
      }
    });
    document.addEventListener('keyup', event => {
      if (event.key === 'Shift' && !document.querySelector('dialog[open]')) applySelection();
    });

    function refresh() {
      const next = read();
      if (JSON.stringify(saved) === JSON.stringify(next)) return;
      repaint(saved, next);
      saved = next;
      previous = undefined;
      undo.disabled = true;
    }

    window.addEventListener('storage', event => {
      if (event.key === key || event.key === null) {
        if (!drag && mouseStart === undefined) refresh();
        previous = undefined;
        undo.disabled = true;
      }
    });

    return {
      open(identity) {
        const nextKey = 'fit-marker-v1:' + encodeURIComponent(identity) + ':' + chapterId;
        if (key === nextKey) return;
        if (mode) window.getSelection()?.removeAllRanges();
        drag = undefined;
        mouseStart = undefined;
        key = nextKey;
        previous = undefined;
        undo.disabled = true;
        status.textContent = '';
        setMode('');
        refresh();
      }
    };
  }

  window.FitMarker = { create };
})();
