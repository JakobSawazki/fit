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
assert.deepEqual(fit.blockSteps.map(step => step.id), ['beispiel', 'aufgabe', 'transfer', 'kapitelcheck']);
function finishPractice(store, id) {
  for (let index = 0; index < fit.practiceBlocks; index++) {
    assert.equal(store.finishBlock(id, index), true);
  }
}
const blankRecord = fit.exportLearningRecord(first.profile);
assert.match(blankRecord, /0 von 28 Lernblöcken/);
assert.match(blankRecord, /Noch kein Kapitel abgeschlossen/);
assert.match(blankRecord, /Als Nächstes: Anfangen und ein Ziel setzen · Lesen/);
assert.equal(fit.chapterStatus(first.profile, start.id), 'ready');
assert.equal(fit.chapterStatus(first.profile, cards.id), 'locked');
assert.equal(first.complete(cards.id), false);
first.start(cards.id);
assert.equal(first.profile.started, null);
assert.equal(first.signIn(' js ', '2BfW 1'), 'ok');
first.start(start.id);
assert.equal(second.profile.started, start.id);
assert.equal(first.complete(start.id), false);
assert.equal(first.finishBlock(start.id, 1), false);
assert.equal(first.finishBlock(cards.id, 0), false);
assert.equal(first.finishBlock(start.id, -1), false);
assert.equal(first.finishBlock(start.id, 0), true);
assert.match(fit.exportLearningRecord(first.profile), /Als Nächstes: Anfangen und ein Ziel setzen · Üben/);
assert.equal(first.finishBlock(start.id, 0), false);
assert.equal(fit.blockProgress(second.profile, start.id), 1);
assert.deepEqual(fit.learningPoints(second.profile), {
  done: 1, total: 28, xp: 25, level: 1, floor: 0, next: 100, ep: 0, epGoal: 35
});
const midway = fit.exportProgress(second.profile);
assert.equal(fit.importProgress(midway).blocks, 1);
const restored = fit.createStore(storage());
assert.equal(restored.restore(midway), 'ok');
assert.equal(restored.finishBlock(start.id, 2), false);
assert.equal(restored.finishBlock(start.id, 1), true);
assert.equal(restored.restore(midway), 'ok');
assert.equal(restored.profile.blocks, 2);
assert.equal(first.finishBlock(start.id, 1), true);
assert.equal(first.finishBlock(start.id, 2), true);
assert.equal(first.finishBlock(start.id, 3), false);
assert.equal(first.complete(start.id), true);
assert.equal(fit.blockProgress(second.profile, start.id), 4);
assert.equal(second.profile.blocks, 0);
assert.equal(second.complete(start.id), false);
assert.deepEqual(fit.learningPoints(second.profile), {
  done: 4, total: 28, xp: 100, level: 2, floor: 100, next: 300, ep: 5, epGoal: 35
});
assert.ok(second.profile.completedAt[start.id] > 0);
assert.equal(second.profile.alias, 'JS');
assert.equal(second.profile.schoolClass, '2BFW1');
assert.equal(fit.chapterStatus(second.profile, cards.id), 'ready');
assert.equal(fit.chapterStatus(second.profile, plan.id), 'locked');
const backup = fit.exportProgress(first.profile);
assert.deepEqual(fit.importProgress(backup), first.profile);
const oldBackup = JSON.parse(backup);
delete oldBackup.profile.blocks;
delete oldBackup.profile.completedAt;
assert.deepEqual(fit.importProgress(JSON.stringify(oldBackup)).completedAt, {});
assert.equal(fit.learningPoints(fit.importProgress(JSON.stringify(oldBackup))).ep, 5);
assert.equal(fit.importProgress(JSON.stringify(oldBackup)).blocks, 0);
const legacyStore = fit.createStore({
  getItem: () => JSON.stringify({ version: 1, active: 'JS@2BFW1', profiles: { 'JS@2BFW1': oldBackup.profile } })
});
assert.deepEqual(legacyStore.profile.completed, [start.id]);
assert.equal(legacyStore.profile.blocks, 0);
assert.equal(fit.importProgress(JSON.stringify({ ...oldBackup, profile: { ...oldBackup.profile, blocks: 4 } })), null);
assert.equal(fit.importProgress(JSON.stringify({ ...oldBackup, profile: { ...oldBackup.profile, blocks: 1 } })), null);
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
const originalDate = second.profile.completedAt[start.id];
assert.equal(second.restore(JSON.stringify(oldBackup)), 'ok');
assert.equal(second.profile.completedAt[start.id], originalDate);
const earlierBackup = JSON.parse(backup);
earlierBackup.profile.completedAt[start.id] = originalDate - 1000;
earlierBackup.profile.completedAt[cards.id] = originalDate;
assert.equal(second.restore(JSON.stringify(earlierBackup)), 'ok');
assert.equal(second.restore(backup), 'ok');
assert.deepEqual(second.profile.completedAt, { [start.id]: originalDate - 1000 });
assert.equal(fit.learningPoints(second.profile).ep, 5);
const record = fit.exportLearningRecord(second.profile);
assert.match(record, /4 von 28 Lernblöcken/);
assert.match(record, /5 von 35 EP/);
assert.match(record, /- Anfangen und ein Ziel setzen \(/);
assert.doesNotMatch(record, /2BFW1|Notizbuch|fit-lernfortschritt/);
assert.match(record, /Welches konkrete Beispiel bringe ich mit/);
assert.match(fit.exportLearningRecord(fit.importProgress(JSON.stringify(oldBackup))), /- Anfangen und ein Ziel setzen\r\n/);

for (const chapter of fit.chapters.slice(1)) {
  assert.equal(fit.currentChapter(second.profile).id, chapter.id);
  const page = fs.readFileSync(path.join(__dirname, '../kapitel', chapter.id + '.html'), 'utf8');
  assert.match(page, /data-fit-check/);
  second.start(chapter.id);
  assert.equal(fit.chapterStatus(second.profile, chapter.id), 'started');
  assert.equal(second.complete(chapter.id), false);
  finishPractice(second, chapter.id);
  assert.equal(second.complete(chapter.id), true);
}
assert.equal(fit.currentChapter(second.profile), null);
assert.match(fit.exportLearningRecord(second.profile), /Der Lernpfad ist abgeschlossen/);
assert.deepEqual(fit.learningPoints(second.profile), {
  done: 28, total: 28, xp: 700, level: 5, floor: 700, next: null, ep: 35, epGoal: 35
});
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
finishPractice(blockedStorage, start.id);
assert.equal(blockedStorage.complete(start.id), true);
assert.equal(blockedStorage.profile.completed[0], start.id);
assert.equal(fit.normalizeIdentity('<script>', 'x'), null);
console.log('OK: Block- und Kapitelsperren, Wiederaufnahme, alte und neue JSON-Sicherungen, Profiltrennung und Speicherausfall.');
