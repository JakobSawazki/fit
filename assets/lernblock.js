
(() => {
  'use strict';

  function createGame(element, onChange) {
    const choices = [...element.querySelectorAll('[data-game-choice]')];
    const slots = [...element.querySelectorAll('[data-game-slot]')];
    const solution = slots.map(slot => Number(slot.dataset.gameSlot));
    const undo = element.querySelector('[data-game-undo]');
    const check = element.querySelector('[data-game-check]');
    const feedback = element.querySelector('[data-game-feedback]');
    let picks = [];
    let solved = false;
    let done = false;
    let retry = false;

    function display() {
      slots.forEach((slot, index) => {
        const isNext = !solved && index === picks.length;
        const prompt = isNext ? (retry ? 'Hier erneut versuchen' : 'Hier einsetzen') : 'Noch leer';
        slot.textContent = choices[picks[index]]?.textContent ?? prompt;
        slot.classList.toggle('is-filled', picks[index] !== undefined);
        slot.classList.toggle('is-next', isNext);
      });
      choices.forEach((choice, index) => {
        choice.disabled = solved || picks.length === slots.length || picks.includes(index);
      });
      undo.disabled = solved || !picks.length;
      check.disabled = solved || picks.length !== slots.length;
      onChange();
    }

    choices.forEach((choice, index) => {
      choice.addEventListener('click', event => {
        if (picks.length === slots.length || solved || picks.includes(index)) return;
        picks.push(index);
        retry = false;
        feedback.textContent = '';
        display();
        if (event.detail === 0) (choices.find(button => !button.disabled) ?? check).focus();
      });
    });

    undo.addEventListener('click', event => {
      const removed = picks.pop();
      retry = false;
      feedback.textContent = '';
      display();
      if (event.detail === 0 && undo.disabled) choices[removed]?.focus();
    });

    check.addEventListener('click', event => {
      if (picks.length !== solution.length || solved) return;
      solved = picks.every((pick, index) => pick === solution[index]);
      if (solved) {
        feedback.textContent = 'Richtig! Hake die Übung unten ab.';
      } else {
        const firstWrong = picks.findIndex((pick, index) => pick !== solution[index]);
        picks.length = firstWrong;
        retry = true;
        const retained = firstWrong === 1 ? 'Die erste Zeile stimmt. ' :
          firstWrong > 1 ? 'Die ersten ' + firstWrong + ' Zeilen stimmen. ' : '';
        feedback.textContent = retained + 'Wähle ab Zeile ' + (firstWrong + 1) + ' erneut. ' + element.dataset.hint;
      }
      display();
      if (solved) element.closest('[data-fit-block]').querySelector('[data-block-confirm]').focus();
      else if (event.detail === 0) choices.find(button => !button.disabled)?.focus();
    });

    return {
      get solved() { return solved; },
      reset() {
        done = false;
        solved = false;
        retry = false;
        picks = [];
        feedback.textContent = '';
        display();
      },
      finish() {
        if (done) return;
        done = true;
        solved = true;
        picks = [...solution];
        feedback.textContent = 'Übung abgeschlossen.';
        display();
      }
    };
  }

  function createChapter({ fit, store, storage, chapterId, courseUrl, chapterUrl, onProgress }) {
    const lesson = document.querySelector('[data-fit-lesson]');
    const locked = document.querySelector('[data-fit-locked]');
    const sections = [...lesson.querySelectorAll('[data-fit-block]')];
    const confirmations = sections.slice(0, fit.practiceBlocks).map(section => section.querySelector('[data-block-confirm]'));
    const nextButtons = sections.slice(0, fit.practiceBlocks).map(section => section.querySelector('[data-block-next]'));
    const progress = lesson.querySelector('[data-fit-block-progress]');
    const map = [...lesson.querySelectorAll('[data-fit-block-map] li')];
    const activeBlock = lesson.querySelector('[data-fit-active-block]');
    const form = lesson.querySelector('[data-fit-check]');
    const result = lesson.querySelector('[data-fit-result]');
    const nextChapter = lesson.querySelector('[data-fit-next]');
    const rows = [...form.querySelectorAll('fieldset')];
    const order = fit.chapters.findIndex(chapter => chapter.id === chapterId);
    const chapter = fit.chapters[order];
    const following = fit.chapters[order + 1];
    let lastIdentity;
    let showInitialBlock = true;
    let completed = 0;
    let game;
    const sketch = window.FitSketch.create(lesson.querySelector('[data-fit-sketch]'), storage, chapterId);

    lesson.querySelector('[data-fit-chapter-meta]').textContent =
      'Kapitel ' + (order + 1) + ' von ' + fit.chapters.length + ' · ca. ' + chapter.minutes + ' Min.';
    nextChapter.href = following ? chapterUrl(following.id) : courseUrl;
    nextChapter.textContent = following ? 'Weiter: ' + following.short : 'Zur Kapitelübersicht';

    function updateButtons() {
      confirmations.forEach((box, index) => {
        nextButtons[index].disabled = completed !== index || !box.checked || (index === 1 && !game?.solved);
      });
    }

    game = createGame(lesson.querySelector('[data-fit-game]'), () => {
      confirmations[1].disabled = completed !== 1 || !game.solved;
      updateButtons();
    });

    function render(profile) {
      const status = fit.chapterStatus(profile, chapterId);
      completed = fit.blockProgress(profile, chapterId);
      const identity = fit.keyOf(profile);
      if (identity !== lastIdentity) {
        lastIdentity = identity;
        form.reset();
        result.textContent = '';
        rows.forEach(row => {
          row.removeAttribute('data-result');
          row.querySelector('.fit-question-feedback').textContent = '';
        });
        confirmations.forEach(box => { box.checked = false; });
        game.reset();
        sketch.open(identity);
      }

      lesson.hidden = status === 'locked';
      locked.hidden = status !== 'locked';
      if (status === 'locked') {
        locked.querySelector('[data-fit-lock-info]').textContent =
          '„' + fit.currentChapter(profile).title + '“ ist dein nächstes Kapitel.';
        return;
      }

      const isFinished = completed === fit.totalBlocks;
      sections.forEach((section, index) => {
        section.hidden = index > completed;
        const finished = index < completed;
        section.classList.toggle('is-done', finished);
        section.classList.toggle('is-current', completed === index);
        map[index].dataset.blockStatus = finished ? 'erledigt' : completed === index ? 'aktuell' : 'gesperrt';
        if (completed === index) map[index].setAttribute('aria-current', 'step');
        else map[index].removeAttribute('aria-current');
      });

      if (completed > 1) game.finish();
      confirmations.forEach((box, index) => {
        if (index < completed) box.checked = true;
        box.disabled = index !== completed || (index === 1 && !game.solved);
        nextButtons[index].hidden = index < completed;
      });
      updateButtons();

      progress.textContent = isFinished
        ? 'Kapitel abgeschlossen · ' + fit.totalBlocks + ' von ' + fit.totalBlocks + ' Blöcken'
        : 'Block ' + (completed + 1) + ' von ' + fit.totalBlocks + ' · ' + completed + ' erledigt';
      activeBlock.href = '#' + sections[Math.min(completed, fit.totalBlocks - 1)].id;
      activeBlock.textContent = isFinished ? 'Zum Kapitelcheck' : 'Zum aktuellen Block';
      nextChapter.hidden = !isFinished;

      if (showInitialBlock) {
        showInitialBlock = false;
        const initial = sections.find(section => "#" + section.id === location.hash);
        if (initial) (initial.hidden ? sections[completed] : initial).querySelector("h2").focus();
      }
    }

    confirmations.forEach(box => box.addEventListener('change', updateButtons));

    nextButtons.forEach((button, index) => {
      button.addEventListener('click', () => {
        if (!confirmations[index].checked || (index === 1 && !game.solved)) return;
        const moved = store.finishBlock(chapterId, index);
        onProgress();
        if (moved) sections[index + 1].querySelector('h2').focus();
      });
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      const profile = store.profile;
      const count = fit.blockProgress(profile, chapterId);
      if (count < fit.practiceBlocks) {
        onProgress();
        return;
      }

      let answered = 0;
      let correct = 0;
      for (const row of rows) {
        const selected = row.querySelector('input:checked')?.value;
        const right = selected === row.dataset.answer;
        if (selected !== undefined) answered++;
        if (right) correct++;
        row.dataset.result = selected === undefined ? 'empty' : right ? 'correct' : 'retry';
        row.querySelector('.fit-question-feedback').textContent = selected === undefined
          ? 'Wähle eine Antwort.'
          : right ? 'Richtig. ' + row.dataset.feedback : 'Tipp: ' + row.dataset.feedback;
      }
      if (answered < rows.length) result.textContent = 'Beantworte noch die offenen Fragen.';
      else if (correct < rows.length) result.textContent = correct + ' von ' + rows.length + ' richtig. Lies die Tipps und versuche es noch einmal.';
      else if (count === fit.totalBlocks || store.complete(chapterId)) {
        result.textContent = count === fit.totalBlocks
          ? 'Geschafft! Alle Antworten sind richtig.'
          : 'Kapitel geschafft! +' + fit.xpPerBlock + ' XP und +' + fit.epPerChapter + ' EP.';
        onProgress();
      } else {
        onProgress();
        return;
      }
      result.focus();
    });

    return { render };
  }

  window.FitChapter = { create: createChapter };
})();
