import type { APIRoute } from 'astro';
import {
  adminSessionCookie,
  assertAuthOrigin,
  authConfigured,
  createAuthClient,
  adminLoginPath,
} from '../../lib/server/admin-auth';
import { requireLiveRepository } from '../../lib/server/live-order';

export const prerender = false;
export const POST: APIRoute = async (context) => {
  try {
    assertAuthOrigin(context.request);
  } catch {
    return new Response('Neplatný požadavek.', { status: 403 });
  }
  const token = context.cookies.get(adminSessionCookie)?.value;
  // Revoke the database session before reporting a successful logout.
  try {
    if (token) await requireLiveRepository(process.env).adminLogout(token);
    if (authConfigured()) {
      const { error } = await createAuthClient(context).auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
  } catch {
    return new Response('Odhlášení se nezdařilo. Zkuste to znovu.', { status: 503 });
  }
  context.cookies.delete('bubu_verified_admin', { path: '/sprava' });
  context.cookies.delete('bubu_admin_challenge', { path: '/sprava' });
  context.cookies.delete(adminSessionCookie, { path: '/sprava' });
  return context.redirect(adminLoginPath, 303);
};
