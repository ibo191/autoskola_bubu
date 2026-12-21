import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { APIContext } from 'astro';
import {
  grantAccess,
  hasAccess,
  canReadOrder,
  pendingCode,
  sendCode,
  checkCode,
} from '../../src/lib/server/email-access';

function context() {
  const values = new Map<string, string>();
  const ctx = {
    url: new URL('https://example.test/'),
    request: new Request('https://example.test/'),
    cookies: {
      get: (name: string) => ({ value: values.get(name) }),
      set: (name: string, value: string, options: { httpOnly: boolean; secure: boolean }) => {
        assert.ok(options.httpOnly && options.secure);
        values.set(name, value);
      },
      delete: (name: string) => values.delete(name),
    },
  } as unknown as APIContext;
  return { ctx, values };
}
test('receipt grants read-only access to one order, separate from admin and verified access', (t) => {
  t.mock.method(Date, 'now', () => 1800000000000);
  const old = process.env.RATE_LIMIT_SECRET;
  process.env.RATE_LIMIT_SECRET = 'a'.repeat(32);
  t.after(() => {
    if (old === undefined) delete process.env.RATE_LIMIT_SECRET;
    else process.env.RATE_LIMIT_SECRET = old;
  });
  const { ctx, values } = context();
  grantAccess(ctx, 'receipt', 'A');
  assert.equal(canReadOrder(ctx, 'A'), true);
  assert.equal(canReadOrder(ctx, 'B'), false);
  assert.equal(hasAccess(ctx, 'order', 'A'), false);
  values.set('bubu_verified_admin', values.get('bubu_verified_receipt')!);
  assert.equal(hasAccess(ctx, 'admin', 'A'), false);
  grantAccess(ctx, 'order', 'A');
  assert.equal(hasAccess(ctx, 'order', 'A'), true);
  t.mock.method(Date, 'now', () => 1800001800000);
  assert.equal(canReadOrder(ctx, 'A'), false);
});

test('email challenge is bound to the browser, order and purpose, with no plaintext code in storage', async (t) => {
  const old = { ...process.env };
  Object.assign(process.env, {
    RATE_LIMIT_SECRET: 'b'.repeat(32),
    SUPABASE_URL: 'https://example.test',
    SUPABASE_SERVICE_ROLE_KEY: 'server',
    LETTERMINT_PROJECT_TOKEN: 'test',
  });
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in old)) delete process.env[key];
    Object.assign(process.env, old);
  });
  const { ctx } = context();
  let challenge: Record<string, string> = {};
  let otp = '';
  t.mock.method(globalThis, 'fetch', async (input: URL | string, init: RequestInit) => {
    const data = JSON.parse(String(init.body));
    if (String(input).endsWith('bubu_rate_limit_consume')) return Response.json({ allowed: true });
    if (String(input).endsWith('bubu_issue_code')) {
      challenge = data;
      return Response.json('customer@example.test');
    }
    if (String(input).endsWith('bubu_check_code'))
      return Response.json(
        data.p_challenge === challenge.p_challenge &&
          data.p_subject === challenge.p_subject &&
          data.p_proof === challenge.p_proof,
      );
    assert.equal(data.to[0], 'customer@example.test');
    otp = data.text.match(/\b\d{6}\b/)[0];
    return Response.json({ status: 'accepted' });
  });
  assert.ok(await sendCode(ctx, 'order', 'A'));
  assert.ok(pendingCode(ctx, 'order', 'A')?.coolingDown);
  assert.equal(pendingCode(ctx, 'order', 'B'), null);
  assert.equal(await sendCode(ctx, 'order', 'A'), false);
  assert.match(challenge.p_proof!, /^[a-f0-9]{64}$/);
  assert.equal(await checkCode(context().ctx, 'order', 'A', otp), false);
  assert.equal(await checkCode(ctx, 'admin', 'A', otp), false);
  assert.equal(await checkCode(ctx, 'order', 'B', otp), false);
  assert.equal(await checkCode(ctx, 'order', 'A', otp), true);
  assert.equal(await checkCode(ctx, 'order', 'A', otp), false);
});
