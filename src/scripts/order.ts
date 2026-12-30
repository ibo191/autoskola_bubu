import { courseRates, drivingBlockPrice } from '../lib/catalog/rates';
import { money } from '../lib/format';
import type { Quote, Selection } from '../lib/pricing/quote';
import { getRecaptchaToken } from './recaptcha';
import { firstBookingMonth } from '../lib/booking/enrollment-window';
import { readAdAttribution } from './ad-attribution';

type Slot = { id: string; branch: string; startsAt: string; endsAt: string; remaining: number };

const dialog = document.querySelector<HTMLDialogElement>('#order-dialog')!;
const form = document.querySelector<HTMLFormElement>('#order-form')!;
const field = (name: string) =>
  form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const error = document.querySelector<HTMLElement>('#order-error')!;
const next = document.querySelector<HTMLButtonElement>('#order-next')!;
const back = document.querySelector<HTMLButtonElement>('#order-back')!;
const question = document.querySelector<HTMLElement>('#discard-question')!;
const slotField = document.querySelector<HTMLInputElement>('#slot-field')!;
const calendarTitle = document.querySelector<HTMLElement>('#calendar-title')!;
const calendarDays = document.querySelector<HTMLElement>('#calendar-days')!;
const slotList = document.querySelector<HTMLElement>('#slot-list')!;
const selectedSlotLabel = document.querySelector<HTMLElement>('#selected-slot-label')!;
const motoPackageCards = document.querySelector<HTMLElement>('#moto-package-cards')!;
const motoPackageOptions = document.querySelector<HTMLElement>('#moto-package-options')!;
const restrictedBranches = new Set(['kladno', 'statenice']);
const limitedBranchCourses = new Set(['b', 'l17', 'kondicni']);

async function getCaptchaToken() {
  if (dialog.dataset.captchaRequired !== 'true') return 'preview-order-submission';
  return getRecaptchaToken('order');
}

let step = 0;
let dirty = false;
let validQuote: Extract<Quote, { ok: true }> | undefined;
let trigger: HTMLElement | undefined;
let campaign: 'zimni-kampan' | undefined;
let groupToken: string | undefined;
let schoolCourseType: 'school' | 'isp' | undefined;
let requestSequence = 0;
let slotSequence = 0;
let monthCursor = new Date();
let loadedSlots: Slot[] = [];
let selectedDate = '';
let selectedSlotId = '';
let applicationStarted = false;
let trackedSelection = '';

function trackSelection() {
  const branch = field('branch').value;
  const course = field('course').value;
  if (!branch || !course) return;
  const detail = { branch, course };
  if (!applicationStarted) {
    window.dispatchEvent(
      new CustomEvent('bubu:tracking', { detail: { name: 'begin_application', ...detail } }),
    );
    applicationStarted = true;
  }
  const selection = `${branch}:${course}`;
  if (selection !== trackedSelection) {
    window.dispatchEvent(
      new CustomEvent('bubu:tracking', { detail: { name: 'select_course', ...detail } }),
    );
    trackedSelection = selection;
  }
}

const packageLabels: Record<Selection['package'], string> = {
  single: 'Jednotná cena',
  'moto-basic': 'Moto Základ · 13 hodin jízd',
  'moto-confidence': 'Moto Jistota · 20 hodin jízd',
  supplement: 'Doplňovací zkouška · 4 hodiny jízd',
};
const motoPackageCopy: Record<
  Selection['package'],
  { title: string; price: string; recommended?: boolean; benefits: string[] }
> = {
  single: { title: 'Jednotná cena', price: '', benefits: [] },
  'moto-basic': {
    title: 'MOTO ZÁKLAD',
    price: money(courseRates.motoBasic),
    benefits: [
      'Zákonný rozsah výcviku 13 hodin jízd.',
      'Vhodné pro ty, kteří už mají zkušenosti na motorce.',
      'Vhodné na procvičení základů ovládání motorky a cvičiště ke zkoušce.',
    ],
  },
  'moto-confidence': {
    title: 'MOTO JISTOTA',
    price: money(courseRates.motoConfidence),
    recommended: true,
    benefits: [
      'Rozsah nad rámec zákona 20 hodin jízd.',
      'Vhodné pro úplné začátečníky na motorce.',
      'Více času na ovládání motorky, bezpečnost a sebevědomí před zkouškou.',
    ],
  },
  supplement: {
    title: 'DOPLŇOVACÍ ZKOUŠKA',
    price: money(courseRates.supplement),
    benefits: [
      'Pro zákonné rozšíření po dostatečné době držení nižší skupiny.',
      'Obsahuje 4 hodiny jízd.',
      'Pobočka ověří, že splňujete podmínky pro doplňovací zkoušku.',
    ],
  },
};
const firstLicenceCopy = {
  title: 'MOTO JISTOTA prvořidičák',
  price: money(courseRates.motoConfidence),
  recommended: true,
  benefits: [
    'Pro ty, kteří si dělají svůj první řidičák právě na skupinu A1.',
    'Hodinový rozsah jízd nad rámec zákona: 20 hodin.',
    'Rozšířený rozsah teoretické přípravy nad rámec zákona.',
  ],
};

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function renderMotoPackageCards(allowed: Selection['package'][], selected: Selection['package']) {
  motoPackageOptions.replaceChildren();
  motoPackageOptions.classList.toggle('single', allowed.length === 1);
  const course = field('course').value;
  const heldLicence = field('heldLicence').value;
  const isFirstLicenceA1 =
    course === 'a1' && !heldLicence && allowed.length === 1 && allowed[0] === 'moto-confidence';
  for (const value of allowed) {
    const copy =
      isFirstLicenceA1 && value === 'moto-confidence' ? firstLicenceCopy : motoPackageCopy[value];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `moto-package-card${copy.recommended ? ' recommended' : ''}`;
    button.dataset.package = value;
    button.setAttribute('aria-pressed', String(value === selected));
    const benefits = copy.benefits.map((benefit) => `<li>${benefit}</li>`).join('');
    button.innerHTML = `<h4>${copy.title}</h4><strong class="package-price">${copy.price}</strong><ul>${benefits}</ul>`;
    button.addEventListener('click', () => {
      field('package').value = value;
      renderMotoPackageCards(allowed, value);
      void updateQuote();
    });
    motoPackageOptions.append(button);
  }
}
function selectionWithAddons() {
  const course = field('course').value;
  const moto = ['am', 'a1', 'a2', 'a'].includes(course);
  const heldLicence = field('heldLicence').value;
  const direct =
    (heldLicence === 'A1' && course === 'a2') || (heldLicence === 'A2' && course === 'a');
  return {
    course,
    branch: field('branch').value,
    ...(schoolCourseType ? { partnerSchool: 'gymnazium_manna', schoolCourseType } : {}),
    transmission:
      course === 'b-automat'
        ? 'automatic'
        : ['l17', 'kondicni', 'vraceni'].includes(course)
          ? field('transmission').value
          : 'manual',
    ...(['kondicni', 'vraceni'].includes(course)
      ? { drivingBlocks: Number(field('drivingBlocks').value) }
      : {}),
    package: moto ? field('package').value : 'single',
    heldLicences: moto && heldLicence ? [heldLicence] : [],
    ...(moto && direct ? { holdingPeriod: field('holdingPeriod').value } : {}),
  };
}

function syncAvailableCourses() {
  const branch = field('branch').value;
  const course = field('course') as HTMLSelectElement;
  for (const option of [...course.options]) {
    if (!option.value) continue;
    option.hidden =
      restrictedBranches.has(branch) &&
      !limitedBranchCourses.has(option.value) &&
      option.value !== 'vraceni';
  }
  if (course.selectedOptions[0]?.hidden) course.value = '';
  document.querySelector<HTMLElement>('#order-moto-interest')!.hidden =
    branch !== 'strizkov' || course.value !== '';
}

function requiresAppointment() {
  return field('branch').value !== 'kladno';
}

function updateOrderStepCopy() {
  const steps = document.querySelectorAll<HTMLLIElement>('.wizard-steps li');
  const intro = document.querySelector<HTMLElement>('#order-intro')!;
  const privacyPurpose = document.querySelector<HTMLElement>('#privacy-purpose')!;
  const chosen = field('branch').value;
  const label = !chosen ? 'Dokončení' : requiresAppointment() ? 'Osobní zápis' : 'Potvrzení online';
  document.querySelector('#order-final-legend')!.textContent = label;
  if (steps[2]) steps[2].textContent = '3. ' + label;
  if (!chosen) {
    intro.textContent = 'Vyberte kurz a pobočku. Další postup závisí na pobočce.';
    return;
  }
  if (requiresAppointment()) {
    intro.textContent = 'Nejprve kurz, potom kontakt a osobní zápis na pobočce.';
    privacyPurpose.textContent =
      'Vaše údaje zpracováváme zejména za účelem vyřízení objednávky, rezervace zápisu a uzavření a plnění smlouvy.';
    return;
  }
  intro.textContent =
    'Vyberete kurz a vyplníte kontakt. Přihlášení v Kladně dokončíte online bez výběru termínu. Pokyny k dokumentům a zahájení obdržíte e-mailem.';
  privacyPurpose.textContent =
    'Vaše údaje zpracováváme zejména za účelem vyřízení online přihlášky a uzavření a plnění smlouvy.';
}

function setStep(value: number) {
  step = value;
  document
    .querySelectorAll<HTMLElement>('[data-step]')
    .forEach((el) => (el.hidden = Number(el.dataset.step) !== step));
  document.querySelectorAll('.wizard-steps li').forEach((el, i) => {
    if (i === step) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  });
  back.hidden = step === 0;
  next.hidden = step === 2;
  error.textContent = '';
  updateOrderStepCopy();
  if (step === 2) {
    const courseLabel = (field('course') as HTMLSelectElement).selectedOptions[0]?.textContent;
    const course = ['b','b-automat','l17','kondicni','vraceni'].includes(field('course').value)
      ? courseLabel + (selectionWithAddons().transmission === 'automatic' ? ' · automat' : ' · manuál')
      : courseLabel;
    const branch = (field('branch') as HTMLSelectElement).selectedOptions[0]?.textContent;
    const addons = validQuote?.addons.length
      ? ` · Doplňky: ${validQuote.addons.map((item) => `${item.title} × ${item.quantity}`).join(', ')}`
      : '';
    document.querySelector('#order-summary')!.textContent =
      `${course} · ${branch} · ${validQuote ? money(validQuote.amount) : ''}${addons}`;
    const calendar = document.querySelector<HTMLElement>('#booking-calendar')!;
    if (!requiresAppointment()) {
      slotSequence++;
      calendar.hidden = true;
      slotField.value = '';
      selectedSlotId = '';
      selectedDate = '';
      selectedSlotLabel.textContent = '';
      document.querySelector('#order-summary')!.textContent =
        `${course} · ${branch} · ${validQuote ? money(validQuote.amount) : ''} · Přihlášení online, další pokyny e-mailem.${addons}`;
    } else {
      calendar.hidden = false;
      slotField.value = '';
      selectedSlotId = '';
      selectedDate = '';
      selectedSlotLabel.textContent = 'Termín zatím není vybraný.';
      monthCursor = firstBookingMonth(field('branch').value);
      void loadSlots(true);
    }
  }
  form
    .querySelector<HTMLElement>(`[data-step="${step}"] input,[data-step="${step}"] select`)
    ?.focus();
}

function reset() {
  form.reset();
  dirty = false;
  validQuote = undefined;
  applicationStarted = false;
  trackedSelection = '';
  campaign = undefined;
  groupToken = undefined;
  schoolCourseType = undefined;
  for (const name of ['firstName', 'lastName', 'email']) field(name).removeAttribute('readonly');
  question.hidden = true;
  loadedSlots = [];
  selectedDate = '';
  selectedSlotId = '';
  slotField.value = '';
  selectedSlotLabel.textContent = 'Termín zatím není vybraný.';
  document.querySelector<HTMLElement>('#booking-calendar')!.hidden = false;
  setStep(0);
}

function requestClose() {
  if (dirty) {
    question.hidden = false;
    document.querySelector<HTMLButtonElement>('#keep-order')!.focus();
  } else dialog.close();
}

function updateApplicationUrl(open: boolean) {
  const url = new URL(window.location.href);
  if (open) url.searchParams.set('prihlaska', '1');
  else url.searchParams.delete('prihlaska');
  window.history.replaceState(window.history.state, '', url);
}

function openOrder(button?: HTMLElement) {
  trigger = button;
  reset();
  campaign = button?.dataset.campaign === 'zimni-kampan' ? 'zimni-kampan' : undefined;
  groupToken = button?.dataset.groupToken;
  schoolCourseType =
    button?.dataset.schoolCourseType === 'school' || button?.dataset.schoolCourseType === 'isp'
      ? button?.dataset.schoolCourseType
      : undefined;
  field('course').value = button?.dataset.course ?? '';
  const source = document.referrer && new URL(document.referrer);
  const requested = new URLSearchParams(location.search).get('branch') ??
    (source && source.origin === location.origin ? source.pathname.slice(1) : '');
  const currentBranch = location.pathname.slice(1);
  const courseLocation = location.pathname.startsWith('/kurzy/') && document.getElementById('cena-' + requested);
  const preset = location.pathname === '/cenik' || courseLocation ? requested : currentBranch;
  field('branch').value = button?.dataset.branch ??
    (preset && ['strizkov', 'kladno', 'statenice'].includes(preset) ? preset : '');
  if (groupToken) {
    for (const name of ['firstName', 'lastName', 'email']) {
      field(name).value = button?.dataset[name] ?? '';
      field(name).setAttribute('readonly', '');
    }
    field('phone').value = button?.dataset.phone ?? '';
  }
  if (button?.dataset.transmission) field('transmission').value = button?.dataset.transmission;
  if (field('course').value === 'vraceni') {
    const zero = (field('drivingBlocks') as HTMLSelectElement).options[0]!;
    zero.disabled = false;
  }
  if (button?.dataset.drivingBlocks !== undefined && button?.dataset.drivingBlocks !== '')
    field('drivingBlocks').value = button?.dataset.drivingBlocks;
  else if (field('course').value === 'vraceni') field('drivingBlocks').value = '0';
  syncAvailableCourses();
  updateOrderStepCopy();
  dialog.showModal();
  document.body.classList.add('dialog-open');
  updateApplicationUrl(true);
  trackSelection();
  void updateQuote();
}

document.querySelectorAll<HTMLElement>('[data-order]').forEach((button) => {
  button.addEventListener('click', () => openOrder(button));
  button.removeAttribute('disabled');
});

dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  requestClose();
});
dialog.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab') return;
  const focusable = Array.from(
    dialog.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex]'),
  ).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(':disabled') &&
      !el.closest('[hidden]') &&
      el.getClientRects().length > 0,
  );
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!first || !last) {
    event.preventDefault();
    return;
  }
  if (
    event.shiftKey &&
    (document.activeElement === first || !dialog.contains(document.activeElement))
  ) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || !dialog.contains(document.activeElement))
  ) {
    event.preventDefault();
    first.focus();
  }
});
dialog.addEventListener('close', () => {
  updateApplicationUrl(false);
  document.body.classList.remove('dialog-open');
  trigger?.focus();
});
document.querySelector('.close-dialog')!.addEventListener('click', requestClose);
document.querySelector('#keep-order')!.addEventListener('click', () => {
  question.hidden = true;
  next.focus();
});
document.querySelector('#discard-order')!.addEventListener('click', () => {
  reset();
  dialog.close();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  void submitOrder();
});
form.addEventListener('input', () => {
  dirty = true;
});
form.addEventListener('change', (event) => {
  if (!(event.target instanceof HTMLSelectElement) || !event.target.closest('[data-step="0"]'))
    return;
  syncAvailableCourses();
  if (event.target.name === 'course' && field('course').value === 'vraceni')
    field('drivingBlocks').value = '0';
  updateOrderStepCopy();
  trackSelection();
  void updateQuote();
});
back.addEventListener('click', () => setStep(step - 1));
next.addEventListener('click', () => {
  if (step === 0 && !validQuote) {
    error.textContent = 'Nejdříve vyberte dostupnou kombinaci kurzu a pobočky.';
    return;
  }
  const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    `[data-step="${step}"] input,[data-step="${step}"] select,[data-step="${step}"] textarea`,
  );
  for (const el of fields) {
    if (el.closest('[hidden]')) continue;
    if (!el.checkValidity()) {
      error.textContent = el.validationMessage;
      el.reportValidity();
      return;
    }
  }
  setStep(step + 1);
});
document.querySelector('#calendar-prev')!.addEventListener('click', () => {
  monthCursor.setMonth(monthCursor.getMonth() - 1);
  void loadSlots();
});
document.querySelector('#calendar-next')!.addEventListener('click', () => {
  monthCursor.setMonth(monthCursor.getMonth() + 1);
  void loadSlots();
});

async function updateQuote(retry = false) {
  const seq = ++requestSequence;
  validQuote = undefined;
  next.disabled = true;
  error.textContent = '';
  const course = field('course').value;
  const branch = field('branch').value;
  const licenceReturn = course === 'vraceni';
  const moto = ['am', 'a1', 'a2', 'a'].includes(course);
  document.querySelector<HTMLElement>('#licence-field')!.hidden = !moto;
  const direct =
    (field('heldLicence').value === 'A1' && course === 'a2') ||
    (field('heldLicence').value === 'A2' && course === 'a');
  document.querySelector<HTMLElement>('#period-field')!.hidden = !moto || !direct;
  document.querySelector<HTMLElement>('#package-field')!.hidden = !moto;
  motoPackageCards.hidden = !moto;
  document.querySelector<HTMLElement>('#transmission-field')!.hidden = ![
    'l17',
    'kondicni',
    'vraceni',
  ].includes(course);
  document.querySelector<HTMLElement>('#driving-blocks-field')!.hidden =
    course !== 'kondicni' && !licenceReturn;
  document.querySelector<HTMLElement>('#licence-return-documents')!.hidden = !licenceReturn;
  document.querySelector<HTMLElement>('#licence-return-ride-note')!.hidden = !licenceReturn;
  const blocks = field('drivingBlocks') as HTMLSelectElement;
  const zero = blocks.options[0]!;
  zero.hidden = zero.disabled = !licenceReturn;
  if (course === 'kondicni' && Number(blocks.value) === 0) blocks.value = '1';
  const automaticOption = (
    field('transmission') as HTMLSelectElement
  ).querySelector<HTMLOptionElement>('option[value=automatic]')!;
  automaticOption.hidden = branch !== 'strizkov';
  automaticOption.disabled = branch !== 'strizkov';
  if (branch !== 'strizkov') field('transmission').value = 'manual';
  const amount = document.querySelector<HTMLElement>('#quote-amount')!;
  const note = document.querySelector<HTMLElement>('#quote-note')!;
  if (!course || !branch) {
    amount.textContent = 'Vyberte kurz a pobočku';
    note.textContent = '';
    return;
  }
  amount.textContent = 'Ověřujeme cenu…';
  const selection = selectionWithAddons();
  try {
    const response = await fetch('/api/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(selection),
    });
    const result = (await response.json()) as Quote;
    if (seq !== requestSequence) return;
    if (!result.ok) {
      if (result.code === 'PACKAGE_REQUIRED' && result.allowedPackages && !retry) {
        const options = field('package') as HTMLSelectElement;
        const fallback = result.allowedPackages[0] ?? 'moto-confidence';
        options.replaceChildren(
          ...result.allowedPackages.map((value) => new Option(packageLabels[value], value)),
        );
        options.value = fallback;
        renderMotoPackageCards(result.allowedPackages, fallback);
        await updateQuote(true);
        return;
      }
      amount.textContent = 'Výběr je potřeba upřesnit';
      note.textContent = result.message;
      return;
    }
    if (moto) {
      const options = field('package') as HTMLSelectElement;
      const allowed: Selection['package'][] =
        result.training === 'supplement'
          ? ['supplement']
          : selection.heldLicences.length === 0
            ? ['moto-confidence']
            : ['moto-basic', 'moto-confidence'];
      const selected = options.value;
      options.replaceChildren(...allowed.map((value) => new Option(packageLabels[value], value)));
      options.value = allowed.includes(selected as Selection['package'])
        ? selected
        : (allowed[0] ?? 'moto-confidence');
      renderMotoPackageCards(allowed, options.value as Selection['package']);
    }
    validQuote = result;
    amount.textContent = money(result.amount);
    const addonsNote = result.addonsAmount ? ` Doplňky: ${money(result.addonsAmount)}.` : '';
    note.textContent =
      course === 'kondicni'
        ? `${selection.drivingBlocks} × 90 minut (${(selection.drivingBlocks ?? 1) * 2} vyučovacích hodin). ${money(drivingBlockPrice / 2)} / 45 minut. Termíny jízd domluvíme zvlášť.`
        : licenceReturn
          ? `Administrativní poplatek: ${money(result.baseAmount)} za zpracování a přijetí žádosti a zařazení do pořadníku zkouškového seznamu.${addonsNote} Autoškola si vyhrazuje právo požadovat kondiční jízdy a určuje jejich potřebný počet. Jízdy se hradí samostatně.`
          : `Kurz: ${money(result.baseAmount)}.${addonsNote} Samostatně: organizace zkoušky ${money(result.schoolFee)}, úřední poplatek za první zkoušku ${money(result.authorityFee)}.${result.extraTheoryHours ? ' Součástí jsou také 2 hodiny teorie navíc.' : ''}`;
    next.disabled = false;
  } catch {
    if (seq !== requestSequence) return;
    amount.textContent = 'Cenu se nepodařilo ověřit';
    note.textContent = 'Zkuste výběr znovu. Bez serverového ověření nelze pokračovat.';
  }
}

function formatSlotTime(start: string, end: string) {
  const from = new Date(start);
  const to = new Date(end);
  return `${new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit' }).format(from)}–${new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit' }).format(to)}`;
}

function formatSelectedSlot(start: string, end: string) {
  const date = new Intl.DateTimeFormat('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(start));
  return `${date} · ${formatSlotTime(start, end)}`;
}

function renderSlotsForDate(date: string) {
  const slots = loadedSlots.filter((slot) => localDateKey(new Date(slot.startsAt)) === date);
  slotList.replaceChildren();
  selectedSlotId = '';
  slotField.value = '';
  selectedSlotLabel.textContent = 'Vyberte časový slot pro zvolený den.';
  if (!slots.length) {
    slotList.innerHTML = '<p>Pro tento den už nejsou volné časy.</p>';
    return;
  }
  for (const slot of slots) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slot-option';
    button.textContent = formatSlotTime(slot.startsAt, slot.endsAt);
    button.setAttribute('aria-pressed', String(slot.id === selectedSlotId));
    button.addEventListener('click', () => {
      selectedSlotId = slot.id;
      slotField.value = slot.id;
      selectedSlotLabel.textContent = `Vybraný termín: ${formatSelectedSlot(slot.startsAt, slot.endsAt)}.`;
      slotList
        .querySelectorAll('.slot-option')
        .forEach((item) => item.setAttribute('aria-pressed', 'false'));
      button.setAttribute('aria-pressed', 'true');
      error.textContent = '';
    });
    slotList.append(button);
  }
}

function renderCalendar() {
  const availableDates = new Set(loadedSlots.map((slot) => localDateKey(new Date(slot.startsAt))));
  calendarDays.replaceChildren();
  calendarTitle.textContent = new Intl.DateTimeFormat('cs-CZ', {
    month: 'long',
    year: 'numeric',
  }).format(monthCursor);
  const first = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0).getDate();
  for (let i = 0; i < offset; i += 1) calendarDays.append(document.createElement('span'));
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day);
    const key = localDateKey(date);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-day';
    button.textContent = String(day);
    button.disabled = !availableDates.has(key);
    if (availableDates.has(key)) button.classList.add('available');
    if (selectedDate === key) button.classList.add('selected');
    button.addEventListener('click', () => {
      selectedDate = key;
      renderCalendar();
      renderSlotsForDate(key);
    });
    calendarDays.append(button);
  }
  if (!selectedDate) slotList.innerHTML = '<p>Vyberte zvýrazněný den v kalendáři.</p>';
}

async function loadSlots(findNearest = false) {
  const branch = field('branch').value;
  const seq = ++slotSequence;
  loadedSlots = [];
  slotField.value = '';
  selectedDate = '';
  calendarTitle.textContent = 'Načítáme termíny…';
  calendarDays.replaceChildren();
  slotList.innerHTML = '<p>Načítáme volné termíny…</p>';
  if (!branch) return;
  try {
    // Search at most one year ahead when the calendar first opens. Manual month
    // navigation still shows the requested month, including an empty one.
    const monthsToCheck = findNearest ? 12 : 1;
    for (let offset = 0; offset < monthsToCheck; offset += 1) {
      const month = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + offset, 1);
      const from = new Date(month.getFullYear(), month.getMonth(), 1);
      const to = new Date(month.getFullYear(), month.getMonth() + 1, 0);
      const response = await fetch(
        `/api/slots?branch=${encodeURIComponent(branch)}&from=${localDateKey(from)}&to=${localDateKey(to)}`,
      );
      const result = (await response.json()) as { ok: boolean; slots?: Slot[]; message?: string };
      if (seq !== slotSequence) return;
      if (!response.ok || !result.ok) {
        renderCalendar();
        slotList.textContent = result.message ?? 'Termíny se nepodařilo načíst.';
        return;
      }
      if (result.slots?.length) {
        monthCursor = month;
        loadedSlots = result.slots;
        renderCalendar();
        return;
      }
      if (offset === monthsToCheck - 1) {
        renderCalendar();
        slotList.textContent = findNearest
          ? 'V následujících 12 měsících nejsou vypsané volné termíny. Kontaktujte prosím pobočku.'
          : (result.message ?? 'V tomto měsíci nejsou volné termíny. Zkuste další měsíc.');
      }
    }
  } catch {
    if (seq !== slotSequence) return;
    calendarTitle.textContent = 'Termíny se nepodařilo načíst';
    slotList.innerHTML = '<p>Zkuste to prosím znovu.</p>';
  }
}

async function submitOrder() {
  if (!validQuote) {
    error.textContent = 'Nejdříve vyberte dostupný kurz.';
    return;
  }
  if (requiresAppointment() && !slotField.value) {
    error.textContent = 'Vyberte prosím termín zápisu v kalendáři.';
    slotList.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  const fields = form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
    `[data-step="${step}"] input,[data-step="${step}"] select`,
  );
  for (const el of fields) {
    if (el.closest('[hidden]')) continue;
    if (!el.checkValidity()) {
      error.textContent = el.validationMessage;
      el.reportValidity();
      return;
    }
  }
  const submit = document.querySelector<HTMLButtonElement>('#order-submit')!;
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = 'Odesíláme…';
  error.textContent = '';
  let captchaToken: string;
  try {
    captchaToken = await getCaptchaToken();
  } catch {
    error.textContent = 'Bezpečnostní ověření se nepodařilo načíst. Zkuste to prosím znovu.';
    submit.disabled = false;
    submit.textContent = 'Odeslat objednávku';
    return;
  }
  const body = {
    ...(requiresAppointment() ? { slotId: slotField.value } : {}),
    contact: {
      firstName: field('firstName').value,
      lastName: field('lastName').value,
      email: field('email').value,
      phone: field('phone').value,
    },
    note: field('note').value,
    ...(campaign ? { campaign } : {}),
    ...(groupToken ? { groupToken } : {}),
    selection: selectionWithAddons(),
    priceVersion: validQuote.priceVersion,
    captchaToken,
    termsAccepted: (field('terms') as HTMLInputElement).checked,
    privacyAccepted: true,
    marketingAccepted: (field('marketing') as HTMLInputElement).checked,
    ...(readAdAttribution() ? { attribution: readAdAttribution() } : {}),
  };
  try {
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as {
      ok: boolean;
      code?: string;
      thankYouUrl?: string;
      publicCode?: string;
      orderId?: string;
    };
    if (!response.ok || !result.ok) {
      error.textContent =
        result.code === 'RATE_LIMITED'
          ? 'Odeslali jste příliš mnoho pokusů. Zkuste to prosím později.'
          : result.code === 'BOOKING_NOT_CONFIGURED'
            ? 'Objednávky jsou v rozhraní spuštěné, ale server ještě nemá nastavenou databázi Supabase.'
            : result.code === 'INVALID_REQUEST'
              ? 'Zkontrolujte prosím kontaktní údaje, zejména e-mail a telefonní číslo, a zkuste to znovu.'
              : result.code === 'CAPTCHA_FAILED'
                ? 'Bezpečnostní ověření se nepodařilo. Zkuste objednávku odeslat znovu.'
                : 'Objednávku se nepodařilo uložit. Zkontrolujte výběr a zkuste to znovu.';
      submit.disabled = false;
      submit.textContent = 'Odeslat objednávku';
      return;
    }
    dirty = false;
    if (result.publicCode && typeof result.orderId === 'string') {
      try {
        // Send only non-personal conversion fields before leaving for the private receipt.
        const detail = { branch: body.selection.branch, course: body.selection.course };
        window.dispatchEvent(
          new CustomEvent('bubu:tracking', {
            detail: {
              name: 'generate_lead',
              ...detail,
              applicationId: result.orderId,
              ...(campaign ? { campaign } : {}),
            },
          }),
        );
        if (groupToken)
          window.dispatchEvent(
            new CustomEvent('bubu:tracking', {
              detail: {
                name: 'school_booking_complete',
                ...detail,
                partnerSchool: 'gymnazium_manna',
              },
            }),
          );
      } catch {
        // Tracking must never interrupt the redirect.
      }
    }
    window.location.href =
      result.thankYouUrl ?? `/dekujeme?kod=${encodeURIComponent(result.publicCode ?? '')}`;
  } catch {
    error.textContent = 'Objednávku se nepodařilo odeslat. Zkuste to prosím znovu.';
    submit.disabled = false;
    submit.textContent = 'Odeslat objednávku';
  }
}

// Shared application links use the same opening flow as enrollment buttons.
if (new URL(window.location.href).searchParams.get('prihlaska') === '1') openOrder();
