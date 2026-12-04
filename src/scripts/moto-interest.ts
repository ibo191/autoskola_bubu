import { getRecaptchaToken } from './recaptcha';
const form = document.querySelector<HTMLFormElement>('#moto-interest-form')!;
const status = document.querySelector<HTMLElement>('#interest-status')!;
const params = new URLSearchParams(location.search);
const course = params.get('skupina');
if (course && ['am', 'a1', 'a2', 'a'].includes(course))
  (form.elements.namedItem('course') as HTMLSelectElement).value = course;
const source = params.get('zdroj');
const group = form.elements.namedItem('course') as HTMLSelectElement;
const periodField = document.querySelector<HTMLElement>('#period-field')!;
const heldField = document.querySelector<HTMLElement>('#held-licences')!;
const packageField = document.querySelector<HTMLElement>('#package-field')!;
const statusRadios = [...form.querySelectorAll<HTMLInputElement>('input[name="licenceStatus"]')];
const licenceBoxes = [...form.querySelectorAll<HTMLInputElement>('input[name="heldLicence"]')];
const packageRadios = [...form.querySelectorAll<HTMLInputElement>('input[name="package"]')];
const periodSelect = form.elements.namedItem('holdingPeriod') as HTMLSelectElement;
const packageNote = document.querySelector<HTMLElement>('#package-note')!;
const preselectedLicences = params.get('opravneni')?.split(',') ?? [];
const preselectedStatus = params.get('ridicak');
const preselectedPeriod = params.get('doba');
const preselectedPackage = params.get('varianta');
let requestedPackage = preselectedPackage;
if (preselectedStatus === 'none' || preselectedStatus === 'yes')
  form.querySelector<HTMLInputElement>(
    `input[name="licenceStatus"][value="${preselectedStatus}"]`,
  )!.checked = true;
licenceBoxes.forEach((box) => {
  box.checked = preselectedLicences.includes(box.value);
});
if (preselectedPeriod === 'less-than-two' || preselectedPeriod === 'more-than-two')
  periodSelect.value = preselectedPeriod;
if (
  preselectedPackage &&
  ['moto-basic', 'moto-confidence', 'supplement'].includes(preselectedPackage)
)
  form.querySelector<HTMLInputElement>(
    `input[name="package"][value="${preselectedPackage}"]`,
  )!.checked = true;
function updateChoices() {
  const licenceStatus = statusRadios.find((radio) => radio.checked)?.value;
  const held = licenceBoxes.filter((box) => box.checked).map((box) => box.value);
  const ranks: Record<string, number> = { AM: 0, A1: 1, A2: 2, A: 3 };
  const highest = held.filter((item) => item in ranks).sort((a, b) => ranks[b]! - ranks[a]!)[0];
  const direct =
    (highest === 'A1' && group.value === 'a2') || (highest === 'A2' && group.value === 'a');
  heldField.hidden = licenceStatus !== 'yes';
  periodField.hidden = !direct;
  periodSelect.required = direct;
  packageField.hidden =
    !licenceStatus ||
    !group.value ||
    (licenceStatus === 'yes' && !held.length) ||
    (direct && !periodSelect.value);
  const onlyConfidence = licenceStatus === 'none' || group.value === 'a1';
  const onlySupplement = direct && periodSelect.value === 'more-than-two';
  const allowed = onlySupplement
    ? ['supplement']
    : onlyConfidence
      ? ['moto-confidence']
      : ['moto-basic', 'moto-confidence'];
  packageRadios.forEach((radio) => {
    radio.closest<HTMLElement>('label')!.hidden = !allowed.includes(radio.value);
    radio.required = !packageField.hidden;
    if (!allowed.includes(radio.value)) radio.checked = false;
  });
  if (allowed.length === 1 && !packageField.hidden)
    packageRadios.find((radio) => radio.value === allowed[0])!.checked = true;
  if (requestedPackage && !packageField.hidden && allowed.includes(requestedPackage)) {
    packageRadios.forEach((radio) => {
      radio.checked = radio.value === requestedPackage;
    });
    requestedPackage = null;
  }
  packageNote.textContent = onlyConfidence
    ? 'Pro první výcvik a A1 nabízíme variantu Moto Jistota.'
    : onlySupplement
      ? 'Při tomto rozšíření se řeší doplňovací zkouška.'
      : 'Zvolte variantu, která vám vyhovuje.';
}
form.addEventListener('change', updateChoices);
updateChoices();
document.addEventListener('click', (event) => {
  const link =
    event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>('a[data-moto-package]')
      : null;
  const chosenPackage = link?.dataset.motoPackage;
  if (!chosenPackage || !['moto-basic', 'moto-confidence', 'supplement'].includes(chosenPackage))
    return;
  // Merge into the current URL so UTM and legacy campaign parameters survive.
  const destination = new URL(location.href);
  destination.searchParams.set('varianta', chosenPackage);
  destination.hash = 'zajem';
  history.replaceState(null, '', destination);
  requestedPackage = chosenPackage;
  packageRadios.forEach((radio) => {
    radio.checked = radio.value === chosenPackage;
  });
  updateChoices();
});
let submitting = false;
let completed = false;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting || completed || !form.reportValidity()) return;
  submitting = true;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  submit.disabled = true;
  status.textContent = 'Odesíláme…';
  try {
    const data = new FormData(form);
    const recaptchaToken = await getRecaptchaToken('contact');
    const response = await fetch('/api/moto-interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: data.get('firstName'),
        lastName: data.get('lastName'),
        email: data.get('email'),
        phone: data.get('phone'),
        course: data.get('course'),
        licenceStatus: data.get('licenceStatus'),
        heldLicences: data.get('licenceStatus') === 'yes' ? data.getAll('heldLicence') : [],
        ...(periodField.hidden ? {} : { holdingPeriod: data.get('holdingPeriod') }),
        package: data.get('package'),
        source: source === 'cenik' || source === 'course' ? source : 'direct',
        notificationConsent: data.get('notificationConsent') === 'on',
        website: data.get('website') ?? '',
        recaptchaToken,
      }),
    });
    const result = await response.json().catch(() => ({ ok: false }));
    if (!response.ok || result.ok !== true) throw new Error('SUBMISSION_FAILED');
    completed = true;
    window.dispatchEvent(
      new CustomEvent('bubu:tracking', {
        detail: { name: 'moto_interest_submit', course: data.get('course'), branch: 'strizkov' },
      }),
    );
    form.reset();
    updateChoices();
    status.textContent =
      'Děkujeme za tvůj zájem. Až budeme mít potvrzené informace o přihlašování, ozveme se ti na uvedený kontakt.';
    status.classList.add('success');
  } catch {
    status.textContent = 'Zájem se nepodařilo odeslat. Zkuste to prosím znovu.';
    submit.disabled = false;
  } finally {
    submitting = false;
  }
});
