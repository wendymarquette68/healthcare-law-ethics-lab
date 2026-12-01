(() => {
  const prefix = 'hcmn441.answers.';
  const fields = [...document.querySelectorAll('[data-answer]')];
  const controls = document.querySelector('.clear-answers');
  const notice = controls.querySelector('output');
  function sync() {
    try {
      for (const field of fields) field.value = localStorage.getItem(prefix + field.dataset.answer) || '';
      const guess = localStorage.getItem(prefix + 'tue.portable');
      for (const note of document.querySelectorAll('[data-handoff]')) note.textContent = guess ? 'Your Tuesday guess: ' + guess : 'Think back to Tuesday. Which item in the chart was missing?';
    } catch { notice.textContent = 'This browser cannot save answers on this device.'; }
  }
  function save(event) {
    const field = event.target;
    if (!field.dataset.answer) return;
    try {
      localStorage.setItem(prefix + field.dataset.answer, field.value);
      if (field.dataset.answer === 'tue.portable') sync();
    } catch { notice.textContent = 'This browser could not save your answer.'; }
    if(field.matches('[data-sort]')) field.closest('p').querySelector('[role=status]').textContent='';
  }
  document.addEventListener('input', save);
  document.addEventListener('change', save);
  window.addEventListener('storage', sync);
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-check')) {
      const row = button.closest('p'), select = row.querySelector('select'), result = row.querySelector('[role=status]');
      result.textContent = !select.value ? 'Choose a bin first.' : (select.value===select.dataset.sort ? 'Correct. ' : 'Try again. ') + result.dataset.feedback;
    }
    if (!button.dataset.clear) return;
    const thursday = [...document.querySelectorAll('[data-class=thu]')].some(step => !step.hidden);
    const day = thursday ? 'thu.' : 'tue.';
    const all = button.dataset.clear === 'all';
    if (!confirm(all ? 'Clear all saved class answers on this device?' : 'Clear your '+(thursday?'Thursday':'Tuesday')+' answers on this device?')) return;
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith(prefix + (all ? '' : day))) localStorage.removeItem(key);
      sync();
      if(all || thursday) document.querySelectorAll('[data-feedback]').forEach(node=>node.textContent='');
      notice.textContent = 'Saved answers cleared.';
    } catch { notice.textContent = 'This browser could not clear saved answers.'; }
  });
  sync();
})();