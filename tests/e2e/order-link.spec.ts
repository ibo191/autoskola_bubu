import { test, expect } from '@playwright/test';

for (const path of ['/', '/kladno']) {
  test(`shared application link opens the form on ${path}`, async ({ page }) => {
    await page.goto(`${path}?utm_source=shared&prihlaska=1`);
    const dialog = page.locator('#order-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Pobočka', exact: true }).selectOption('kladno');
    await dialog.getByRole('combobox', { name: 'Kurz', exact: true }).selectOption('b');
    await expect(dialog.locator('#order-next')).toBeEnabled();
    await dialog.locator('#order-next').click();
    await expect(dialog.getByLabel('Jméno', { exact: true })).toBeVisible();

    await dialog.getByRole('button', { name: 'Zavřít objednávku' }).click();
    await expect(page).toHaveURL(/prihlaska=1/);
    await dialog.getByRole('button', { name: 'Zahodit a zavřít' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(`${path}?utm_source=shared`);
    await page.reload();
    await expect(dialog).toBeHidden();
  });
}

test('opening the form adds a shareable parameter and Escape removes it', async ({ page }) => {
  await page.goto('/?utm_source=shared');
  await page.getByRole('button', { name: 'Jen nezbytné', exact: true }).click();
  await page.locator('header [data-order]').click();
  await expect(page.locator('#order-dialog')).toBeVisible();
  await expect(page).toHaveURL('/?utm_source=shared&prihlaska=1');
  await page.reload();
  await expect(page.locator('#order-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#order-dialog')).toBeHidden();
  await expect(page).toHaveURL('/?utm_source=shared');
});
