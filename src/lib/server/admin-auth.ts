import { hasAccess } from './email-access';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import type { APIContext } from 'astro';
import { isInternalAdminPath } from '../admin-route';
import { requireLiveRepository } from './live-order';

export const adminSessionCookie = 'bubu_admin_session';
export const adminLoginPath = '/sprava/prihlaseni';
export const adminLogoutPath = '/sprava/odhlasit';

// The Vercel integration may provision a key for a different project.
export function adminAuthKey(env: Record<string, string | undefined> = process.env) {
  return (
    env.BUBU_AUTH_PUBLISHABLE_KEY?.trim() ||
    env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.SUPABASE_ANON_KEY?.trim()
  );
}

export function authConfigured(env = process.env) {
  return Boolean(env.SUPABASE_URL && adminAuthKey(env));
}

export function adminCookieOptions(context: Pick<APIContext, 'url'>) {
  return {
    path: '/sprava',
    httpOnly: true,
    secure: context.url.protocol === 'https:',
    sameSite: 'lax' as const,
  };
}

// A new client for every request: never share a user's session between requests.
export function createAuthClient(context: Pick<APIContext, 'request' | 'cookies' | 'url'>) {
  if (!authConfigured()) throw new Error('Supabase Auth is not configured');
  return createServerClient(process.env.SUPABASE_URL!, adminAuthKey()!, {
    cookieOptions: adminCookieOptions(context),
    cookies: {
      getAll: () =>
        parseCookieHeader(context.request.headers.get('cookie') ?? '').map(({ name, value }) => ({
          name,
          value: value ?? '',
        })),
      setAll: (cookies) => {
        for (const { name, value, options } of cookies) {
          context.cookies.set(name, value, { ...options, ...adminCookieOptions(context) });
        }
      },
    },
  });
}

export function assertAuthOrigin(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin)
    throw new Error('INVALID_ORIGIN');
}

export function adminReturnTo(value: string | null) {
  // Only the dashboard can be a login destination, never a mutation or an external URL.
  return value && /^\/sprava(?:\?[^\\\r\n]*)?$/.test(value) ? value : '/sprava';
}

// Existing admins can keep their password. Once an Auth account exists, createUser
// refuses duplicates: the old password can never reset or replace an Auth password.
export async function migrateLegacyAdmin(email: string, password: string) {
  const repository = requireLiveRepository(process.env);
  const legacy = await repository.adminLogin({ email, password });
  if (!legacy.ok) return false;
  await repository.adminLogout(legacy.token);
  const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await admin.auth.admin.createUser({
    email: legacy.user.email,
    password,
    email_confirm: true,
  });
  return !error;
}

export async function guardAdmin(
  context: Pick<APIContext, 'request' | 'cookies' | 'url' | 'redirect'>,
  dependencies = { createAuthClient, requireLiveRepository, authConfigured },
): Promise<Response | null> {
  const path = context.url.pathname.replace(/\/$/, '');
  if (
    !isInternalAdminPath(context.url.pathname) ||
    path === adminLoginPath ||
    path === adminLogoutPath
  )
    return null;
  const read = ['GET', 'HEAD'].includes(context.request.method);
  if (!read) {
    try {
      assertAuthOrigin(context.request);
    } catch {
      return new Response('Neplatný požadavek.', { status: 403 });
    }
  }
  const denied = () =>
    read
      ? context.redirect(
          `${adminLoginPath}?next=${encodeURIComponent(adminReturnTo(context.url.pathname + context.url.search))}`,
          303,
        )
      : new Response('Přihlaste se znovu.', { status: 401 });
  if (!dependencies.authConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return read ? denied() : new Response('Správa není dostupná.', { status: 503 });
  try {
    const {
      data: { user },
      error,
    } = await dependencies.createAuthClient(context).auth.getUser();
    if (error || !user?.email || !user.email_confirmed_at) return denied();
    const token = context.cookies.get(adminSessionCookie)?.value;
    if (!token || !hasAccess(context, 'admin', token)) return denied();
    const session = await dependencies.requireLiveRepository(process.env).adminSession(token);
    if (!session.ok || session.user.email !== user.email.toLowerCase()) return denied();
    return null;
  } catch {
    return new Response('Správa není dostupná. Zkuste to znovu.', { status: 503 });
  }
}
