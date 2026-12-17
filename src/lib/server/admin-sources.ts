import { z } from 'zod';
export async function adminSources(from: string, to: string, course: string, branch: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(
    new URL('/rest/v1/rpc/bubu_admin_sources', process.env.SUPABASE_URL!),
    {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_from: from,
        p_to: to,
        p_course: course || null,
        p_branch: branch || null,
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    },
  );
  if (!response.ok) throw new Error('Cannot load order sources');
  return z
    .array(z.object({ source: z.string(), total: z.number().int().nonnegative() }))
    .parse(await response.json());
}
