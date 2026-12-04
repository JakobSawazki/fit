const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const fit = require('../assets/fortschritt.js');

function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

const disk = storage();
const first = fit.createStore(disk);
const second = fit.createStore(disk);
const [start, cards, plan] = fit.chapters;
assert.equal(fit.chapterStatus(first.profile, start.id), 'ready');
assert.equal(fit.chapterStatus(first.profile, cards.id), 'locked');
assert.equal(first.complete(cards.id), false);
first.start(cards.id);
assert.equal(first.profile.started, null);
assert.equal(first.signIn(' js ', '2BfW 1'), 'ok');
first.start(start.id);
assert.equal(second.profile.started, start.id);
assert.equal(first.complete(start.id), true);
assert.equal(second.complete(start.id), false);
assert.equal(second.profile.alias, 'JS');
assert.equal(second.profile.schoolClass, '2BFW1');
assert.equal(fit.chapterStatus(second.profile, cards.id), 'ready');
assert.equal(fit.chapterStatus(second.profile, plan.id), 'locked');
const backup = fit.exportProgress(first.profile);
assert.deepEqual(fit.importProgress(backup), first.profile);
assert.equal(fit.importProgress('{"format":"FiT-Lernfortschritt","version":1,"profile":{"alias":"AB","schoolClass":"A","completed":["lernkarten"]}}'), null);
assert.equal(fit.importProgress(' '.repeat(fit.maxFileSize + 1)), null);

assert.equal(second.signIn('xy', '2BfW1'), 'ok');
assert.deepEqual(second.profile.completed, []);
assert.equal(second.restore(backup), 'different');
assert.equal(second.restore('kaputt'), 'invalid');
second.signOut();
assert.deepEqual(second.profile.completed, []);
assert.equal(second.restore(backup), 'ok');
assert.deepEqual(second.profile.completed, [start.id]);

for (const chapter of fit.chapters.slice(1)) {
  assert.equal(fit.currentChapter(second.profile).id, chapter.id);
  const page = fs.readFileSync(path.join(__dirname, '../kapitel', chapter.id + '.html'), 'utf8');
  assert.match(page, /data-fit-check/);
  second.start(chapter.id);
  assert.equal(fit.chapterStatus(second.profile, chapter.id), 'started');
  assert.equal(second.complete(chapter.id), true);
}
assert.equal(fit.currentChapter(second.profile), null);
assert.equal(second.restore(backup), 'ok');
assert.equal(second.profile.completed.length, fit.chapters.length);
assert.equal(second.signIn('xy', '2BfW1'), 'ok');
assert.deepEqual(second.profile.completed, []);
second.signOut();
assert.deepEqual(second.profile.completed, []);

const blockedStorage = fit.createStore({
  getItem: () => null,
  setItem: () => { throw new Error('Storage disabled'); }
});
assert.equal(blockedStorage.signIn('AB', '2BfW2'), 'ok');
assert.equal(blockedStorage.durable, false);
assert.equal(blockedStorage.complete(start.id), true);
assert.equal(blockedStorage.profile.completed[0], start.id);
assert.equal(fit.normalizeIdentity('<script>', 'x'), null);
console.log('OK: Reihenfolge, Wiederaufnahme, getrennte Profile, JSON-Sicherung und Laden, ungültige Daten und Speicherausfall.');
