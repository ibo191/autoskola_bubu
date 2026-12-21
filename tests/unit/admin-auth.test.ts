import { grantAccess } from '../../src/lib/server/email-access';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { APIContext } from 'astro';
import {
  adminAuthKey,
  adminReturnTo,
  assertAuthOrigin,
  guardAdmin,
  createAuthClient,
  migrateLegacyAdmin,
} from '../../src/lib/server/admin-auth';
import { requireLiveRepository } from '../../src/lib/server/live-order';

function context(path = '/sprava', method = 'GET', origin?: string) {
  const values = new Map([['bubu_admin_session', 'legacy-session']]);
  const ctx = {
    url: new URL(path, 'https://www.autoskolabubu.cz'),
    request: new Request(`https://www.autoskolabubu.cz${path}`, {
      method,
      headers: origin ? { origin } : {},
    }),
    cookies: {
      get: (key: string) => ({ value: values.get(key) }),
      set: (key: string, value: string) => values.set(key, value),
    },
    redirect: (path: string, status: number) =>
      new Response(null, { status, headers: { Location: path } }),
  } as unknown as APIContext;
  if (process.env.RATE_LIMIT_SECRET) grantAccess(ctx, 'admin', 'legacy-session');
  return ctx;
}

test('admin redirects only accept the dashboard and preserve its filters', () => {
  assert.equal(adminReturnTo('/sprava?period=this-month'), '/sprava?period=this-month');
  for (const path of [
    '//evil.example',
    '/sprava/action',
    '/sprava/prihlaseni',
    '/sprava\\evil',
    '/sprava?x=\r\nLocation:evil',
  ])
    assert.equal(adminReturnTo(path), '/sprava');
});

test('auth forms require an explicit matching Origin', () => {
  for (const origin of [undefined, 'https://evil.example'])
    assert.throws(() => assertAuthOrigin(context('/sprava', 'POST', origin).request));
  assert.doesNotThrow(() =>
    assertAuthOrigin(context('/sprava', 'POST', 'https://www.autoskolabubu.cz').request),
  );
});

test('route guard requires both verified Supabase identity and matching active admin session', async () => {
  const savedSecret = process.env.RATE_LIMIT_SECRET;
  process.env.RATE_LIMIT_SECRET = 'a'.repeat(32);
  const original = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  let user: { email: string; email_confirmed_at?: string } | null = {
    email: 'admin@example.test',
    email_confirmed_at: '2026-01-01',
  };
  let session = { ok: true, user: { email: 'admin@example.test', name: 'Admin' } };
  const dependencies = {
    authConfigured: () => true,
    createAuthClient: (() => ({
      auth: { getUser: async () => ({ data: { user }, error: null }) },
    })) as unknown as typeof createAuthClient,
    requireLiveRepository: (() => ({
      adminSession: async () => session,
    })) as unknown as typeof requireLiveRepository,
  };
  try {
    assert.equal(await guardAdmin(context(), dependencies), null);
    session = { ...session, ok: false };
    assert.equal((await guardAdmin(context(), dependencies))?.status, 303);
    session = { ok: true, user: { email: 'other@example.test', name: 'Other' } };
    assert.equal(
      (
        await guardAdmin(
          context('/sprava/schedule', 'POST', 'https://www.autoskolabubu.cz'),
          dependencies,
        )
      )?.status,
      401,
    );
    user = null;
    assert.equal((await guardAdmin(context(), dependencies))?.status, 303);
    assert.equal((await guardAdmin(context('/sprava/action', 'POST'), dependencies))?.status, 403);
    assert.equal(await guardAdmin(context('/kontakt'), dependencies), null);
    assert.equal(await guardAdmin(context('/sprava/prihlaseni'), dependencies), null);
    assert.equal(await guardAdmin(context('/sprava/odhlasit', 'POST'), dependencies), null);
  } finally {
    if (savedSecret === undefined) delete process.env.RATE_LIMIT_SECRET;
    else process.env.RATE_LIMIT_SECRET = savedSecret;
    if (original === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = original;
  }
});

test('unconfigured Auth never grants access through a legacy cookie', async () => {
  const response = await guardAdmin(context(), {
    authConfigured: () => false,
    createAuthClient,
    requireLiveRepository,
  });
  assert.equal(response?.status, 303);
  assert.match(response?.headers.get('location') ?? '', /^\/sprava\/prihlaseni/);
});

test('legacy migration verifies the old password, revokes its session and never overwrites an Auth account', async () => {
  const originalFetch = globalThis.fetch;
  const savedEnv = { ...process.env };
  Object.assign(process.env, {
    APP_ENV: 'local',
    APP_ORIGIN: 'http://127.0.0.1:4321',
    SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'server-test-key',
  });
  const requests: string[] = [];
  let validPassword = true;
  let duplicate = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push(url);
    if (url.endsWith('/bubu_admin_login')) {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        p_email: 'admin@example.test',
        p_password: 'test-password',
      });
      return Response.json(
        validPassword
          ? {
              ok: true,
              token: 'a'.repeat(64),
              expiresAt: '2026-12-01T00:00:00Z',
              user: { email: 'admin@example.test', name: 'Admin' },
            }
          : { ok: false },
      );
    }
    if (url.endsWith('/bubu_admin_logout')) return Response.json({ ok: true });
    assert.ok(url.endsWith('/auth/v1/admin/users'));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('authorization'), 'Bearer server-test-key');
    assert.deepEqual(JSON.parse(String(init?.body)), {
      email: 'admin@example.test',
      password: 'test-password',
      email_confirm: true,
    });
    return duplicate
      ? Response.json({ code: 'email_exists', msg: 'Already registered' }, { status: 422 })
      : Response.json({ id: '11111111-1111-4111-8111-111111111111', email: 'admin@example.test' });
  };
  try {
    assert.equal(await migrateLegacyAdmin('admin@example.test', 'test-password'), true);
    assert.ok(requests[0]?.endsWith('/bubu_admin_login'));
    assert.ok(requests[1]?.endsWith('/bubu_admin_logout'));
    assert.ok(requests[2]?.endsWith('/auth/v1/admin/users'));
    duplicate = true;
    assert.equal(await migrateLegacyAdmin('admin@example.test', 'test-password'), false);
    validPassword = false;
    requests.length = 0;
    assert.equal(await migrateLegacyAdmin('admin@example.test', 'test-password'), false);
    assert.equal(requests.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
  }
});

test('admin Auth prefers the project-specific public key over the provider integration', () => {
  const keys = { SUPABASE_ANON_KEY: 'legacy', SUPABASE_PUBLISHABLE_KEY: 'integration' };
  assert.equal(adminAuthKey({ ...keys, BUBU_AUTH_PUBLISHABLE_KEY: ' dedicated ' }), 'dedicated');
  assert.equal(adminAuthKey(keys), 'integration');
  assert.equal(adminAuthKey({ ...keys, SUPABASE_PUBLISHABLE_KEY: ' ' }), 'legacy');
  assert.equal(adminAuthKey({ SUPABASE_SERVICE_ROLE_KEY: 'server' }), undefined);
});
