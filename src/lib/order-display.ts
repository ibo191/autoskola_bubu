import type { Selection } from './pricing/quote';
import { money } from './format';
import { branches, courses } from './catalog';
import type { PublicOrderOverview } from './booking/repository';

export function formatDateTime(value?: string) {
  if (!value) return 'Termín zatím není vybraný';
  return new Intl.DateTimeFormat('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Prague',
  }).format(new Date(value));
}

export function courseLabel(id: string) {
  const course = courses.find((item) => item.id === id);
  return course ? `${course.label} – ${course.name}` : id;
}

export function selectionLabel(selection: Selection) {
  if (selection.partnerSchool === 'gymnazium_manna' && selection.schoolCourseType)
    return `${selection.schoolCourseType === 'school' ? 'Školní kurz' : 'Kurz ISP'} · ${courseLabel(selection.course)}`;
  if (selection.course === 'vraceni') {
    const blocks = selection.drivingBlocks ?? 0;
    return `Vrácení řidičského oprávnění${blocks ? ` · ${blocks} × 90 minut přípravy · ${selection.transmission === 'automatic' ? 'automat' : 'manuál'}` : ''}`;
  }
  if (selection.course !== 'kondicni') return courseLabel(selection.course);
  const blocks = selection.drivingBlocks ?? 1;
  return (
    'Kondiční jízdy · ' +
    (selection.transmission === 'automatic' ? 'automat' : 'manuál') +
    ' · ' +
    blocks +
    ' × 90 minut (' +
    blocks * 2 +
    ' vyučovacích hodin)'
  );
}

export function branchLabel(id: string) {
  return branches.find((item) => item.id === id)?.name ?? id;
}

export function packageLabel(id?: string, selection?: Selection) {
  if (selection?.partnerSchool === 'gymnazium_manna' && selection.schoolCourseType)
    return selection.schoolCourseType === 'school' ? 'Školní kurz' : 'Kurz ISP';
  switch (id) {
    case 'moto-basic':
      return 'Moto Rozšíření';
    case 'moto-confidence':
      return 'Moto Začínáme';
    case 'supplement':
      return 'Doplňovací zkouška';
    case 'single':
    case undefined:
      return 'Samostatný kurz';
    default:
      return id;
  }
}

export function orderTotal(order: PublicOrderOverview) {
  return money(order.price.amount);
}

export function orderSummaryText(order: PublicOrderOverview) {
  const appointment = order.appointment
    ? formatDateTime(order.appointment.startsAt)
    : 'bez termínu';
  return `${selectionLabel(order.selection)} · ${branchLabel(order.selection.branch)} · ${orderTotal(order)} · ${appointment}`;
}
