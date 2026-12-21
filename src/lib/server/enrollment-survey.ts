import { z } from 'zod';
import { validAnswers, requiredDetails, schoolNames } from '../enrollment-survey';
export const submission = z
  .strictObject({
    id: z.uuid(),
    channel: z.enum(['link', 'tablet']),
    details: z
      .record(
        z.string(),
        z
          .string()
          .trim()
          .min(1)
          .max(160)
          .regex(/^[^\u0000-\u001f\u007f]+$/),
      )
      .default({}),
    answers: z
      .record(z.string(), z.array(z.number().int().nonnegative()).max(12))
      .refine(validAnswers),
  })
  .refine(({ answers, details }) => {
    const keys = requiredDetails(answers);
    const count = answers.alternatives?.[0];
    const allowed = new Set(keys);
    if (count !== undefined && schoolNames('alternatives', count))
      allowed.add('alternatives_' + count);
    return (
      keys.every((k) => Object.hasOwn(details, k)) &&
      Object.keys(details).every((k) => allowed.has(k))
    );
  });
export const report = z.object({
  details: z.array(z.object({ option_key: z.string(), note: z.string(), n: z.number().int() })),
  total: z.number().int(),
  counts: z.array(
    z.object({ question: z.string(), choice: z.number().int(), n: z.number().int() }),
  ),
});
export async function surveyRpc(
  name: 'bubu_survey_submit_details' | 'bubu_survey_results_details' | 'bubu_rate_limit_consume',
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
