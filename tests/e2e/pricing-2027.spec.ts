import { expect, test } from '@playwright/test';

test('2027 quotes use the same tariff across branches and courses', async ({
  request,
  baseURL,
}) => {
  for (const [branch, course, amount, schoolFee] of [
    ['kladno', 'b', 22500, 1250],
    ['kladno', 'l17', 22500, 1250],
    ['strizkov', 'b-automat', 25900, 1250],
    ['statenice', 'b', 25900, 1250],
    ['strizkov', 'b96', 9000, 1250],
    ['strizkov', 'be', 10500, 1250],
    ['kladno', 'vraceni', 8500, 0],
  ] as const) {
    const response = await request.post('/api/quote', {
      headers: { origin: baseURL! },
      data: { course, branch },
    });
    expect(await response.json()).toMatchObject({
      ok: true,
      amount,
      schoolFee,
      priceVersion: 'live-2027-01-01',
    });
  }
});

test('2027 fees, cancellation exceptions and downloads', async ({ page, request }) => {
  await page.goto('/cenik');
  await expect(page.locator('#zkousky tbody tr').nth(2).locator('td')).toHaveText(['—', '200 Kč']);
  await expect(page.locator('#storno')).toContainText('60 hodin');
  await expect(page.locator('#dalsi-sluzby')).toContainText('19 600 Kč');
  await expect(page.locator('#dalsi-sluzby')).toContainText('21 000 Kč');
  await expect(page.locator('a[href="/dokumenty/cenik-2027.pdf"]')).toBeVisible();
  await page.goto('/obchodni-podminky');
  await expect(page.locator('.legal-text')).toContainText('48 hodin');
  await expect(page.locator('.legal-text')).toContainText('60 hodin');
  await expect(page.locator('a[href="/dokumenty/vop-2027-01-01.pdf"]')).toBeVisible();
  for (const document of ['cenik-2027', 'vop-2027-01-01', 'vop-2026-05-01']) {
    const pdf = await request.get('/dokumenty/' + document + '.pdf');
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');
  }
});

test('A1 switches tariffs when the applicant already holds B', async ({ page }) => {
  await page.goto('/cenik?branch=strizkov&category=moto');
  await page.locator('#moto-picker [value=A1][name=target]').check();
  await page.locator('#held [value=none]').check();
  const active = page.locator('[data-moto-package]:visible');
  await expect(active).toContainText('34 900 Kč');
  await page.locator('#held [value=B]').check();
  await expect(active).toContainText('24 900 Kč');
});
