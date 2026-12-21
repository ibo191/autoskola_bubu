import type { APIRoute } from 'astro';
import { cleanupPrivateData } from '../../../lib/server/email-access';
import { assertCronAuthorized } from '../../../lib/server/email/workflows';
export const prerender = false;
export const GET: APIRoute = async ({ request }) => {
  if (!assertCronAuthorized(request, process.env)) return new Response(null, { status: 401 });
  try {
    const cleaned = await cleanupPrivateData();
    return Response.json({ ok: true, cleaned }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
};
