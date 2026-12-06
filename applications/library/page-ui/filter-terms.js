// Keep submitted labels independent of the current suggestion list.
export function mountTermPicker(container, {choices, selected, suggest, escape}) {
 const name = container.dataset.terms;
 const input = container.querySelector('input[type="search"]');
 const picked = container.querySelector('[data-picked]');
 const results = container.querySelector('[data-matches]');
 const values = new Set(selected.map(value => value.toLowerCase()));
 function render() {
  picked.innerHTML = [...values].map(value => `<input type="hidden" name="${name}" value="${escape(value)}"><button type="button" aria-label="Remove ${escape(value)}" data-remove="${escape(value)}">${escape(value)} ×</button>`).join('');
  const query = input.value.trim();
  const terms = [...suggest(query), ...choices.filter(label => label.toLowerCase().includes(query.toLowerCase()))];
  const unique = new Map();
  for (const term of terms) {
   const key = term.toLowerCase();
   if (!values.has(key) && !unique.has(key)) unique.set(key, term);
  }
  const shown = [...unique.values()].slice(0, 8);
  if (query && !values.has(query.toLowerCase()) && !shown.some(term => term.toLowerCase() === query.toLowerCase())) shown.push(query);
  results.innerHTML = shown.map(term => `<button type="button" data-add="${escape(term)}">${escape(term)}</button>`).join('');
 }
 input.addEventListener('input', render);
 input.addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); results.querySelector('button')?.click(); }
 });
 container.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.add) {
   if (values.size >= 20) { input.setCustomValidity('Choose up to 20 labels.'); input.reportValidity(); input.setCustomValidity(''); return; }
   values.add(button.dataset.add.toLowerCase());
   input.value = '';
  } else if (button.dataset.remove) values.delete(button.dataset.remove);
  render();
  input.focus();
 });
 render();
}
