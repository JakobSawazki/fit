(() => {
  'use strict';

  const chapters = Object.freeze([
    {
      "id": "start",
      "title": "Anfangen und ein Ziel setzen",
      "short": "Anfangen",
      "minutes": 12,
      "teaser": "Mach aus einem großen Thema einen ersten Schritt, den du sofort ausprobieren kannst."
    },
    {
      "id": "lernkarten",
      "title": "Mit Lernkarten lernen",
      "short": "Lernkarten",
      "minutes": 18,
      "teaser": "Schreibe drei gute Fragen und prüfe dein Wissen ohne Vorlage."
    },
    {
      "id": "wochenplan",
      "title": "Deine Lernwoche planen",
      "short": "Wochenplan",
      "minutes": 18,
      "teaser": "Verteile Aufgaben und Wiederholungen auf Zeitfenster, die in deinen Alltag passen."
    },
    {
      "id": "ordnen",
      "title": "Wissen sichtbar machen",
      "short": "Wissen ordnen",
      "minutes": 20,
      "teaser": "Ordne ein Thema als Mindmap oder als Ablauf und erkläre einen Zusammenhang."
    },
    {
      "id": "motivation",
      "title": "Bei einer Hürde weiterarbeiten",
      "short": "Dranbleiben",
      "minutes": 15,
      "teaser": "Entwickle einen Wenn-dann-Plan, der in einem schwierigen Moment hilft."
    },
    {
      "id": "klassenarbeit",
      "title": "Für eine Klassenarbeit üben",
      "short": "Klassenarbeit",
      "minutes": 22,
      "teaser": "Kombiniere Lernkarten, Wochenplan und Probeaufgaben zu einer Vorbereitung."
    },
    {
      "id": "portfolio",
      "title": "Den Fortschritt zeigen",
      "short": "Lernrückblick",
      "minutes": 16,
      "teaser": "Wähle einen Beleg für deinen Fortschritt und bereite eine konkrete Frage vor."
    }
  ].map(Object.freeze));
  const storageKey = 'fit-lernfortschritt-v1';
  const blockSteps = Object.freeze([
    Object.freeze({ id: 'beispiel', label: 'Lesen' }),
    Object.freeze({ id: 'aufgabe', label: 'Üben' }),
    Object.freeze({ id: 'transfer', label: 'Selbst anwenden' }),
    Object.freeze({ id: 'kapitelcheck', label: 'Abschluss' })
  ]);
  const totalBlocks = blockSteps.length;
  const practiceBlocks = totalBlocks - 1;
  const xpPerBlock = 25;
  const epPerChapter = 5;
  const levelThresholds = [0, 100, 300, 500, chapters.length * totalBlocks * xpPerBlock];
  const guest = { alias: '', schoolClass: '' };
  const maxProfiles = 100;
  const maxFileSize = 16384;
  const guestKey = '';
  const chapterIds = chapters.map(chapter => chapter.id);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const blank = identity => ({ ...identity, completed: [], started: null, blocks: 0, completedAt: {} });
  const keyOf = ({ alias, schoolClass }) => alias ? alias + '@' + schoolClass : guestKey;

  function normalizeIdentity(alias, schoolClass) {
    if (typeof alias !== 'string' || typeof schoolClass !== 'string') return null;
    const cleanAlias = alias.normalize('NFKC').trim().toUpperCase();
    const cleanClass = schoolClass.normalize('NFKC').replace(/\s+/gu, '').toUpperCase();
    const identifier = /^[\p{Lu}\d][\p{Lu}\d._-]{0,15}$/u;
    return identifier.test(cleanAlias) && identifier.test(cleanClass)
      ? { alias: cleanAlias, schoolClass: cleanClass }
      : null;
  }

  function currentChapter(profile) {
    return chapters[profile.completed.length] ?? null;
  }

  function chapterStatus(profile, id) {
    const index = chapterIds.indexOf(id);
    if (index < 0 || index > profile.completed.length) return 'locked';
    if (index < profile.completed.length) return 'completed';
    return profile.started === id ? 'started' : 'ready';
  }

  function blockProgress(profile, id) {
    const status = chapterStatus(profile, id);
    if (status === 'completed') return totalBlocks;
    return status === 'locked' ? 0 : profile.blocks;
  }

  function learningPoints(profile) {
    const done = profile.completed.length * totalBlocks + profile.blocks;
    const total = chapters.length * totalBlocks;
    const xp = done * xpPerBlock;
    const level = levelThresholds.findLastIndex(threshold => xp >= threshold) + 1;
    return {
      done, total, xp, level, floor: levelThresholds[level - 1],
      next: levelThresholds[level] ?? null,
      ep: profile.completed.length * epPerChapter,
      epGoal: chapters.length * epPerChapter
    };
  }

  function exportLearningRecord(profile) {
    const { done, total, xp, level, ep, epGoal } = learningPoints(profile);
    const current = currentChapter(profile);
    const completed = chapters.slice(0, profile.completed.length).map(chapter => {
      const timestamp = profile.completedAt[chapter.id];
      const date = timestamp ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(timestamp) : '';
      return '- ' + chapter.title + (date ? ' (' + date + ')' : '');
    });
    return [
      'FiT · Mein Lernnachweis',
      '',
      done + ' von ' + total + ' Lernblöcken erledigt',
      completed.length + ' von ' + chapters.length + ' Kapiteln abgeschlossen',
      xp + ' Lern-XP · Level ' + level + ' · ' + ep + ' von ' + epGoal + ' EP',
      '',
      'Abgeschlossene Kapitel',
      ...(completed.length ? completed : ['Noch kein Kapitel abgeschlossen.']),
      '',
      current ? 'Als Nächstes: ' + current.title + ' · ' + blockSteps[profile.blocks].label : 'Der Lernpfad ist abgeschlossen.',
      '',
      'Für das Gespräch',
      'Was hat mir beim Lernen geholfen?',
      '',
      'Welches konkrete Beispiel bringe ich mit?',
      '',
      'Was nehme ich mir als Nächstes vor?',
      '',
      'Die Punkte zeigen den Lernfortschritt. Die Note besprichst du mit deiner Lehrkraft.',
      ''
    ].join('\r\n');
  }

  function readProfile(profile) {
    if (!profile || !Array.isArray(profile.completed) || profile.completed.length > chapters.length) return null;
    const identity = profile.alias === '' && profile.schoolClass === ''
      ? guest
      : normalizeIdentity(profile.alias, profile.schoolClass);
    if (!identity || !profile.completed.every((id, i) => id === chapterIds[i])) return null;
    const started = profile.started ?? null;
    if (started !== null && started !== chapterIds[profile.completed.length]) return null;
    // Existing profiles and backups have no block counter.
    const blocks = profile.blocks === undefined ? 0 : profile.blocks;
    if (!Number.isInteger(blocks) || blocks < 0 || blocks > practiceBlocks || (blocks > 0 && !started)) return null;
    const completedAt = {};
    for (const id of profile.completed) {
      const timestamp = profile.completedAt?.[id];
      if (Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= 8.64e15) {
        completedAt[id] = timestamp;
      }
    }
    return { ...identity, completed: [...profile.completed], started, blocks, completedAt };
  }

  function initialState() {
    return { version: 1, active: guestKey, profiles: { [guestKey]: blank(guest) } };
  }

  function readState(raw) {
    if (typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.version !== 1 || typeof parsed.active !== 'string' || !parsed.profiles) return null;
      const entries = Object.entries(parsed.profiles);
      if (entries.length > maxProfiles) return null;
      const state = initialState();
      for (const [key, value] of entries) {
        const profile = readProfile(value);
        if (!profile || keyOf(profile) !== key) return null;
        state.profiles[key] = profile;
      }
      if (!own(state.profiles, parsed.active)) return null;
      state.active = parsed.active;
      return state;
    } catch {
      return null;
    }
  }

  function exportProgress(profile) {
    return JSON.stringify({ format: 'FiT-Lernfortschritt', version: 1, profile }, null, 2);
  }

  function importProgress(raw) {
    if (typeof raw !== 'string' || raw.length > maxFileSize) return null;
    try {
      const saved = JSON.parse(raw);
      return saved?.format === 'FiT-Lernfortschritt' && saved.version === 1
        ? readProfile(saved.profile)
        : null;
    } catch {
      return null;
    }
  }

  function createStore(storage) {
    let state = initialState();
    let durable = Boolean(storage);
    let unsaved = false;

    function sync() {
      if (!storage || unsaved) return;
      try {
        const raw = storage.getItem(storageKey);
        state = readState(raw) ?? initialState();
      } catch {
        durable = false;
      }
    }

    function commit() {
      try {
        if (!storage) return;
        storage.setItem(storageKey, JSON.stringify(state));
        durable = true;
        unsaved = false;
      } catch {
        durable = false;
        unsaved = true;
      }
    }

    function active() {
      return state.profiles[state.active];
    }

    function activate(identity) {
      const key = keyOf(identity);
      if (!own(state.profiles, key)) {
        if (Object.keys(state.profiles).length >= maxProfiles) return false;
        state.profiles[key] = blank(identity);
      }
      state.active = key;
      return true;
    }

    return {
      get durable() { return durable; },
      get profile() { sync(); return readProfile(active()); },
      signIn(alias, schoolClass) {
        const identity = normalizeIdentity(alias, schoolClass);
        if (!identity) return 'invalid';
        sync();
        if (!activate(identity)) return 'full';
        commit();
        return 'ok';
      },
      signOut() {
        sync();
        state.active = guestKey;
        commit();
      },
      start(id) {
        sync();
        const profile = active();
        if (currentChapter(profile)?.id === id && profile.started !== id) {
          profile.started = id;
          commit();
        }
      },
      finishBlock(id, index) {
        sync();
        const profile = active();
        if (currentChapter(profile)?.id !== id || profile.blocks !== index || index >= practiceBlocks) return false;
        profile.started = id;
        profile.blocks++;
        commit();
        return true;
      },
      complete(id) {
        sync();
        const profile = active();
        if (currentChapter(profile)?.id !== id || profile.blocks !== practiceBlocks) return false;
        profile.completed.push(id);
        profile.completedAt[id] = Date.now();
        profile.started = null;
        profile.blocks = 0;
        commit();
        return true;
      },
      restore(raw) {
        const incoming = importProgress(raw);
        if (!incoming) return 'invalid';
        sync();
        const incomingKey = keyOf(incoming);
        if (state.active && incomingKey !== state.active) return 'different';
        if (!activate(incoming)) return 'full';
        const local = active();
        if (incoming.completed.length > local.completed.length) {
          local.completed = incoming.completed;
          local.started = incoming.started;
          local.blocks = incoming.blocks;
        } else if (incoming.completed.length === local.completed.length) {
          local.started ??= incoming.started;
          local.blocks = Math.max(local.blocks, incoming.blocks);
        }
        for (const [id, timestamp] of Object.entries(incoming.completedAt)) {
          local.completedAt[id] = Math.min(local.completedAt[id] ?? timestamp, timestamp);
        }
        commit();
        return 'ok';
      }
    };
  }

  const fit = { chapters, storageKey, maxFileSize, keyOf, createStore, normalizeIdentity,
    currentChapter, chapterStatus, blockProgress, blockSteps, practiceBlocks, totalBlocks,
    exportProgress, importProgress, learningPoints, exportLearningRecord, xpPerBlock, epPerChapter };
  if (typeof module !== 'undefined' && module.exports) module.exports = fit;
  else window.Fit = fit;
})();
