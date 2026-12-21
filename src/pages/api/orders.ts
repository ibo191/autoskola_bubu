import { grantAccess } from '../../lib/server/email-access';
import type { APIRoute } from 'astro';
import { waitUntil } from '@vercel/functions';
import {
  createLiveOrderService,
  fingerprintRequest,
  assertSameOrigin,
} from '../../lib/server/live-order';

export const prerender = false;

function missingSupabaseEnv(env: Record<string, string | undefined>) {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((key) => !env[key]);
}

async function readJson(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    throw new Response(null, { status: 415 });
  const reader = request.body?.getReader();
  if (!reader) throw new Response(null, { status: 400 });
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new Response(null, { status: 413 });
    }
    chunks.push(value);
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
}

export const POST: APIRoute = async (context) => {
  const { request } = context;
  try {
    assertSameOrigin(request);
    const missingEnv = missingSupabaseEnv(process.env);
    if (missingEnv.length) {
      return Response.json(
        {
          ok: false,
          code: 'BOOKING_NOT_CONFIGURED',
          message: 'Supabase database is not configured.',
          missingEnv,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const body = await readJson(request);
    let advertisingConsent = false;
    try {
      const cookie = request.headers
        .get('cookie')
        ?.split('; ')
        .find((part) => part.startsWith('bubu_cookie_consent='));
      const consent =
        cookie && JSON.parse(decodeURIComponent(cookie.slice('bubu_cookie_consent='.length + 1)));
      advertisingConsent = consent?.version === 1 && consent.marketing === true;
    } catch {
      /* Malformed consent defaults to denied. */
    }
    const url = new URL(request.url);
    const isProduction =
      process.env.VERCEL_ENV === 'production' || process.env.APP_ENV === 'production';
    const result = await createLiveOrderService(process.env, (task) => waitUntil(task)).execute({
      body: isProduction ? body : { ...body, captchaToken: 'preview-order-submission' },
      hostname: url.hostname,
      clientFingerprint: fingerprintRequest(request, process.env),
      now: new Date(),
      advertisingConsent,
    });
    if (result.ok && process.env.RATE_LIMIT_SECRET)
      grantAccess(context, 'receipt', result.publicCode);
    return Response.json(result, {
      status: result.ok
        ? 200
        : result.code === 'RATE_LIMITED'
          ? 429
          : result.code === 'CAPTCHA_FAILED'
            ? 403
            : 422,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    if (error instanceof Response) return error;
    return Response.json(
      { ok: false, code: 'ORDER_FAILED', message: 'Objednávku se nepodařilo uložit.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
};
