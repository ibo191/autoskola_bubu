import { expect, test } from '@playwright/test';

for (const width of [375, 1280]) {
  test(`homepage course offers at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Jen nezbytné' }).click();
    const promos = page.getByRole('region', { name: 'Aktuální nabídka kurzů' });
    const auto = promos.getByRole('button', { name: /Skupina B/ });
    const moto = promos.getByRole('button', { name: /Motorky/ });
    await auto.scrollIntoViewIfNeeded();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    await expect(
      promos.getByRole('heading', { name: 'Posledních 20 míst na únor' }),
    ).toBeInViewport();
    await expect(promos.getByRole('link', { name: /Vybrat kurz/ })).toHaveAttribute(
      'href',
      '/cenik?category=auto#cenik',
    );
    await moto.click();
    await expect(moto).toHaveAttribute('aria-pressed', 'true');
    await expect(promos.locator('img')).toHaveCount(0);
    await expect(
      promos.getByRole('heading', { name: 'Kurzy AM až A na Střížkově' }),
    ).toBeInViewport();
    await expect(promos.getByText(/ozveme se vám jako prvním/)).toBeInViewport({ ratio: 1 });
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    await moto.click();
    await promos.getByRole('link', { name: /Mám předběžný zájem/ }).click();
    await expect(page).toHaveURL(/\/motorky#zajem$/);
    await expect(page.locator('#zajem')).toBeVisible();
  });
}

test('offers rotate automatically, pause and resume', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Jen nezbytné' }).click();
  const promos = page.getByRole('region', { name: 'Aktuální nabídka kurzů' });
  await promos.scrollIntoViewIfNeeded();
  const moto = promos.getByRole('button', { name: /Motorky/ });
  await expect(moto).toHaveAttribute('aria-pressed', 'true', { timeout: 9000 });
  await promos.getByRole('button', { name: /Pozastavit/ }).click();
  await page.waitForTimeout(6700);
  await expect(moto).toHaveAttribute('aria-pressed', 'true');
  await promos.getByRole('button', { name: /Spustit/ }).click();
  await expect(moto).toHaveAttribute('aria-pressed', 'false', { timeout: 9000 });
});
