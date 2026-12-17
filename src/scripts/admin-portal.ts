// Keep dashboard navigation and actions in place while replacing the panel contents.
const dashboardSelector = '.admin-section[data-admin-enhance="true"]';
let pending = false;
let statusTimer: number | undefined;

function dashboard() {
  return document.querySelector<HTMLElement>(dashboardSelector);
}

function statusElement() {
  let element = document.querySelector<HTMLElement>('#admin-ajax-status');
  if (!element) {
    element = document.createElement('div');
    element.id = 'admin-ajax-status';
    element.className = 'admin-ajax-status';
    element.setAttribute('role', 'status');
    element.setAttribute('aria-live', 'polite');
    element.hidden = true;
    document.body.append(element);
  }
  return element;
}

function showStatus(message: string, error = false, duration = 0) {
  const element = statusElement();
  window.clearTimeout(statusTimer);
  element.textContent = message;
  element.dataset.error = String(error);
  element.setAttribute('role', error ? 'alert' : 'status');
  element.hidden = false;
  if (duration) statusTimer = window.setTimeout(() => (element.hidden = true), duration);
}

function panelPosition(source?: Element | null) {
  const panel = source?.closest<HTMLElement>('[data-admin-panel]');
  return panel?.dataset.adminPanel
    ? { key: panel.dataset.adminPanel, top: panel.getBoundingClientRect().top }
    : null;
}

function resultMessage(url: URL, next: HTMLElement, wasPost: boolean) {
  const result = url.searchParams.get('actionResult');
  if (result === 'email_failed')
    return {
      text: 'Změna byla uložená, ale e-mail se nepodařilo zařadit k odeslání.',
      error: true,
    };
  if (result === 'attended')
    return { text: 'Nástup potvrzen. E-mail byl zařazen k odeslání.', error: false };
  if (result === 'no_show')
    return {
      text: 'Nedostavení zaznamenáno. První e-mail byl zařazen k odeslání, druhá upomínka je naplánovaná za 3 dny.',
      error: false,
    };
  if (result === 'cancelled')
    return { text: 'Objednávka zrušena. E-mail byl zařazen k odeslání.', error: false };
  if (result === 'rescheduled')
    return { text: 'Zápis přeplánován. Potvrzení bylo zařazeno k odeslání.', error: false };
  const scheduleResult = url.searchParams.get('scheduleResult');
  if (scheduleResult) {
    const notice = next.querySelector<HTMLElement>('[data-schedule-result]');
    return {
      text: notice?.textContent?.trim() || 'Správa termínů byla aktualizována.',
      error: Boolean(notice?.classList.contains('schedule-error')),
    };
  }
  const reportResult = url.searchParams.get('reportResult');
  if (reportResult)
    return {
      text:
        reportResult === 'sent'
          ? 'Report byl odeslán nebo již dříve doručen.'
          : 'Report se nepodařilo odeslat.',
      error: reportResult !== 'sent',
    };
  return { text: wasPost ? 'Změna byla uložena.' : 'Přehled aktualizován.', error: false };
}

async function updateDashboard(
  url: URL,
  options: {
    formData?: FormData;
    source?: Element | null;
    historyMode: 'push' | 'replace' | 'none';
  },
) {
  const current = dashboard();
  if (!current || pending) return;
  pending = true;
  current.setAttribute('aria-busy', 'true');
  const anchor = panelPosition(options.source);
  const originalScroll = window.scrollY;
  const button =
    options.source instanceof HTMLFormElement
      ? options.source.querySelector<HTMLButtonElement>('button[type="submit"]')
      : null;
  const previousButtonText = button?.textContent ?? '';
  if (button) {
    button.disabled = true;
    button.textContent = options.formData ? 'Ukládám…' : 'Načítám…';
  }
  showStatus(options.formData ? 'Ukládám změnu…' : 'Načítám přehled…');
  let actionCompleted = false;
  try {
    let response = await fetch(url, {
      method: options.formData ? 'POST' : 'GET',
      body: options.formData,
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'follow',
      headers: {
        Accept: options.formData ? 'application/json' : 'text/html',
        ...(options.formData ? { 'X-Admin-Async': '1' } : {}),
      },
    });
    if (response.status === 401) {
      window.location.assign('/sprava');
      return;
    }
    if (!response.ok) {
      const detail = response.headers.get('content-type')?.includes('text/plain')
        ? (await response.text()).trim().slice(0, 240)
        : '';
      throw new Error(detail || 'Požadavek se nepodařilo dokončit.');
    }
    if (options.formData && response.headers.get('content-type')?.includes('application/json')) {
      const result: unknown = await response.json();
      actionCompleted = true;
      const destination =
        result && typeof result === 'object' && 'redirectTo' in result
          ? new URL(String(result.redirectTo), window.location.origin)
          : null;
      if (
        !destination ||
        destination.origin !== window.location.origin ||
        destination.pathname !== '/sprava'
      )
        throw new Error('Změna byla uložena, ale přehled se nepodařilo načíst. Obnovte stránku.');
      response = await fetch(destination, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'text/html' },
      });
      if (!response.ok)
        throw new Error('Změna byla uložena, ale přehled se nepodařilo načíst. Obnovte stránku.');
    }
    const finalUrl = new URL(response.url);
    if (!options.formData && url.hash.startsWith('#entry-')) finalUrl.hash = url.hash;
    if (finalUrl.origin === window.location.origin && finalUrl.pathname === '/sprava/prihlaseni') {
      window.location.assign(finalUrl.href);
      return;
    }
    if (finalUrl.origin !== window.location.origin || finalUrl.pathname !== '/sprava')
      throw new Error('Nepodařilo se načíst přehled.');
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const next = page.querySelector<HTMLElement>(dashboardSelector);
    if (!next) {
      window.location.assign(finalUrl.href);
      return;
    }
    const message = resultMessage(finalUrl, next, Boolean(options.formData));
    const changedView = current.dataset.view !== next.dataset.view;
    current.querySelector<HTMLDialogElement>('dialog.admin-drawer[open]')?.close();
    current.replaceWith(next);
    document.title = page.title || document.title;
    if (options.historyMode !== 'none') {
      window.history[options.historyMode === 'push' ? 'pushState' : 'replaceState'](
        {},
        '',
        finalUrl,
      );
    }
    const updatedPanel =
      anchor && next.querySelector<HTMLElement>(`[data-admin-panel="${anchor.key}"]`);
    const entry = finalUrl.hash.startsWith('#entry-')
      ? document.getElementById(finalUrl.hash.slice(1))
      : null;
    if (entry) entry.scrollIntoView({ block: 'center' });
    else if (changedView) window.scrollTo(0, 0);
    else if (updatedPanel && anchor)
      window.scrollBy(0, updatedPanel.getBoundingClientRect().top - anchor.top);
    else window.scrollTo(0, originalScroll);
    if (changedView && !options.formData && !message.error) statusElement().hidden = true;
    else showStatus(message.text, message.error, message.error ? 8000 : 4000);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Akci se nepodařilo dokončit.';
    const drawerError = current.querySelector('.admin-drawer [role="alert"]');
    if (drawerError) {
      drawerError.textContent = message;
      drawerError.scrollIntoView({ block: 'center' });
    }
    showStatus(
      actionCompleted && !message.includes('Změna byla uložena')
        ? `Změna byla uložena. ${message}`
        : message,
      true,
      8000,
    );
  } finally {
    pending = false;
    dashboard()?.removeAttribute('aria-busy');
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = previousButtonText;
    }
  }
}

function confirmAction(form: HTMLFormElement) {
  if (form.matches('[data-cancel-order]'))
    return window.confirm(
      'Opravdu zrušit objednávku? Zmizí z běžného přehledu a termín se uvolní. Případná další upomínka se zruší. Zákazníkovi odejde neutrální potvrzení o zrušení.',
    );
  if (form.matches('[data-no-show-order]'))
    return window.confirm(
      'Potvrdit, že zákazník nedorazil na zápis? Odešleme mu e-mail s možností zvolit nový termín.',
    );
  if (form.matches('[data-schedule-confirm]'))
    return window.confirm(form.dataset.scheduleConfirm ?? 'Potvrdit změnu termínu?');
  return true;
}

const slotRequests = new WeakMap<HTMLFormElement, AbortController>();
const slotTime = new Intl.DateTimeFormat('cs-CZ', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Prague',
});
const slotDate = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
  timeZone: 'Europe/Prague',
});

document.addEventListener('change', async (event) => {
  const field = event.target;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
  const form = field.form;
  const branch = form?.dataset.rescheduleBranch;
  if (!form || !branch) return;

  const select = form.querySelector<HTMLSelectElement>('[name="slotId"]')!;
  const save = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const status = form.querySelector<HTMLElement>('[data-slot-status]')!;
  if (field === select) {
    save.disabled = !select.value;
    return;
  }
  if (field.name !== 'newDate') return;

  slotRequests.get(form)?.abort();
  select.disabled = true;
  save.disabled = true;
  status.textContent = '';
  select.replaceChildren(new Option('Nejprve vyberte den', ''));
  if (!field.value || !field.validity.valid) return;

  const controller = new AbortController();
  slotRequests.set(form, controller);
  const date = field.value;
  const params = new URLSearchParams({ branch, from: date, to: date });
  const currentStart = Date.parse(String(new FormData(form).get('expectedStartsAt')));
  select.replaceChildren(new Option('Načítám volné časy…', ''));
  try {
    const response = await fetch(`/api/slots?${params}`, { signal: controller.signal });
    if (!response.ok) throw new Error('Unavailable');
    const data = (await response.json()) as {
      slots: { id: string; startsAt: string; endsAt: string; remaining: number }[];
    };
    if (controller.signal.aborted || !form.isConnected) return;
    const options = data.slots
      .filter((slot) => {
        const start = new Date(slot.startsAt);
        return (
          slot.remaining > 0 && start.getTime() !== currentStart && slotDate.format(start) === date
        );
      })
      .map(
        (slot) =>
          new Option(
            `${slotTime.format(new Date(slot.startsAt))}–${slotTime.format(new Date(slot.endsAt))}`,
            slot.id,
          ),
      );
    select.replaceChildren(new Option('Vyberte čas', ''), ...options);
    select.disabled = options.length === 0;
    if (!options.length) {
      select.replaceChildren(new Option('Žádný volný čas', ''));
      status.textContent = 'Na tento den není volný termín. Vyberte jiný den.';
    }
  } catch {
    if (controller.signal.aborted || !form.isConnected) return;
    select.replaceChildren(new Option('Časy nejsou dostupné', ''));
    status.textContent = 'Volné časy se nepodařilo načíst. Zkuste vybrat den znovu.';
  }
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.closest(dashboardSelector)) return;
  if (form.querySelector('[name="intent"][value="logout"]')) return;
  const url = new URL(form.action);
  if (
    url.origin !== window.location.origin ||
    (url.pathname !== '/sprava' && !url.pathname.startsWith('/sprava/'))
  )
    return;
  event.preventDefault();
  if (pending || !confirmAction(form)) return;
  const data = new FormData(form);
  if (form.method.toLowerCase() === 'get') {
    const params = new URLSearchParams();
    data.forEach((value, key) => params.append(key, String(value)));
    url.search = params.toString();
    void updateDashboard(url, { source: form, historyMode: 'push' });
  } else {
    void updateDashboard(url, { formData: data, source: form, historyMode: 'replace' });
  }
});

document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (!link?.closest(dashboardSelector) || link.hasAttribute('download') || event.defaultPrevented)
    return;
  if (
    event instanceof MouseEvent &&
    (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
  )
    return;
  const url = new URL(link.href);
  if (
    url.origin !== window.location.origin ||
    url.pathname !== '/sprava' ||
    (link.target && link.target !== '_self')
  )
    return;
  event.preventDefault();
  if (!pending) void updateDashboard(url, { source: link, historyMode: 'push' });
});

window.addEventListener('popstate', () => {
  if (!dashboard()) return;
  if (pending) {
    window.location.reload();
    return;
  }
  void updateDashboard(new URL(window.location.href), { historyMode: 'none' });
});

document.documentElement.classList.add('js-admin');
document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element) || !target.closest(dashboardSelector)) return;
  const toggle = target.closest('.nav-toggle');
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
    return;
  }
  const summary = target.closest<HTMLElement>('.order-detail > summary');
  const card = summary?.nextElementSibling;
  if (!summary || !card || !window.HTMLDialogElement) return;
  event.preventDefault();
  const dialog = document.createElement('dialog');
  dialog.className = 'admin-drawer';
  dialog.setAttribute('aria-label', 'Detail objednávky');
  const close = document.createElement('button');
  close.className = 'admin-drawer-close';
  close.type = 'button';
  close.textContent = 'Zavřít ×';
  close.onclick = () => dialog.close();
  const error = document.createElement('div');
  error.setAttribute('role', 'alert');
  const parent = summary.parentElement!;
  // Keep forms inside the current dashboard for delegated submits and slot loading.
  parent.after(dialog);
  dialog.append(close, error, card);
  dialog.addEventListener(
    'close',
    () => {
      parent.append(card);
      dialog.remove();
      summary.focus({ preventScroll: true });
    },
    { once: true },
  );
  dialog.showModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    const toggle = dashboard()?.querySelector<HTMLButtonElement>('.nav-toggle[aria-expanded=true]');
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    }
  }
});

function previewSurvey(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const survey = target.closest<HTMLElement>('[data-survey]');
  if (!survey) return;
  const fields = Array.from(survey.querySelectorAll('fieldset'));
  const back = survey.querySelector<HTMLButtonElement>('[data-back]')!;
  const next = survey.querySelector<HTMLButtonElement>('[data-next]')!;
  let index = Number(survey.dataset.step ?? 0);
  const skipParents = survey.querySelector('[name=q7]:checked')?.matches('[value="0"],[value="4"]');
  if (target === next)
    index = index === fields.length ? 0 : index === 7 && skipParents ? 9 : index + 1;
  if (target === back) index = index === 9 && skipParents ? 7 : index - 1;
  if (index === 0 && target === next)
    survey.querySelectorAll('input').forEach((el) => {
      el.checked = false;
      el.disabled = false;
    });
  survey.dataset.step = String(index);
  fields.forEach((f, i) => (f.hidden = i !== index));
  const done = index === fields.length;
  const count = fields[index]?.querySelectorAll('input:checked').length ?? 0;
  if (index === 4)
    fields[index]
      ?.querySelectorAll<HTMLInputElement>('input')
      .forEach((el) => (el.disabled = !el.checked && count >= 3));
  survey.querySelector<HTMLElement>('[data-finish]')!.hidden = !done;
  back.hidden = !index || done;
  next.textContent = done
    ? 'Začít znovu'
    : index === fields.length - 1
      ? 'Dokončit náhled'
      : 'Další';
  next.disabled = !done && !count;
}
document.addEventListener('click', previewSurvey);
