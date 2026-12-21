import { activeQuestions, questions, exclusive, type Answers } from '../lib/enrollment-survey';
const main = document.querySelector('main')!;
const tablet = main.dataset.channel === 'tablet';
const form = document.querySelector('form')!;
const welcome = document.querySelector<HTMLElement>('#welcome')!;
const thanks = document.querySelector<HTMLElement>('#thanks')!;
const progress = document.querySelector('progress')!;
const alert = form.querySelector<HTMLElement>('[role=alert]')!;
const dialog = document.querySelector('dialog')!;
const button = (id: string) => document.querySelector<HTMLButtonElement>(id)!;
const next = button('button[type=submit]');
const fields = Array.from(form.querySelectorAll('fieldset'));
let answers: Answers = {};
let id = '',
  step = 0,
  saving = false,
  timer: number | undefined;
function reset() {
  window.clearTimeout(timer);
  dialog.close();
  form.reset();
  form.querySelectorAll('input').forEach((el) => {
    el.disabled = false;
    el.checked = false;
  });
  answers = {};
  id = '';
  step = 0;
  form.hidden = true;
  thanks.hidden = true;
  welcome.hidden = false;
  window.scrollTo(0, 0);
}
function idle() {
  if (tablet && !form.hidden && !saving) {
    window.clearTimeout(timer);
    timer = window.setTimeout(reset, 180000);
  }
}
function draw() {
  const active = activeQuestions(answers);
  const question = active[step]!;
  const field = fields.find((f) => f.dataset.id === question.id)!;
  for (const entry of fields) entry.hidden = entry !== field;
  progress.max = active.length;
  progress.value = step + 1;
  document.querySelector('#position')!.textContent = 'Otázka ' + (step + 1) + ' z ' + active.length;
  next.textContent = step === active.length - 1 ? 'Odeslat' : 'Další';
  next.disabled = !answers[question.id]?.length;
  alert.hidden = true;
  window.scrollTo(0, 0);
  field.querySelector('legend')!.focus({ preventScroll: true });
  idle();
}
function update(field: HTMLFieldSetElement, input: HTMLInputElement) {
  const q = questions.find((item) => item.id === field.dataset.id)!;
  const inputs = Array.from(field.querySelectorAll('input'));
  const none = exclusive(q);
  if (input.checked && none >= 0) {
    if (Number(input.value) === none)
      inputs.forEach((el) => {
        el.checked = el === input;
      });
    else inputs[none]!.checked = false;
  }
  const selected = inputs.filter((el) => el.checked).map((el) => Number(el.value));
  answers[q.id] = selected;
  for (const el of inputs)
    el.disabled = !!q.max && !el.checked && selected.length >= q.max && Number(el.value) !== none;
  if (q.id === 'parents' && !activeQuestions(answers).some((item) => item.id === 'parentReasons')) {
    delete answers.parentReasons;
    form.querySelectorAll<HTMLInputElement>('[name=parentReasons]').forEach((el) => {
      el.checked = false;
      el.disabled = false;
    });
  }
  next.disabled = !selected.length;
  idle();
}
form.addEventListener('change', (e) => {
  if (e.target instanceof HTMLInputElement) update(e.target.closest('fieldset')!, e.target);
});
button('#start').disabled = false;
button('#start').onclick = () => {
  reset();
  id = crypto.randomUUID();
  welcome.hidden = true;
  form.hidden = false;
  draw();
};
button('#back').onclick = () => {
  if (step === 0) {
    button('#restart').click();
    return;
  }
  step--;
  draw();
};
button('#restart').onclick = () => dialog.showModal();
button('#keep').onclick = () => dialog.close();
button('#discard').onclick = reset;
document.querySelector('#again')?.addEventListener('click', reset);
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (saving || form.hidden || next.disabled) return;
  if (step < activeQuestions(answers).length - 1) {
    step++;
    draw();
    return;
  }
  saving = true;
  window.clearTimeout(timer);
  form.inert = true;
  next.textContent = 'Odesílám…';
  alert.hidden = true;
  try {
    const response = await fetch('/api/dotaznik', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, channel: main.dataset.channel, answers }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error(String(response.status));
    reset();
    welcome.hidden = true;
    thanks.hidden = false;
    thanks.querySelector('h1')!.focus();
    if (tablet) timer = window.setTimeout(reset, 8000);
  } catch (error) {
    alert.textContent =
      error instanceof Error && error.message === '429'
        ? 'Příliš mnoho odpovědí. Zkuste to prosím později.'
        : 'Odeslání se nepodařilo potvrdit. Zkontroluj připojení a zkus to znovu.';
    alert.hidden = false;
    next.textContent = 'Zkusit znovu';
  } finally {
    form.inert = false;
    saving = false;
    idle();
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted || !id) reset();
});
if (tablet) {
  document.addEventListener('pointerdown', idle);
  document.addEventListener('keydown', idle);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !saving) reset();
  });
}
