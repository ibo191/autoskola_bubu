import { defineMiddleware } from 'astro:middleware';
import { productionSite } from './lib/indexing';
import { readConfig } from './lib/config';
import { guardAdmin } from './lib/server/admin-auth';
import { isInternalAdminPath } from './lib/admin-route';
// Import-time guard also prevents starting the built server without an explicit local mode.
readConfig(process.env);
export const onRequest = defineMiddleware(async (context, next) => {
  readConfig(process.env);
  const response = (await guardAdmin(context)) ?? (await next());
  if (isInternalAdminPath(context.url.pathname)) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.append('Vary', 'Cookie');
  }
  response.headers.set('X-Content-Type-Options', 'nosniff');
  const privateOrder = /^\/(dekujeme|spravovat-termin|overeni-objednavky|api\/orders)(\/|$)/.test(
    context.url.pathname,
  );
  // Native form POSTs need Origin for CSRF checks. Never send order paths or query strings.
  const verificationForm = /^\/overeni-objednavky\/?$/.test(context.url.pathname);
  response.headers.set(
    'Referrer-Policy',
    verificationForm
      ? 'strict-origin'
      : privateOrder
        ? 'no-referrer'
        : 'strict-origin-when-cross-origin',
  );
  if (privateOrder) response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('X-Frame-Options', 'DENY');
  const isProduction = productionSite(process.env);
  if (!isProduction || privateOrder || context.url.pathname.startsWith('/api/')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (isProduction) {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }
  return response;
});
