import { test, expect } from '@playwright/test';

test('private pages redirect to login without caching private responses', async ({ request }) => {
  for (const path of ['/sprava', '/sprava?period=this-month', '/sprava/schedule']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(response.headers()['location']).toMatch(/^\/sprava\/prihlaseni\?next=/);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow');
  }
});

test('admin login and mutations reject cross-site and missing-origin posts', async ({
  request,
}) => {
  for (const path of [
    '/sprava/prihlaseni',
    '/sprava/odhlasit',
    '/sprava/action',
    '/sprava/schedule',
    '/sprava/appointment-report',
  ]) {
    for (const headers of [{}, { origin: 'https://evil.example' }] as Record<string, string>[]) {
      const response = await request.post(path, {
        headers,
        form: { email: 'test@example.invalid', password: 'test-only' },
        maxRedirects: 0,
      });
      expect(response.status()).toBe(403);
    }
  }
});

test('login page is reachable and a legacy cookie cannot grant access', async ({
  page,
  context,
}) => {
  await context.addCookies([
    { name: 'bubu_admin_session', value: 'forged-session', url: 'http://127.0.0.1:4322' },
  ]);
  await page.goto('/sprava');
  await expect(page).toHaveURL(/\/sprava\/prihlaseni/);
  await expect(page.getByRole('heading', { name: 'Přihlášení do správy' })).toBeVisible();
});
