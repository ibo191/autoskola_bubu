import type { APIRoute } from 'astro';
import { submission, surveyRpc } from '../../lib/server/enrollment-survey';
import { fingerprintRequest } from '../../lib/server/live-order';
export const prerender = false;
export const POST: APIRoute = async ({ request, url }) => {
  const result = (status: number) =>
    Response.json({ ok: status === 200 }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.headers.get('origin') !== url.origin) return result(403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return result(415);
  const reader = request.body?.getReader();
  if (!reader) return result(400);
  let body: unknown;
  try {
    const parts: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 16384) {
        await reader.cancel();
        return result(413);
      }
      parts.push(value);
    }
    body = JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    return result(400);
  }
  const parsed = submission.safeParse(body);
  if (!parsed.success) return result(422);
  try {
    const rate = await surveyRpc('bubu_rate_limit_consume', {
      p_scope: 'enrollment_survey',
      p_key: fingerprintRequest(request, process.env),
      p_limit: 120,
      p_window_seconds: 3600,
    });
    if (rate?.allowed !== true) return result(429);
    const { id, channel, answers } = parsed.data;
    const ok = await surveyRpc('bubu_survey_submit_details', {
      p_submission: id,
      p_channel: channel,
      p_answers: answers,
      p_details: parsed.data.details,
    });
    return result(ok === true ? 200 : 409);
  } catch {
    return result(503);
  }
};
