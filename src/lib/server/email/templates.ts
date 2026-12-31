import type { EmailMessage } from '../../integrations/contracts';
import type { AdminAppointment } from '../../supabase/booking-repository';
import type { PublicOrderOverview, OrderAddon, Contact } from '../../booking/repository';
import type { Selection, Quote } from '../../pricing/quote';
import { branches } from '../../catalog';
import { money } from '../../format';
import { branchLabel, courseLabel, selectionLabel, packageLabel } from '../../order-display';
import {
  licenceReturnDocuments,
  licenceReturnFeeDescription,
  licenceReturnDrivingConditions,
} from '../../licence-return';
import {
  autoSchoolAppLinks,
  categoryBEnrollmentGuide,
  isCategoryBCourse,
} from './enrollment-guide';
import {
  escapeHtml,
  eventKey,
  formatEmailDate,
  formatEmailDateTime,
  monthLabel,
  stripHeader,
} from './utils';

const ORDER_FROM = 'Autoškola BuBu <objednavky@autoskolabubu.cz>';
const CONTACT_FROM = 'Autoškola BuBu web <objednavky@autoskolabubu.cz>';
const ORDER_REPLY_TO = 'objednavky@autoskolabubu.cz';

export type CreatedOrderEmailInput = {
  orderId: string;
  publicCode: string;
  contact: Contact;
  note: string;
  campaign?: 'zimni-kampan';
  selection: Selection;
  price: Extract<Quote, { ok: true }>;
  addons: OrderAddon[];
  appointment: { id: string; startsAt: string; endsAt: string } | null;
  createdAt: Date;
  thankYouUrl: string;
  manageUrl: string;
  applicationFormUrl: string;
  notificationEmail?: string;
};

function layout(title: string, body: string, logoUrl?: string) {
  const brand = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="Autoškola BuBu" width="150" style="display:block;width:150px;max-width:100%;height:auto;margin:0 0 20px;border:0;">`
    : '<p style="margin:0 0 12px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#4daeb6;font-weight:700;">Autoškola BuBu</p>';
  return `<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="margin:0;background:#f4faf9;font-family:Arial,Helvetica,sans-serif;color:#17345d;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">Řidičák bez stresu – Autoškola BuBu</div><main style="max-width:680px;margin:0 auto;padding:28px 16px;"><section style="background:#ffffff;border:1px solid #dcebea;border-radius:24px;padding:28px;box-shadow:0 16px 40px rgba(23,52,93,.08);">${brand}<h1 style="margin:0 0 20px;font-size:28px;line-height:1.15;color:#17345d;">${escapeHtml(title)}</h1>${body}</section><p style="margin:18px 4px 0;font-size:13px;line-height:1.6;color:#667998;">Tento e-mail se týká objednávky nebo dotazu na webu Autoškoly BuBu. Pokud jste ho nečekali, napište nám prosím na objednavky@autoskolabubu.cz.</p></main></body></html>`;
}

function rows(items: Array<[string, string]>) {
  return `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;">${items
    .map(
      ([label, value]) =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid #e8f0f0;color:#667998;width:42%;">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e8f0f0;font-weight:700;color:#17345d;">${escapeHtml(value)}</td></tr>`,
    )
    .join('')}</table>`;
}

function addonText(addons: OrderAddon[]) {
  if (!addons.length) return 'bez doplňků';
  return addons.map((item) => `${item.title} × ${item.quantity} (${money(item.total)})`).join(', ');
}

function branchAddress(id: string) {
  return branches.find((branch) => branch.id === id)?.address ?? branchLabel(id);
}

function noteHtml(note: string) {
  if (!note) return '';
  return `<section style="background:#f4faf9;border:1px solid #dcebea;border-radius:18px;padding:18px;margin:22px 0;"><h2 style="font-size:19px;margin:0 0 8px;color:#17345d;">Poznámka k objednávce</h2><p style="margin:0;white-space:pre-wrap;font-size:15px;line-height:1.6;color:#17345d;">${escapeHtml(note)}</p></section>`;
}

function paymentDetails(amount: number, isKladno: boolean) {
  if (isKladno) {
    const paymentText =
      'Odpovědí na tento e-mail nám napište, zda chcete kurz uhradit v hotovosti, bankovním převodem, nebo po písemně evidované dohodě například ve třech splátkách. Platební údaje, výši splátek a termíny úhrady vám potvrdíme e-mailem.';
    return {
      html: `<li style="margin-top:12px;"><strong>Zvolte způsob platby.</strong> ${paymentText} Celé kurzovné je nutné uhradit před ukončením výuky a výcviku.</li>`,
      text: [
        `3. Zvolte způsob platby. ${paymentText}`,
        'Celé kurzovné je nutné uhradit před ukončením výuky a výcviku.',
      ],
    };
  }
  const splitHtml =
    amount === 25900
      ? '<li>po písemně evidované dohodě například ve třech splátkách: první splátka <strong>8 700 Kč</strong>, druhá splátka <strong>8 600 Kč</strong> a třetí splátka <strong>8 600 Kč</strong>.</li>'
      : '<li>po písemně evidované dohodě ve splátkách: konkrétní výši jednotlivých splátek s vámi potvrdíme při zápisu.</li>';
  const splitText =
    amount === 25900
      ? 'po písemně evidované dohodě například ve třech splátkách: první splátka 8 700 Kč, druhá splátka 8 600 Kč a třetí splátka 8 600 Kč.'
      : 'po písemně evidované dohodě ve splátkách: konkrétní výši jednotlivých splátek s vámi potvrdíme při zápisu.';
  return {
    html: `<li style="margin-top:12px;"><strong>Rozmyslete si platbu kurzu.</strong> Před zápisem si rozmyslete, jak chcete kurz uhradit. Na zápise nám vybranou možnost řeknete a společně domluvíme další postup.<ul style="margin:10px 0 0;padding-left:22px;"><li>v hotovosti při zápisu,</li><li>bankovním převodem nejpozději do 5 dnů od zápisu,</li>${splitHtml}</ul>Celé kurzovné je nutné uhradit před ukončením výuky a výcviku.</li>`,
    text: [
      '3. Rozmyslete si platbu kurzu. Před zápisem si rozmyslete, jak chcete kurz uhradit. Na zápise nám vybranou možnost řeknete a společně domluvíme další postup.',
      'Možnosti platby:',
      '- v hotovosti při zápisu,',
      '- bankovním převodem nejpozději do 5 dnů od zápisu,',
      `- ${splitText}`,
      'Celé kurzovné je nutné uhradit před ukončením výuky a výcviku.',
    ],
  };
}

function preparationDetails(applicationFormUrl: string, amount: number, isKladno: boolean) {
  const payment = paymentDetails(amount, isKladno);
  const medicalText = `Zdravotní posudek vydává zpravidla váš registrující praktický lékař. Elektronický posudek najdete v aplikaci EZKarta. Jako autoškola k němu nemáme přístup, proto si ho prosím stáhněte a vytiskněte. Posudek nesmí být ke dni podání žádosti o přijetí k výuce a výcviku starší než 3 měsíce.`;
  const applicationHtml = isKladno
    ? `Vyplňte první část „Vyplňuje žadatel“ a přihlášku podepište. Kopii nám pošlete odpovědí na tento e-mail. Originál vytiskněte <strong>oboustranně</strong> a vezměte s sebou na první hodinu teorie. Pokud vám ještě není 18 let, přihlášku podepisuje také zákonný zástupce.`
    : `Vyplňte první část „Vyplňuje žadatel“, přihlášku vytiskněte <strong>oboustranně</strong>, vyplňte, podepište a přineste s sebou k zápisu. Pokud vám ještě není 18 let, přihlášku podepisuje také zákonný zástupce.`;
  const applicationText = isKladno
    ? 'Vyplňte první část „Vyplňuje žadatel“ a přihlášku podepište. Kopii nám pošlete odpovědí na tento e-mail. Originál vytiskněte oboustranně a vezměte s sebou na první hodinu teorie. Pokud vám ještě není 18 let, přihlášku podepisuje také zákonný zástupce.'
    : 'Vyplňte první část „Vyplňuje žadatel“, přihlášku vytiskněte oboustranně, vyplňte, podepište a přineste s sebou k zápisu. Pokud vám ještě není 18 let, přihlášku podepisuje také zákonný zástupce.';
  const medicalDelivery = isKladno
    ? 'Posudek nám pošlete odpovědí na tento e-mail a vytištěný originál vezměte na první hodinu teorie.'
    : 'Vytištěný zdravotní posudek přineste společně s přihláškou k zápisu.';
  const preparationTitle = isKladno ? 'Co je potřeba udělat' : 'Co připravit před zápisem';
  return {
    html: `<section style="background:#f4faf9;border:1px solid #dcebea;border-radius:18px;padding:18px;margin:22px 0;"><h2 style="font-size:19px;margin:0 0 12px;color:#17345d;">${preparationTitle}</h2><ol style="padding-left:22px;margin:0;color:#17345d;font-size:15px;line-height:1.7;"><li><strong>Vyplňte přihlášku.</strong> Přihlášku najdete v příloze tohoto e-mailu i na odkazu: <a href="${escapeHtml(applicationFormUrl)}" style="color:#17345d;font-weight:700;">přihláška k výcviku</a>. ${applicationHtml}</li><li style="margin-top:12px;"><strong>Vyřiďte zdravotní posudek.</strong> ${medicalText} ${medicalDelivery}</li>${payment.html}</ol>${isKladno ? '<p style="margin:16px 0 0;font-size:15px;line-height:1.6;color:#17345d;"><strong>Nezapomeňte:</strong> Bez originálu oboustranně vytištěné a podepsané přihlášky a zdravotního posudku není možné zahájit výuku a výcvik.</p>' : ''}</section>`,
    text: [
      `${preparationTitle}:`,
      `1. Vyplňte přihlášku. Přihlášku najdete v příloze tohoto e-mailu i zde: ${applicationFormUrl}. ${applicationText}`,
      `2. Vyřiďte zdravotní posudek. ${medicalText} ${medicalDelivery}`,
      ...payment.text,
      ...(isKladno
        ? [
            'Nezapomeňte: Bez originálu oboustranně vytištěné a podepsané přihlášky a zdravotního posudku není možné zahájit výuku a výcvik.',
          ]
        : []),
    ],
  };
}

export function orderConfirmationEmail(input: CreatedOrderEmailInput): EmailMessage {
  const isKladno = input.selection.branch === 'kladno';
  const appointmentText = input.appointment
    ? formatEmailDateTime(input.appointment.startsAt)
    : 'Termín zápisu zatím není vybraný';
  const isRefresher = input.selection.course === 'kondicni';
  const isLicenceReturn = input.selection.course === 'vraceni';
  const preparation = isLicenceReturn
    ? {
        html: `<h2>Potřebné doklady</h2><ul>${licenceReturnDocuments.map((document) => `<li>${escapeHtml(document)}</li>`).join('')}</ul><p>${isKladno ? 'Způsob předání dokladů a další postup s vámi domluvíme e-mailem.' : 'Při zápisu ověříme doklady a domluvíme další postup.'}</p><p>${escapeHtml(licenceReturnFeeDescription)}</p><p>${escapeHtml(licenceReturnDrivingConditions)}</p>`,
        text: [
          'Potřebné doklady:',
          ...licenceReturnDocuments,
          isKladno
            ? 'Způsob předání dokladů a další postup s vámi domluvíme e-mailem.'
            : 'Při zápisu ověříme doklady a domluvíme další postup.',
          licenceReturnFeeDescription,
          licenceReturnDrivingConditions,
        ],
      }
    : isRefresher
      ? {
          html: isKladno
            ? '<h2>Co bude dál</h2><p>Na Kladně se přihlásíte online bez osobního zápisu. Pobočka Vás e-mailem kontaktuje s pokyny k platbě a domluvě kondičních jízd. Připravte si platný řidičský průkaz skupiny B.</p>'
            : '<h2>Co připravit</h2><p>Na zápis si vezměte občanský průkaz a platný řidičský průkaz skupiny B. Domluvíme s Vámi platbu a termíny kondičních jízd. Zvolený termín je termín zápisu, nikoli samotné jízdy.</p>',
          text: [
            isKladno
              ? 'Na Kladně se přihlásíte online bez osobního zápisu. Pobočka Vás e-mailem kontaktuje s pokyny k platbě a domluvě kondičních jízd. Připravte si platný řidičský průkaz skupiny B.'
              : 'Co připravit: občanský průkaz a platný řidičský průkaz skupiny B. Domluvíme s Vámi platbu a termíny kondičních jízd. Zvolený termín je termín zápisu, nikoli samotné jízdy.',
          ],
        }
      : preparationDetails(input.applicationFormUrl, input.price.amount, isKladno);
  const manageLink = input.appointment
    ? ` <a href="${escapeHtml(input.manageUrl)}" style="display:inline-block;color:#17345d;text-decoration:underline;margin-left:12px;font-weight:700;">Změnit termín zápisu</a>`
    : '';
  const body = [
    `<p style="font-size:17px;line-height:1.65;margin:0 0 16px;">Dobrý den, ${escapeHtml(input.contact.firstName)}, děkujeme za objednávku. Níže najdete přehled a ${isKladno ? 'pokyny k zahájení výuky' : 'co je potřeba připravit před zápisem'}.</p>`,
    rows([
      ['Číslo objednávky', input.publicCode],
      ['Kurz', selectionLabel(input.selection)],
      ['Pobočka', branchLabel(input.selection.branch)],
      ['Balíček', packageLabel(input.selection.package, input.selection)],
      ['Doplňky', addonText(input.addons)],
      ['Celková hodnota objednávky', money(input.price.amount)],
      ...(isKladno
        ? ([['Zahájení výuky', 'Podrobnosti vám zašleme e-mailem.']] as Array<[string, string]>)
        : ([
            ['Termín zápisu', appointmentText],
            ['Adresa zápisu', branchAddress(input.selection.branch)],
          ] as Array<[string, string]>)),
    ]),
    noteHtml(input.note),
    preparation.html,
    `<p style="margin:24px 0;"><a href="${escapeHtml(input.thankYouUrl)}" style="display:inline-block;background:#4daeb6;color:#ffffff;text-decoration:none;padding:13px 18px;border-radius:999px;font-weight:700;">Zobrazit objednávku</a>${manageLink}</p>`,
    ...(isKladno || isRefresher || isLicenceReturn
      ? []
      : [
          `<p style="font-size:15px;line-height:1.6;color:#667998;margin:0;">Na zápis si prosím vezměte občanský průkaz, originál přihlášky a zdravotní posudek.</p>`,
        ]),
  ].join('');
  const text = [
    `Dobrý den, ${input.contact.firstName}, děkujeme za objednávku v Autoškole BuBu.`,
    '',
    `Číslo objednávky: ${input.publicCode}`,
    `Kurz: ${selectionLabel(input.selection)}`,
    `Pobočka: ${branchLabel(input.selection.branch)}`,
    `Balíček: ${packageLabel(input.selection.package, input.selection)}`,
    `Doplňky: ${addonText(input.addons)}`,
    `Celková hodnota objednávky: ${money(input.price.amount)}`,
    ...(isKladno
      ? ['Zahájení výuky: Podrobnosti vám zašleme e-mailem.']
      : [
          `Termín zápisu: ${appointmentText}`,
          `Adresa zápisu: ${branchAddress(input.selection.branch)}`,
        ]),
    ...(input.note ? ['', 'Poznámka k objednávce:', input.note] : []),
    '',
    ...preparation.text,
    '',
    `Přehled objednávky: ${input.thankYouUrl}`,
    ...(input.appointment ? [`Změna nebo zrušení termínu zápisu: ${input.manageUrl}`] : []),
    '',
  ].join('\n');
  return {
    idempotencyKey: eventKey('order-confirmation', input.orderId),
    eventType: 'order_confirmation',
    orderId: input.orderId,
    appointmentId: input.appointment?.id,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.contact.email,
    subject: `Potvrzení objednávky ${input.publicCode} – Autoškola BuBu`,
    html: layout('Potvrzení objednávky', body),
    text,
    tag: 'order-confirmation',
    metadata: {
      publicCode: input.publicCode,
      course: input.selection.course,
      branch: input.selection.branch,
    },
  };
}
export function internalNewOrderEmail(input: CreatedOrderEmailInput): EmailMessage | null {
  if (!input.notificationEmail) return null;
  const appointmentText = input.appointment
    ? formatEmailDateTime(input.appointment.startsAt)
    : 'bez termínu osobního zápisu';
  const name = `${input.contact.firstName} ${input.contact.lastName}`;
  const kladnoNote =
    input.selection.branch === 'kladno'
      ? '<p style="margin:0 0 18px;padding:14px 16px;border-radius:12px;background:#fff4d6;color:#5e4500;font-weight:700;">Kladno: přihlášení proběhlo online. Navazující komunikaci o dokumentech a zahájení výuky vyřiďte e-mailem.</p>'
      : '';
  const body = `${kladnoNote}${rows([
    ['Zákazník', name],
    ['E-mail', input.contact.email],
    ['Telefon', input.contact.phone],
    ['Objednávka', input.publicCode],
    ...(input.campaign ? ([['Zdroj', 'Zimní kampaň']] as Array<[string, string]>) : []),
    ['Kurz', selectionLabel(input.selection)],
    ['Pobočka', branchLabel(input.selection.branch)],
    ['Balíček', packageLabel(input.selection.package, input.selection)],
    ['Doplňky', addonText(input.addons)],
    ['Hodnota objednávky', money(input.price.amount)],
    ['Vytvořeno', formatEmailDateTime(input.createdAt)],
    ...(input.selection.branch === 'kladno'
      ? []
      : ([['Termín zápisu', appointmentText]] as Array<[string, string]>)),
  ])}${noteHtml(input.note)}`;
  const text = [
    `Nová objednávka – ${name}`,
    ...(input.selection.branch === 'kladno'
      ? ['Kladno: přihlášení proběhlo online. Dokumenty a další postup vyřiďte e-mailem.']
      : []),
    `Zákazník: ${name}`,
    `E-mail: ${input.contact.email}`,
    `Telefon: ${input.contact.phone}`,
    `Objednávka: ${input.publicCode}`,
    ...(input.campaign ? ['Zdroj: Zimní kampaň'] : []),
    `Kurz: ${selectionLabel(input.selection)}`,
    `Pobočka: ${branchLabel(input.selection.branch)}`,
    `Balíček: ${packageLabel(input.selection.package, input.selection)}`,
    `Doplňky: ${addonText(input.addons)}`,
    `Hodnota objednávky: ${money(input.price.amount)}`,
    `Vytvořeno: ${formatEmailDateTime(input.createdAt)}`,
    ...(input.selection.branch === 'kladno' ? [] : [`Termín zápisu: ${appointmentText}`]),
    ...(input.note ? ['', 'Poznámka k objednávce:', input.note] : []),
  ].join('\n');
  return {
    idempotencyKey: eventKey('internal-new-order', input.orderId),
    eventType: 'internal_new_order',
    orderId: input.orderId,
    appointmentId: input.appointment?.id,
    from: ORDER_FROM,
    replyTo: input.contact.email,
    to: input.notificationEmail,
    subject: stripHeader(
      `Nová objednávka – ${selectionLabel(input.selection)} – ${branchLabel(input.selection.branch)} – ${name}`,
    ),
    html: layout('Nová objednávka z webu', body),
    text,
    tag: 'internal-new-order',
    metadata: {
      publicCode: input.publicCode,
      course: input.selection.course,
      branch: input.selection.branch,
    },
  };
}

export function contactFormEmail(input: {
  to: string;
  source: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  branch?: string;
}): EmailMessage {
  const subject = input.subject || 'Dotaz z webu';
  const body = `${rows([
    ['Jméno', input.name],
    ['E-mail', input.email],
    ['Telefon', input.phone || 'neuvedeno'],
    ['Zdroj', input.source],
    ['Pobočka', input.branch ? branchLabel(input.branch) : 'obecný kontakt'],
  ])}<div style="white-space:pre-wrap;font-size:16px;line-height:1.65;color:#17345d;">${escapeHtml(input.message)}</div>`;
  const text = [
    `Jméno: ${input.name}`,
    `E-mail: ${input.email}`,
    `Telefon: ${input.phone || 'neuvedeno'}`,
    `Zdroj: ${input.source}`,
    input.branch ? `Pobočka: ${branchLabel(input.branch)}` : 'Pobočka: obecný kontakt',
    '',
    input.message,
  ].join('\n');
  return {
    idempotencyKey: eventKey('contact', input.source, input.email, input.message.slice(0, 120)),
    eventType: 'contact_form_notification',
    from: CONTACT_FROM,
    replyTo: input.email,
    to: input.to,
    subject: stripHeader(`Dotaz z webu – ${subject}`),
    html: layout('Nový dotaz z webu', body),
    text,
    tag: 'contact-form',
    metadata: { source: input.source, branch: input.branch ?? null },
  };
}

export function christmasVoucherEmails(input: {
  requestId: string;
  voucherNumber: string;
  buyer: Pick<Contact, 'firstName' | 'lastName' | 'email' | 'phone'>;
  recipient: string;
  dedication?: string;
  course?: string;
  branch: string;
  deposit: number;
  internalTo: string;
}): EmailMessage[] {
  const details: Array<[string, string]> = [
    ['Číslo poukazu', input.voucherNumber],
    ['Obdarovaný', input.recipient],
    ['Kurz', input.course ? courseLabel(input.course) : 'Dle domluvy'],
    ['Pobočka pro vyzvednutí', branchLabel(input.branch)],
    ['Nevratná záloha při převzetí', money(input.deposit)],
    ...(input.dedication ? ([['Věnování', input.dedication]] as Array<[string, string]>) : []),
  ];
  const customerNote =
    'Poukaz si vyzvednete během otevírací doby vybrané pobočky. Zálohu zaplatíte osobně při převzetí a započítá se do ceny kurzu. Termín převzetí s vámi upřesníme.';
  const internalNote = 'Připravte poukaz s uvedeným číslem a domluvte se s kupujícím na převzetí.';
  return (['customer', 'internal'] as const).map((recipient) => {
    const internal = recipient === 'internal';
    const subject = internal
      ? 'Nová objednávka vánočního poukazu – Autoškola BuBu'
      : 'Potvrzení rezervace vánočního poukazu – Autoškola BuBu';
    const fields = internal
      ? ([
          ...details,
          ['Kupující', `${input.buyer.firstName} ${input.buyer.lastName}`.trim()],
          ['E-mail', input.buyer.email],
          ['Telefon', input.buyer.phone],
        ] as Array<[string, string]>)
      : details;
    const note = internal ? internalNote : customerNote;
    return {
      idempotencyKey: eventKey(`christmas-voucher-${recipient}`, input.requestId),
      eventType: 'contact_form_notification',
      from: ORDER_FROM,
      replyTo: internal ? input.buyer.email : ORDER_REPLY_TO,
      to: internal ? input.internalTo : input.buyer.email,
      subject,
      html: layout(subject, `${rows(fields)}<p>${escapeHtml(note)}</p>`),
      text: [...fields.map(([label, value]) => `${label}: ${value}`), '', note].join('\n'),
      tag: `christmas-voucher-${recipient}`,
      metadata: { campaignId: 'vanoce', requestId: input.requestId },
    };
  });
}

export function examQuestionNotificationEmail(input: {
  submissionId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  branch: string;
  message: string;
}): EmailMessage {
  const name = `${input.firstName} ${input.lastName}`;
  const subject = stripHeader(`Dotaz ke zkoušce – ${name} – ${branchLabel(input.branch)}`);
  return {
    idempotencyKey: eventKey('exam-question-internal', input.submissionId),
    eventType: 'exam_question_notification',
    from: CONTACT_FROM,
    replyTo: input.email,
    to: 'zkousky@autoskolabubu.cz',
    subject,
    html: layout(
      'Nový dotaz ke zkoušce',
      `${rows([
        ['Jméno', input.firstName],
        ['Příjmení', input.lastName],
        ['E-mail', input.email],
        ['Telefon', input.phone],
        ['Pobočka', branchLabel(input.branch)],
      ])}<p style="white-space:pre-wrap;">${escapeHtml(input.message)}</p>`,
    ),
    text: `${subject}\nJméno: ${name}\nE-mail: ${input.email}\nTelefon: ${input.phone}\nPobočka: ${branchLabel(input.branch)}\n\n${input.message}`,
    tag: 'exam-question',
    metadata: { branch: input.branch },
  };
}

export function examQuestionConfirmationEmail(input: {
  submissionId: string;
  to: string;
}): EmailMessage {
  const title = 'Přijali jsme váš dotaz ke zkoušce | Autoškola BuBu';
  const body =
    '<p>Dobrý den,</p><p>váš dotaz ke zkoušce jsme přijali. Jakmile ho zpracujeme, odpovíme vám na e-mail, který jste uvedli ve formuláři.</p><p>Prosíme, neposílejte stejný dotaz opakovaně ani svému instruktorovi.</p><p>Autoškola BuBu</p>';
  return {
    idempotencyKey: eventKey('exam-question-confirmation', input.submissionId),
    eventType: 'exam_question_confirmation',
    from: CONTACT_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.to,
    subject: title,
    html: layout(title, body),
    text: 'Dobrý den,\n\nváš dotaz ke zkoušce jsme přijali.\n\nJakmile ho zpracujeme, odpovíme vám na e-mail, který jste uvedli ve formuláři.\n\nProsíme, neposílejte stejný dotaz opakovaně ani svému instruktorovi.\n\nAutoškola BuBu',
    tag: 'exam-question-confirmation',
  };
}

export function appointmentChangedEmail(input: {
  order: PublicOrderOverview;
  manageUrl: string;
  kind: 'rescheduled' | 'cancelled';
  revision?: number;
  canRebook?: boolean;
}): EmailMessage {
  const isCancelled = input.kind === 'cancelled';
  const appointment = input.order.appointment;
  const title = isCancelled ? 'Termín zápisu byl zrušen' : 'Potvrzení nového termínu zápisu';
  const appointmentText = appointment ? formatEmailDateTime(appointment.startsAt) : 'bez termínu';
  const action = isCancelled ? (input.canRebook ? 'Vybrat nový termín' : '') : 'Spravovat termín';
  const body = `<p style="font-size:17px;line-height:1.65;margin:0 0 16px;">Dobrý den, ${escapeHtml(input.order.contact.firstName)}, ${isCancelled ? 'potvrzujeme zrušení termínu zápisu.' : 'potvrzujeme změnu termínu zápisu.'}</p>${rows(
    [
      ['Objednávka', input.order.publicCode],
      ['Kurz', selectionLabel(input.order.selection)],
      ['Pobočka', branchLabel(input.order.selection.branch)],
      [
        isCancelled ? 'Termín zápisu' : 'Nový termín zápisu',
        isCancelled ? 'zrušený' : appointmentText,
      ],
      ...(!isCancelled && appointment
        ? [['Adresa zápisu', branchAddress(appointment.branch)] as [string, string]]
        : []),
    ],
  )}${action ? `<p style="margin:24px 0;"><a href="${escapeHtml(input.manageUrl)}" style="display:inline-block;background:#4daeb6;color:#ffffff;text-decoration:none;padding:13px 18px;border-radius:999px;font-weight:700;">${action}</a></p>` : ''}`;
  return {
    idempotencyKey: eventKey(
      `appointment-${input.kind}`,
      input.order.orderId,
      appointment?.id,
      appointment?.startsAt,
      ...(input.revision === undefined ? [] : [input.revision]),
    ),
    eventType: isCancelled ? 'appointment_cancelled' : 'appointment_rescheduled',
    orderId: input.order.orderId,
    appointmentId: appointment?.id,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.order.contact.email,
    subject: `${title} – Autoškola BuBu`,
    html: layout(title, body),
    text: `${title}\n\nObjednávka: ${input.order.publicCode}\nKurz: ${selectionLabel(input.order.selection)}\nPobočka: ${branchLabel(input.order.selection.branch)}\n${isCancelled ? 'Termín zápisu: zrušený' : `Nový termín zápisu: ${appointmentText}${appointment ? `\nAdresa zápisu: ${branchAddress(appointment.branch)}` : ''}`}${action ? `\n\n${action}: ${input.manageUrl}` : ''}`,
    tag: `appointment-${input.kind}`,
    metadata: { publicCode: input.order.publicCode },
  };
}

export function cancellationFollowUpEmail(input: {
  order: PublicOrderOverview;
  manageUrl: string;
  revision: number;
}): EmailMessage {
  const { order, manageUrl, revision } = input;
  const subject = 'Připomenutí výběru nového termínu zápisu – Autoškola BuBu';
  const content =
    'Před třemi dny jste zrušil/a svůj termín zápisu. Pokud máte o kurz stále zájem, můžete si vybrat nový termín na stejné pobočce.';
  return {
    idempotencyKey: eventKey('appointment-cancelled-follow-up', order.orderId, revision),
    eventType: 'appointment_cancelled',
    orderId: order.orderId,
    appointmentId: order.appointment?.id,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: order.contact.email,
    subject,
    html: layout(
      subject,
      `<p>Dobrý den,</p><p>${content}</p><p><a href="${escapeHtml(manageUrl)}">Vybrat nový termín</a></p><p>S pozdravem<br>Autoškola BuBu</p>`,
    ),
    text: `Dobrý den,\n\n${content}\n\nVybrat nový termín: ${manageUrl}\n\nS pozdravem\nAutoškola BuBu`,
    tag: 'appointment-cancelled-follow-up',
    metadata: { publicCode: order.publicCode, cancelledAppointmentRevision: revision },
  };
}

export function appointmentReminderEmail(input: {
  order: PublicOrderOverview;
  kind: 'appointment_reminder_3d' | 'appointment_reminder_same_day';
  manageUrl: string;
}): EmailMessage | null {
  if (!input.order.appointment) return null;
  const sameDay = input.kind === 'appointment_reminder_same_day';
  const title = sameDay
    ? 'Dnes vás čeká zápis do Autoškoly BuBu'
    : `Připomínka zápisu do Autoškoly BuBu – ${formatEmailDate(input.order.appointment.startsAt)}`;
  const checklist =
    input.order.selection.course === 'vraceni'
      ? licenceReturnDocuments
      : input.order.selection.course === 'kondicni'
        ? ['občanský průkaz', 'platný řidičský průkaz skupiny B']
        : [
            'oboustranně vytištěnou, vyplněnou a podepsanou přihlášku k výcviku',
            'zdravotní posudek',
            'občanský průkaz',
          ];
  const body = `<p style="font-size:17px;line-height:1.65;margin:0 0 16px;">Dobrý den, ${escapeHtml(input.order.contact.firstName)}, připomínáme váš termín zápisu.</p>${rows(
    [
      ['Objednávka', input.order.publicCode],
      ['Termín', formatEmailDateTime(input.order.appointment.startsAt)],
      ['Pobočka', branchLabel(input.order.appointment.branch)],
      ['Adresa', branchAddress(input.order.appointment.branch)],
    ],
  )}<div style="font-size:16px;line-height:1.65;margin:18px 0;"><strong>Co si nezapomenout vzít k zápisu:</strong><ul style="margin:8px 0 0;padding-left:22px;">${checklist.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div><p style="margin:24px 0;"><a href="${escapeHtml(input.manageUrl)}" style="display:inline-block;background:#4daeb6;color:#ffffff;text-decoration:none;padding:13px 18px;border-radius:999px;font-weight:700;">Spravovat termín</a></p>`;
  return {
    idempotencyKey: eventKey(
      input.kind,
      input.order.orderId,
      input.order.appointment.id,
      input.order.appointment.startsAt,
    ),
    eventType: input.kind,
    orderId: input.order.orderId,
    appointmentId: input.order.appointment.id,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.order.contact.email,
    subject: title,
    html: layout(title, body),
    text: `${title}\n\nObjednávka: ${input.order.publicCode}\nTermín: ${formatEmailDateTime(input.order.appointment.startsAt)}\nPobočka: ${branchLabel(input.order.appointment.branch)}\nAdresa: ${branchAddress(input.order.appointment.branch)}\n\nCo si nezapomenout vzít k zápisu:\n${checklist.map((item) => '- ' + item).join('\n')}\n\nSpráva termínu: ${input.manageUrl}`,
    tag: input.kind,
    metadata: {
      publicCode: input.order.publicCode,
      appointmentStartsAt: input.order.appointment.startsAt,
    },
  };
}

export function reportEmail(input: {
  to: string;
  eventType: 'weekly_order_report' | 'monthly_order_report';
  title: string;
  reportKey: string;
  summary: Record<string, unknown>;
}): EmailMessage {
  const summaryRows = Object.entries(input.summary).map(
    ([key, value]) => [key, String(value)] as [string, string],
  );
  return {
    idempotencyKey: eventKey(input.eventType, input.reportKey),
    eventType: input.eventType,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.to,
    subject: input.title,
    html: layout(input.title, rows(summaryRows)),
    text: [input.title, '', ...summaryRows.map(([key, value]) => `${key}: ${value}`)].join('\n'),
    tag: input.eventType,
    metadata: { reportKey: input.reportKey },
    reportDate: input.eventType !== 'monthly_order_report' ? input.reportKey : undefined,
    reportMonth: input.eventType === 'monthly_order_report' ? input.reportKey : undefined,
  };
}

export function appointmentDayReportEmail(input: {
  branch: 'strizkov' | 'statenice';
  date: string;
  to: string;
  appointments: AdminAppointment[];
}): EmailMessage {
  const title = `Zápisy ${branchLabel(input.branch)} – ${formatEmailDate(`${input.date}T12:00:00Z`)}`;
  const time = new Intl.DateTimeFormat('cs-CZ', {
    timeZone: 'Europe/Prague',
    hour: '2-digit',
    minute: '2-digit',
  });
  const entries = input.appointments.map((appointment) => ({
    ...appointment,
    localTime: time.format(new Date(appointment.startsAt)),
  }));
  const html = entries.length
    ? `<table role="presentation" style="width:100%;border-collapse:collapse;"><thead><tr><th style="text-align:left;padding:8px;">Čas</th><th style="text-align:left;padding:8px;">Zákazník a kurz</th><th style="text-align:left;padding:8px;">Kontakt</th></tr></thead><tbody>${entries
        .map(
          (entry) =>
            `<tr><td style="padding:8px;border-top:1px solid #dcebea;">${escapeHtml(entry.localTime)}</td><td style="padding:8px;border-top:1px solid #dcebea;">${escapeHtml(`${entry.contact.firstName} ${entry.contact.lastName}`)}<br>${escapeHtml(courseLabel(entry.course))}<br>${escapeHtml(entry.publicCode)}</td><td style="padding:8px;border-top:1px solid #dcebea;">${escapeHtml(entry.contact.phone)}<br>${escapeHtml(entry.contact.email)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '<p>Na dnešní zápis není nikdo objednaný.</p>';
  const text = entries.length
    ? entries
        .map(
          (entry) =>
            `${entry.localTime} — ${entry.contact.firstName} ${entry.contact.lastName} — ${courseLabel(entry.course)} — ${entry.contact.phone} — ${entry.contact.email} — ${entry.publicCode}`,
        )
        .join('\n')
    : 'Na dnešní zápis není nikdo objednaný.';
  return {
    // v2: the original request used an invalid metadata payload; the provider
    // rejects a corrected payload under the original idempotency key.
    idempotencyKey: eventKey('appointment-day-report-v2', input.branch, input.date, input.to),
    eventType: 'appointment_day_report',
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.to,
    subject: title,
    html: layout(title, `<p>Počet objednaných: <strong>${entries.length}</strong></p>${html}`),
    text: `${title}\nPočet objednaných: ${entries.length}\n\n${text}`,
    tag: 'appointment-day-report',
    reportDate: input.date,
    metadata: { branch: input.branch, reportDate: input.date, count: String(entries.length) },
  };
}

export function adminEnrollmentEmail(input: {
  orderId: string;
  appointmentId?: string | null;
  publicCode: string;
  to: string;
  action: 'attend' | 'no_show' | 'cancel';
  course?: string;
  coursePriceCzk?: number;
  branch?: string;
  origin: string;
}): EmailMessage {
  const courseUrl = new URL('/kurzy', input.origin).href;
  const base = {
    idempotencyKey: eventKey(`admin-${input.action}-email`, input.orderId),
    orderId: input.orderId,
    appointmentId: input.appointmentId ?? undefined,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.to,
    metadata: { publicCode: input.publicCode },
  };
  if (input.action === 'attend') {
    if (input.course === 'vraceni') {
      const subject = 'Potvrzení zápisu k přezkoušení – Autoškola BuBu';
      const text = `Dobrý den, děkujeme za návštěvu. Další postup a termín přezkoušení s vámi domluvíme podle dohody ze zápisu. Rozsah jízd a cenu najdete v potvrzení své objednávky.`;
      return {
        ...base,
        eventType: 'enrollment_welcome',
        subject,
        tag: 'enrollment-welcome',
        html: layout(subject, `<p>${escapeHtml(text)}</p>`),
        text,
      };
    }
    if (input.course === 'kondicni') {
      const subject = 'Vítejte na kondičních jízdách v Autoškole BuBu';
      const paragraphs = [
        'děkujeme, že jste si pro kondiční jízdy vybral/a Autoškolu BuBu.',
        'Přidělíme Vám instruktora, se kterým si domluvíte termíny jízd. Jakmile od nás obdržíte jeho kontakt, napište mu prosím přes WhatsApp a společně si vyberte časy, které Vám budou vyhovovat.',
        'Těšíme se na společné jízdy.',
      ];
      return {
        ...base,
        eventType: 'enrollment_welcome',
        subject,
        tag: 'enrollment-welcome',
        html: layout(
          subject,
          `<p>Dobrý den,</p>${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}<p>S pozdravem<br>Autoškola BuBu</p>`,
        ),
        text: ['Dobrý den,', ...paragraphs, 'S pozdravem\nAutoškola BuBu'].join('\n\n'),
      };
    }
    const subject = 'Vítejte v Autoškole BuBu – informace po zápisu';
    if (isCategoryBCourse(input.course)) {
      const guide = categoryBEnrollmentGuide(input.origin, input.coursePriceCzk, input.branch);
      return {
        ...base,
        eventType: 'enrollment_welcome',
        subject,
        tag: 'enrollment-welcome',
        html: layout(
          'Průvodce kurzem skupiny B',
          guide.html,
          new URL('/brand/logo.png', input.origin).href,
        ),
        text: guide.text,
      };
    }
    const [[, appStoreUrl], [, googlePlayUrl]] = autoSchoolAppLinks;
    const paragraphs = [
      'právě jste se zapsal/a do Autoškoly BuBu. Posíláme Vám několik organizačních informací, aby vše od začátku probíhalo hladce.',
      'Přednášky si naplánujte v aplikaci Moje Autoškola. Přihlaste se údaji, které Vám byly vygenerovány a zaslány ze systému.',
      'Z přednášky se bez poplatku odhlaste více než 24 hodin před jejím začátkem. Za pozdější omluvu nebo neúčast bez omluvy se účtuje 400 Kč za blok. Myslete na to prosím při plánování. Pokud jste se nestihli odhlásit, pošlete omluvenku na info@autoskolabubu.cz.',
      'Na třetí přednášce budete psát připouštěcí test do provozu, proto je důležité začít s přípravou co nejdříve. K eTestům se dostanete také prostřednictvím aplikace Moje Autoškola. Doporučujeme si aplikaci eTesty stáhnout přímo do mobilu a otázky pravidelně procvičovat.',
      'Doporučujeme se předem dobře seznámit zejména s dopravními značkami a dopravními situacemi. Připouštěcí test bude rovněž probíhat prostřednictvím eTestů. Pokud test napoprvé nezvládnete, budete mít možnost přijít si jej opravit.',
      'Instruktor pro praktické jízdy Vám bude přidělen po úspěšném absolvování připouštěcího testu do provozu. Následně si s ním budete moci začít plánovat své jízdy.',
      'Nezapomeňte také, že před Vaší první teoretickou výukou musí být kurz kompletně uhrazen, případně hrazen podle dohody o splátkách, kterou jste si sjednali při zápisu.',
      'Děkujeme, že jste se rozhodl/a svěřit svou výuku a výcvik právě Autoškole BuBu. Velmi si Vaší důvěry vážíme a věříme, že celý kurz proběhne hladce.',
    ];
    return {
      ...base,
      eventType: 'enrollment_welcome',
      subject,
      tag: 'enrollment-welcome',
      html: layout(
        subject,
        `<p>Dobrý den,</p>${paragraphs.map((p, index) => `<p>${escapeHtml(p)}</p>${index === 1 ? `<p>Stáhnout aplikaci Moje Autoškola: <a href="${escapeHtml(appStoreUrl)}">App Store</a> · <a href="${escapeHtml(googlePlayUrl)}">Google Play</a></p>` : ''}`).join('')}<p>S pozdravem<br>Autoškola BuBu</p>`,
      ),
      text: [
        'Dobrý den,',
        ...paragraphs.slice(0, 2),
        `Stáhnout aplikaci Moje Autoškola:\nApp Store: ${appStoreUrl}\nGoogle Play: ${googlePlayUrl}`,
        ...paragraphs.slice(2),
        'S pozdravem\nAutoškola BuBu',
      ].join('\n\n'),
    };
  }
  if (input.action === 'no_show') {
    const manageUrl = new URL('/spravovat-termin', input.origin);
    manageUrl.searchParams.set('kod', input.publicCode);
    const subject = 'Nedostavili jste se k zápisu – Autoškola BuBu';
    return {
      ...base,
      eventType: 'appointment_no_show',
      subject,
      tag: 'appointment-no-show',
      html: layout(
        subject,
        `<p>Dobrý den,</p><p>evidujeme, že jste se nedostavil/a na rezervovaný termín zápisu do Autoškoly BuBu.</p><p>Pokud máte o kurz stále zájem, prosíme o přeplánování zápisu na některý z dalších dostupných termínů. Nový termín si můžete zvolit prostřednictvím <a href="${escapeHtml(manageUrl.href)}">našeho webu</a>.</p><p>Pokud již o kurz zájem nemáte, není potřeba na tento e-mail reagovat.</p><p>Děkujeme.</p><p>S pozdravem<br>Autoškola BuBu</p>`,
      ),
      text: `Dobrý den,\n\nevidujeme, že jste se nedostavil/a na rezervovaný termín zápisu do Autoškoly BuBu.\n\nPokud máte o kurz stále zájem, prosíme o přeplánování zápisu na některý z dalších dostupných termínů. Nový termín si můžete zvolit prostřednictvím našeho webu: ${manageUrl.href}\n\nPokud již o kurz zájem nemáte, není potřeba na tento e-mail reagovat.\n\nDěkujeme.\n\nS pozdravem\nAutoškola BuBu`,
    };
  }
  const subject = 'Zrušení objednávky – Autoškola BuBu';
  const cancellationText = input.appointmentId
    ? 'Vaše objednávka kurzu a rezervovaný termín zápisu v Autoškole BuBu byly zrušeny.'
    : 'Vaše objednávka kurzu v Autoškole BuBu byla zrušena.';
  return {
    ...base,
    eventType: 'admin_order_cancelled',
    subject,
    tag: 'admin-order-cancelled',
    html: layout(
      subject,
      `<p>Dobrý den,</p><p>${escapeHtml(cancellationText)}</p><p>Pokud máte o kurz stále zájem, můžete si zvolit nový kurz a termín prostřednictvím <a href="${courseUrl}">našeho webu</a>.</p><p>Pokud jste zrušení nepožadoval/a nebo máte dotaz, odpovězte prosím na tento e-mail.</p><p>S pozdravem<br>Autoškola BuBu</p>`,
    ),
    text: `Dobrý den,\n\n${cancellationText}\n\nPokud máte o kurz stále zájem, můžete si zvolit nový kurz a termín prostřednictvím našeho webu: ${courseUrl}\n\nPokud jste zrušení nepožadoval/a nebo máte dotaz, odpovězte prosím na tento e-mail.\n\nS pozdravem\nAutoškola BuBu`,
  };
}

export function noShowFollowUpEmail(input: {
  orderId: string;
  appointmentId?: string | null;
  publicCode: string;
  to: string;
  origin: string;
  scheduledFor: string;
}): EmailMessage {
  const manageUrl = new URL('/spravovat-termin', input.origin);
  manageUrl.searchParams.set('kod', input.publicCode);
  const subject = 'Připomenutí možnosti nového termínu – Autoškola BuBu';
  return {
    idempotencyKey: eventKey('admin-no-show-follow-up-3d', input.orderId),
    orderId: input.orderId,
    appointmentId: input.appointmentId ?? undefined,
    from: ORDER_FROM,
    replyTo: ORDER_REPLY_TO,
    to: input.to,
    metadata: { publicCode: input.publicCode, noShowFollowUp: true },
    scheduledFor: input.scheduledFor,
    eventType: 'appointment_no_show',
    subject,
    tag: 'appointment-no-show-follow-up',
    html: layout(
      subject,
      `<p>Dobrý den,</p><p>před třemi dny jsme Vám psali ohledně nevyužitého termínu zápisu do Autoškoly BuBu. Pokud máte o kurz stále zájem, můžete si vybrat nový termín prostřednictvím <a href="${escapeHtml(manageUrl.href)}">našeho webu</a>.</p><p>Pokud už o kurz zájem nemáte, nemusíte na tento e-mail odpovídat.</p><p>S pozdravem<br>Autoškola BuBu</p>`,
    ),
    text: `Dobrý den,\n\npřed třemi dny jsme Vám psali ohledně nevyužitého termínu zápisu do Autoškoly BuBu. Pokud máte o kurz stále zájem, můžete si vybrat nový termín prostřednictvím našeho webu: ${manageUrl.href}\n\nPokud už o kurz zájem nemáte, nemusíte na tento e-mail odpovídat.\n\nS pozdravem\nAutoškola BuBu`,
  };
}

export { ORDER_FROM, ORDER_REPLY_TO, monthLabel };
