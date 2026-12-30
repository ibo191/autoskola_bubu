import { test, expect } from '@playwright/test';

for (const width of [320, 390, 1280]) {
  test(`Course B price is immediately readable at ${width}px without selecting options`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/cenik');
    const panel = page.locator('[data-panel]:visible');
    const price = panel.locator('article').first().locator('strong');
    for (const [branch, amount] of [
      ['strizkov', '25 900 Kč'],
      ['kladno', '20 000 Kč'],
      ['statenice', '25 900 Kč'],
    ] as const) {
      if (branch !== 'strizkov') {
        if (width <= 900) await page.locator('#place').selectOption(branch);
        else await page.locator('[data-place=' + branch + ']').click();
      }
      await expect(panel).toHaveAttribute('data-panel', branch + '-auto');
      await expect(price).toHaveText(amount);
      await expect(price).toBeInViewport({ ratio: 1 });
      await expect(panel.locator('h2').filter({ hasText: 'Manuál' })).toBeVisible();
      await expect(panel.locator('[data-course=b-automat]')).toHaveCount(
        branch === 'strizkov' ? 1 : 0,
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    }
    const table = page.locator('.price-table-wrap');
    await table.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const row = table.getByRole('row', { name: /Skupina B manuál/ });
    await expect(row.getByRole('cell')).toHaveText(['25 900 Kč', '20 000 Kč', '25 900 Kč']);
    if (width < 760) {
      await table.evaluate((el) => (el.scrollLeft = el.scrollWidth));
      await expect(table.getByRole('columnheader', { name: 'Statenice' })).toBeInViewport({
        ratio: 1,
      });
      await expect(row.getByRole('rowheader')).toBeInViewport({ ratio: 1 });
    }
  });
}

test('direct price cards, moto packages, fees and cancellation', async ({ page }) => {
  await page.goto('/cenik?branch=strizkov&category=moto');
  await page.locator('#moto-picker [name=target][value=A2]').check();
  await page.locator('#held [value=A1]').check();
  await page.locator('#period [value=more-than-two]').check();
  await expect(page.locator('[data-moto-package=supplement]')).toBeVisible();
  await page.locator('#moto-picker [type=reset]').click();
  await expect(page.locator('[data-moto-package=moto-basic]')).toBeVisible();
  await expect(page.locator('#zkousky tbody tr').last().locator('td')).toHaveText([
    '800 Kč',
    '400 Kč',
  ]);
  await page.goto('/cenik#storno');
  await expect(page.locator('#storno table')).toBeVisible();
  await expect(page.locator('#storno tbody tr').last().locator('td')).toHaveText([
    '700 Kč',
    '1 400 Kč',
  ]);
});
