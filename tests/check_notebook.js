const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../assets/fit-notebook.js'), 'utf8');
const noop = () => {};

function element(properties = {}) {
  const handlers = {};
  return {
    addEventListener(type, handler) { handlers[type] = handler; },
    fire(type, event = {}) { return handlers[type](event); },
    setAttribute: noop,
    ...properties
  };
}

function notebook(storage) {
  const opener = element();
  const window = element({ PointerEvent: class {}, crypto: { randomUUID: () => 'new-local' } });
  const options = [];
  const page = element({ options, add(option) { options.push(option); } });
  const status = element();
  const input = element({ click: noop });
  const load = element();
  const save = element();
  const image = element();
  const files = element({ querySelector: selector => ({
    input, '[data-notebook-load]': load, '[data-notebook-save]': save, '[data-notebook-image]': image
  })[selector] });
  const ink = { clearRect: noop, beginPath: noop, arc: noop, fill: noop };
  const canvas = element({ getContext: () => ink, setPointerCapture: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1400, height: 1860 }) });
  const tools = element({ querySelectorAll: () => [] });
  const controls = { '[data-scroll]': element({checked:false}), canvas, select: page, '[role="status"]': status, '.fit-notebook-backup': files,
    '.fit-notebook-tools': tools, '[data-notebook-erase]': element(), '[data-notebook-undo]': element(),
    '[data-notebook-redo]': element(), '.fit-close': element() };
  const dialog = element({ querySelector: selector => controls[selector], showModal() { this.open = true; }, append: noop });
  const document = { addEventListener: noop, body: { append: noop }, createElement: name =>
    name === 'dialog' ? dialog : element({ click: noop, remove: noop }) };
  const store = { profile: 'test-A' };
  const chapters = [{ id: 'first', title: 'Eins' }, { id: 'second', title: 'Zwei' }];
  let exported, timer;
  vm.runInNewContext(source, {
    document, window, Option: class { constructor(text, value) { Object.assign(this, { text, value }); } },
    Blob, URL: { createObjectURL(blob) { exported = blob; return 'blob:test'; } }, setTimeout(fn) { timer = fn; }, clearTimeout() { timer = null; }
  });
  const notebook = window.FitNotebook.create(opener, storage, store, { chapters, keyOf: value => value });
  opener.fire('click');
  return {
    status, canvas, dialog, pause() { timer(); },
    exportEmptyImage() { image.fire('click'); },
    async importFile(pages, identity = 'test-A') {
      const data = JSON.stringify({ format: 'FiT-Notizbuch', version: 1, identity, pages });
      load.fire('click');
      input.files = [{ size: data.length, text: async () => data }];
      await input.fire('change');
    },
    async exportFile() {
      save.fire('click');
      return JSON.parse(await exported.text());
    },
    switchProfile(identity) { store.profile = identity; notebook.syncProfile(); },
    openPage(id) { page.value = id; page.fire('change'); },
    editAt(x, erase = false, rapid = false) {
      if (erase) {
        const button = { hasAttribute: attribute => attribute === 'data-notebook-erase' };
        tools.fire('click', { target: { closest: () => button } });
      }
      const event = { pointerId: 1, button: 0, pointerType: 'pen', clientX: x, clientY: 1, preventDefault: noop };
      canvas.fire('pointerdown', event);
      canvas.fire('pointerup', { ...event, type: 'pointerup' });
      if (!rapid) window.fire('pagehide');
    }
  };
}

const stroke = (id, x = 1) => ({ id, pen: 0, size: 4, points: [x, 1] });
const key = id => 'fit-notizbuch-v1:test-A:' + id;
const ids = entries => entries.map(entry => entry.id);

async function check() {
  const batches = [];
  const pad = notebook({ getItem: () => null, setItem: (_, data) => batches.push(JSON.parse(data)) });
  const palm = { pointerType: 'touch', pointerId: 2, button: 0, clientY: 100 };
  for (let x = 1; x <= 30; x++) {
    pad.canvas.fire('pointerdown', palm);
    pad.canvas.fire('pointermove', { ...palm, clientY: 50 });
    pad.editAt(x, false, true);
    pad.canvas.fire('pointerup', palm);
  }
  assert.equal(pad.dialog.scrollTop, 0);
  assert.equal(batches.length, 0);
  pad.pause();
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 30);
  const values = new Map();
  const writesBlocked = new Set([key('general'), key('second')]);
  const readsBlocked = new Set();
  let writes = 0;
  const storage = {
    getItem(key) {
      if (readsBlocked.has(key)) throw new Error('Read disabled');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      writes++;
      if (writesBlocked.has(key)) throw new Error('Quota exceeded');
      values.set(key, value);
    }
  };
  const put = (page, entries) => values.set(key(page), JSON.stringify(entries));
  const saved = page => ids(JSON.parse(values.get(key(page))));
  const original = stroke('original', 200);
  const other = stroke('other-tab', 300);
  const incoming = stroke('imported', 400);
  const pages = { general: [incoming], first: [stroke('saved')], second: [stroke('pending')] };
  put('general', [original, stroke('removed-in-other-tab')]);
  const book = notebook(storage);
  book.openPage('second');
  book.exportEmptyImage();
  assert.match(book.status.textContent, /Seite ist leer/);
  await book.importFile(pages);
  assert.deepEqual(saved('first'), ['saved']);
  assert.deepEqual(saved('general'), ['original', 'removed-in-other-tab']);
  assert.match(book.status.textContent, /bis zum Neuladen.*Allgemein.*Zwei/);
  book.openPage('first');
  assert.match(book.status.textContent, /bis zum Neuladen.*Allgemein.*Zwei/);
  book.switchProfile('test-B');
  assert.doesNotMatch(book.status.textContent, /bis zum Neuladen/);
  const attempts = writes;
  await book.importFile(pages);
  assert.match(book.status.textContent, /Profil/);
  assert.equal(writes, attempts);
  book.switchProfile('test-A');

  put('general', [original, other]);
  const backup = await book.exportFile();
  assert.deepEqual(ids(backup.pages.general), ['original', 'other-tab', 'imported']);
  assert.deepEqual(ids(backup.pages.second), ['pending']);
  assert.match(book.status.textContent, /bis zum Neuladen.*Zwei/);
  writesBlocked.delete(key('general'));
  await book.importFile(pages);
  assert.deepEqual(saved('general'), ['original', 'other-tab', 'imported']);
  assert.match(book.status.textContent, /auf diesem Gerät gespeichert/);
  assert.match(book.status.textContent, /bis zum Neuladen.*Zwei/);
  assert.doesNotMatch(book.status.textContent, /Allgemein/);
  writesBlocked.clear();
  await book.importFile(pages);
  assert.deepEqual(saved('second'), ['pending']);
  assert.doesNotMatch(book.status.textContent, /Keine neuen|bis zum Neuladen/);
  const completed = writes;
  await book.importFile(pages);
  assert.equal(writes, completed);
  assert.match(book.status.textContent, /Keine neuen Striche/);
  const reopened = notebook(storage);
  assert.deepEqual(await reopened.exportFile(), backup);

  // An unreadable page must never be overwritten with the imported subset.
  readsBlocked.add(key('first'));
  const unreadable = { first: [stroke('while-unreadable')] };
  await book.importFile(unreadable);
  assert.deepEqual(saved('first'), ['saved']);
  assert.match(book.status.textContent, /bis zum Neuladen.*Eins/);
  readsBlocked.clear();
  await book.importFile(unreadable);
  assert.deepEqual(saved('first'), ['saved', 'while-unreadable']);

  // Reconcile an unsaved erasure and a concurrent addition before retrying.
  book.openPage('general');
  writesBlocked.add(key('general'));
  book.editAt(200, true);
  put('general', [original, other, incoming, stroke('late', 500)]);
  writesBlocked.clear();
  await book.importFile({ general: [incoming] });
  assert.deepEqual(saved('general'), ['other-tab', 'imported', 'late']);

  // A normal pen edit can also flush an import after another tab has changed it.
  writesBlocked.add(key('first'));
  reopened.openPage('first');
  await reopened.importFile({ first: [incoming] });
  put('first', [other]);
  writesBlocked.clear();
  reopened.editAt(600);
  assert.deepEqual(saved('first'), ['other-tab', 'imported', 'new-local']);

  // At capacity the backup stays available and all existing strokes stay intact.
  const full = Array.from({ length: 600 }, (_, i) => stroke(String(i)));
  put('second', full);
  await book.importFile({ second: [incoming] });
  assert.deepEqual(saved('second'), ids(full));
  assert.match(book.status.textContent, /in der Datei geblieben/);
}

check().then(() => console.log('OK: Notizbuch-Import, Speicherfehler, Wiederholen, parallele Änderungen und Profiltrennung.'))
  .catch(error => { console.error(error); process.exitCode = 1; });
