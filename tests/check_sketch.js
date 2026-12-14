const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = { PointerEvent: class PointerEvent {} };
const source = fs.readFileSync(path.join(__dirname, '../assets/skizze.js'), 'utf8');
vm.runInNewContext(source, { window });

function element(properties = {}) {
  const handlers = {};
  return {
    ...properties,
    addEventListener(type, handler) { handlers[type] = handler; },
    fire(type, payload = {}) { handlers[type](payload); }
  };
}

function board(storage) {
  const nothing = () => {};
  const context = {
    beginPath: nothing, clearRect: nothing, arc: nothing, fill: nothing,
    moveTo: nothing, lineTo: nothing, stroke: nothing
  };
  const canvas = element({
    width: 840,
    height: 320,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 30, top: 20, width: 420, height: 160 }),
    setPointerCapture() {}
  });
  const undo = element();
  const clear = element();
  const touch = element();
  const controls = { '[data-sketch-touch]': touch, canvas, '[data-sketch-undo]': undo, '[data-sketch-clear]': clear,
    '[data-sketch-feedback]': element() };
  const drawing = window.FitSketch.create({ querySelector: selector => controls[selector] }, storage, 'start');
  return { touch, drawing, canvas, undo, clear };
}

const values = new Map();
const storage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key)
};
function pointer(id, pointerType, x, y) {
  return { pointerId: id, pointerType, clientX: x, clientY: y, button: 0, preventDefault() {} };
}

const first = board(storage);
first.drawing.open('AB@2BFW1');
assert.equal(first.undo.disabled, true);
first.canvas.fire('pointerdown', pointer(1, 'pen', 50, 40));
first.canvas.fire('pointerdown', pointer(2, 'touch', 180, 90));
first.canvas.fire('pointermove', pointer(2, 'touch', 190, 100));
first.canvas.fire('pointermove', pointer(1, 'pen', 70, 50));
first.canvas.fire('pointerup', pointer(1, 'pen', 70, 50));
const [key] = values.keys();
assert.deepEqual(JSON.parse(values.get(key)), [[[40, 40], [80, 60]]]);

const reopened = board(storage);
reopened.drawing.open('AB@2BFW1');
assert.equal(reopened.undo.disabled, false);
reopened.canvas.fire('pointerdown', pointer(2, 'touch', 45, 50));
assert.equal(reopened.undo.disabled, false);
reopened.touch.checked = true;
reopened.canvas.fire('pointerdown', pointer(3, 'touch', 45, 50));
reopened.canvas.fire('pointerup', pointer(3, 'touch', 45, 50));
assert.equal(JSON.parse(values.get(key)).length, 2);
reopened.clear.fire('click');
assert.equal(values.has(key), false);
reopened.undo.fire('click');
assert.equal(JSON.parse(values.get(key)).length, 2);
reopened.undo.fire('click');
assert.equal(JSON.parse(values.get(key)).length, 1);

reopened.drawing.open('CD@2BFW1');
assert.equal(reopened.undo.disabled, true);
reopened.drawing.open('AB@2BFW1');
assert.equal(reopened.undo.disabled, false);
console.log('OK: synthetische Stift- und Touch-Ereignisse, Koordinaten, Speichern, Rückgängig und Profiltrennung.');
