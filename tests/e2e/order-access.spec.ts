import { test, expect } from '@playwright/test';
test('order links and calendar require verification before revealing data', async ({ request }) => {
  const code = 'BUBU-A0000000';
  for (const route of ['dekujeme', 'spravovat-termin']) {
    const response = await request.get('/' + route + '?kod=' + code, { maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(response.headers().location).toContain('/overeni-objednavky?');
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['referrer-policy']).toBe('no-referrer');
  }
  const page = await request.get('/overeni-objednavky?kod=' + code);
  expect(await page.text()).toContain('Poslat kód e-mailem');
  expect(
    (
      await request.post('/overeni-objednavky?kod=' + code, {
        form: { otp: '123456' },
        headers: { origin: 'https://example.invalid' },
      })
    ).status(),
  ).toBe(403);
  expect((await request.get('/api/orders/' + code + '/calendar')).status()).toBe(403);
  for (const action of ['cancel', 'reschedule']) {
    expect(
      (
        await request.post('/api/orders/' + code + '/' + action, {
          data: {},
          headers: { origin: 'http://127.0.0.1:4322' },
        })
      ).status(),
    ).toBe(403);
  }
  expect((await request.get('/api/cron/privacy-cleanup')).status()).toBe(401);
});
