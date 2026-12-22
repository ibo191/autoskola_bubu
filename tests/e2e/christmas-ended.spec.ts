import { expect, test } from '@playwright/test';

test('Christmas offer is closed even for previously opened forms', async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto('/');
  await expect(page.locator('.christmas-offer, a[href="/vanoce"]')).toHaveCount(0);
  await page.goto('/vanoce');
  await expect(page.getByRole('heading', { name: 'Vánoční nabídka skončila' })).toBeVisible();
  await expect(page.locator('main form')).toHaveCount(0);

  const response = await request.post('/api/campaign-requests', {
    headers: { Origin: baseURL! },
    data: {
      campaignId: 'vanoce',
      contact: { firstName: 'Test', email: 'test@example.com', phone: '000000000' },
      termsAccepted: true,
    },
  });
  expect(response.status()).toBe(410);
  expect(await response.json()).toMatchObject({ ok: false, code: 'CAMPAIGN_ENDED' });
});
