import { z } from 'zod';
import { validAnswers } from '../enrollment-survey';
export const submission = z.strictObject({
  id: z.uuid(),
  channel: z.enum(['link', 'tablet']),
  answers: z
    .record(z.string(), z.array(z.number().int().nonnegative()).max(12))
    .refine(validAnswers),
});
export const report = z.object({
  total: z.number().int(),
  counts: z.array(
    z.object({ question: z.string(), choice: z.number().int(), n: z.number().int() }),
  ),
});
export async function surveyRpc(
  name: 'bubu_survey_submit' | 'bubu_survey_results' | 'bubu_rate_limit_consume',
  args: Record<string, unknown>,
) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Error('Database unavailable');
  const response = await fetch(new URL('/rest/v1/rpc/' + name, process.env.SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Survey database unavailable');
  return response.json();
}
