import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { APIContext } from 'astro';
import { LettermintEmailAdapter } from './email/lettermint';
import { requestFingerprint } from '../security/rate-limit';
import { fingerprintRequest } from './live-order';

type Context = Pick<APIContext, 'cookies' | 'url' | 'request'>;
type Kind = 'order' | 'admin';
function sign(...parts: string[]) {
  return requestFingerprint(
    JSON.stringify(['email-access-v1', ...parts]),
    process.env.RATE_LIMIT_SECRET ?? '',
  );
}
async function rpc(name: string, input: Record<string, unknown>) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Error('Database unavailable');
  const response = await fetch(new URL('/rest/v1/rpc/' + name, process.env.SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Verification unavailable');
  return response.json();
}
export async function cleanupPrivateData() {
  return rpc('bubu_privacy_cleanup', {});
}
function cookie(ctx: Context, name: string, value: string, maxAge: number, admin: boolean) {
  ctx.cookies.set(name, value, {
    httpOnly: true,
    secure: ctx.url.protocol === 'https:',
    sameSite: 'lax',
    path: admin ? '/sprava' : '/',
    maxAge,
  });
}
export function challengeName(kind: Kind) {
  return 'bubu_' + kind + '_challenge';
}
// Bind the pending step to the same browser and subject. This is never an access grant.
export function pendingCode(
  ctx: Pick<Context, 'cookies'>,
  kind: Kind,
  reference?: string,
  identity = '',
) {
  const value = ctx.cookies.get(challengeName(kind))?.value;
  if (!value || !/^[a-f0-9-]{36}\.\d{13}\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(value)) return null;
  const [nonce, time, subject, mac] = value.split('.') as [string, string, string, string];
  if (
    mac !== sign('pending', kind, nonce, time, subject) ||
    (reference !== undefined && subject !== sign(kind, reference, identity))
  )
    return null;
  const elapsed = Date.now() - Number(time);
  if (elapsed < 0 || elapsed >= 600000) return null;
  return { nonce, coolingDown: elapsed < 60000 };
}
export async function sendCode(ctx: Context, kind: Kind, reference: string, identity = '') {
  if (pendingCode(ctx, kind, reference, identity)?.coolingDown) return false;
  const subject = sign(kind, reference, identity);
  for (const [key, limit] of [
    [sign(kind, 'network', fingerprintRequest(ctx.request, process.env)), 20],
    [subject, 5],
  ] as const) {
    const rate = await rpc('bubu_rate_limit_consume', {
      p_scope: 'email_code',
      p_key: key,
      p_limit: limit,
      p_window_seconds: 3600,
    });
    if (rate?.allowed !== true) return false;
  }
  const nonce = randomUUID();
  const time = String(Date.now());
  const code = randomInt(1000000).toString().padStart(6, '0');
  const recipient = await rpc('bubu_issue_code', {
    p_challenge: nonce,
    p_subject: subject,
    p_proof: sign(subject, nonce, code),
    p_kind: kind,
    p_reference: reference,
  });
  if (typeof recipient !== 'string' || !recipient) return false;
  const purpose = kind === 'admin' ? 'přihlášení do správy' : 'přístup k objednávce';
  await new LettermintEmailAdapter(process.env.LETTERMINT_PROJECT_TOKEN ?? '').send({
    to: recipient,
    idempotencyKey: 'verify-' + nonce,
    subject: 'Autoškola BuBu – kód pro ' + purpose,
    text:
      'Váš kód pro ' +
      purpose +
      ' je ' +
      code +
      '. Platí 10 minut. Kód nikomu nesdělujte. Pokud jste o kód nežádali, tento e-mail ignorujte.',
  });
  cookie(
    ctx,
    challengeName(kind),
    [nonce, time, subject, sign('pending', kind, nonce, time, subject)].join('.'),
    600,
    kind === 'admin',
  );
  return true;
}
export async function checkCode(
  ctx: Context,
  kind: Kind,
  reference: string,
  code: string,
  identity = '',
) {
  const original = ctx.cookies.get(challengeName(kind))?.value;
  // Accept unexpired codes issued immediately before this deployment.
  const nonce =
    pendingCode(ctx, kind, reference, identity)?.nonce ??
    (original && /^[a-f0-9-]{36}$/.test(original) ? original : null);
  if (!nonce || !/^\d{6}$/.test(code)) return false;
  const subject = sign(kind, reference, identity);
  const ok =
    (await rpc('bubu_check_code', {
      p_challenge: nonce,
      p_subject: subject,
      p_proof: sign(subject, nonce, code),
    })) === true;
  if (ok) ctx.cookies.delete(challengeName(kind), { path: kind === 'admin' ? '/sprava' : '/' });
  return ok;
}

type Scope = 'admin' | 'receipt' | 'order';
export function grantAccess(ctx: Context, scope: Scope, reference: string) {
  const seconds = scope === 'admin' ? 28800 : scope === 'receipt' ? 600 : 1800;
  const expires = String(Date.now() + seconds * 1000);
  cookie(
    ctx,
    'bubu_verified_' + scope,
    expires + '.' + sign('access', scope, reference, expires),
    seconds,
    scope === 'admin',
  );
}
export function hasAccess(ctx: Pick<Context, 'cookies'>, scope: Scope, reference: string) {
  const value = ctx.cookies.get('bubu_verified_' + scope)?.value;
  if (!value || !/^\d{13}\.[a-f0-9]{64}$/.test(value)) return false;
  const [expires, proof] = value.split('.');
  if (Number(expires) <= Date.now()) return false;
  return timingSafeEqual(
    Buffer.from(proof!),
    Buffer.from(sign('access', scope, reference, expires!)),
  );
}
export function canReadOrder(ctx: Pick<Context, 'cookies'>, code: string) {
  return hasAccess(ctx, 'order', code) || hasAccess(ctx, 'receipt', code);
}
