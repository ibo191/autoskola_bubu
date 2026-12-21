import { canReadOrder } from '../../../../lib/server/email-access';
import type { APIRoute } from 'astro';
import { requireLiveRepository } from '../../../../lib/server/live-order';
import { branchLabel, selectionLabel } from '../../../../lib/order-display';
import { licenceReturnDocuments } from '../../../../lib/licence-return';

export const prerender = false;

function icsDate(value: string) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}
function escapeIcs(value: string) {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
    .replaceAll('\n', '\\n');
}

export const GET: APIRoute = async (context) => {
  const { params } = context;
  if (!params.code || !canReadOrder(context, params.code))
    return Response.json(
      { ok: false, code: 'VERIFY_ORDER' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  try {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !params.code)
      return new Response('Not found', { status: 404 });
    const order = await requireLiveRepository(process.env).getPublicOrder(params.code);
    if (!order?.appointment) return new Response('Not found', { status: 404 });
    const summary = `Zápis do Autoškoly BuBu – ${selectionLabel(order.selection)}`;
    const description =
      order.selection.course === 'vraceni'
        ? [
            `Číslo objednávky: ${order.publicCode}`,
            'K zápisu přineste:',
            ...licenceReturnDocuments,
          ].join('\n')
        : order.selection.course === 'kondicni'
          ? `Číslo objednávky: ${order.publicCode}\nNa zápis si vezměte občanský průkaz a platný řidičský průkaz skupiny B. Termíny jízd a platbu domluvíme při zápisu.`
          : `Číslo objednávky: ${order.publicCode}\nPři zápisu se platí nevratná záloha za kurz 5 000 Kč na pobočce, ideálně v hotovosti, případně okamžitým převodem na účet.`;
    const body = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Autoškola BuBu//Objednávka//CS',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${order.publicCode}@autoskolabubu.cz`,
      `DTSTAMP:${icsDate(new Date().toISOString())}`,
      `DTSTART:${icsDate(order.appointment.startsAt)}`,
      `DTEND:${icsDate(order.appointment.endsAt)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `LOCATION:${escapeIcs(branchLabel(order.appointment.branch))}`,
      `DESCRIPTION:${escapeIcs(description)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    return new Response(body, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${order.publicCode}.ics"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response('Calendar export failed', { status: 503 });
  }
};
