const quiz = document.getElementById('quiz');
if (quiz) {
  const groups = [...quiz.querySelectorAll('fieldset')];
  const result = document.getElementById('ergebnis');
  quiz.hidden = false;
  document.getElementById('pruefen').addEventListener('click', () => {
    let count = 0;
    let missing = 0;
    for (const group of groups) {
      const current = group.querySelector('input:checked');
      const output = group.querySelector('output');
      const right = current?.value === group.dataset.answer;
      count += Number(right);
      missing += Number(!current);
      output.className = right ? 'correct' : 'try-again';
      output.textContent = current ? (right ? 'Richtig. ' : 'Noch nicht. ') + group.dataset.feedback : 'Hier fehlt noch eine Antwort.';
    }
    result.textContent = missing ? `${missing} von ${groups.length} noch offen.` : `${count} von ${groups.length} richtig.`;
    result.focus();
  });
  document.getElementById('reset').addEventListener('click', () => {
    for (const group of groups) {
      group.querySelectorAll('input').forEach(input => { input.checked = false; });
      group.querySelector('output').textContent = '';
    }
    result.textContent = '';
    quiz.querySelector('input').focus();
  });
}
