import { test, expect } from '@playwright/test';

test('licence return prices the admin fee and prepaid rides and reaches the enrollment calendar', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="vraceni"]').click();
  await expect(page.locator('#branch-question [data-branch="kladno"]')).toBeEnabled();
  await page.locator('#branch-question [data-branch="statenice"]').click();
  await page.locator('#transmission-question [data-transmission="manual"]').click();
  await expect(page.locator('#pricing-return-ride-note')).toContainText(
    'Jejich potřebný počet určuje autoškola',
  );
  await page.locator('#pricing-driving-blocks').selectOption('0');
  await expect(page.locator('#offer-price')).toHaveText('7 000 Kč');
  await page.locator('#wizard-path button').filter({ hasText: 'Počet jízd' }).click();
  await page.locator('#pricing-driving-blocks').selectOption('4');
  await expect(page.locator('#offer-price')).toHaveText('13 400 Kč');
  await page.locator('.offer-card [data-order]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[name="course"]')).toHaveValue('vraceni');
  await expect(dialog.locator('[name="drivingBlocks"]')).toHaveValue('4');
  await expect(dialog.locator('#licence-return-documents')).toContainText('evidenční karty řidiče');
  await expect(dialog.locator('#quote-amount')).toHaveText('13 400 Kč');
  await dialog.locator('#order-next').click();
  await dialog.locator('[name="firstName"]').fill('Test');
  await dialog.locator('[name="lastName"]').fill('Student');
  await dialog.locator('[name="email"]').fill('test@example.invalid');
  await dialog.locator('[name="phone"]').fill('777123456');
  const slotRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/slots' &&
      new URL(request.url()).searchParams.get('branch') === 'statenice',
  );
  await dialog.locator('#order-next').click();
  await slotRequest;
  await expect(dialog.locator('#booking-calendar')).toBeVisible();
});

test('licence return is available in Kladno with the admin fee and school-determined driving requirement', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="vraceni"]').click();
  await page.locator('#branch-question [data-branch="kladno"]').click();
  await page.locator('#transmission-question [data-transmission="manual"]').click();
  await page.locator('#pricing-driving-blocks').selectOption('0');
  await expect(page.locator('#offer-price')).toHaveText('7 000 Kč');
  await expect(page.locator('#offer-price-note')).toContainText(
    'zařazení do pořadníku zkouškového seznamu',
  );
  await page.locator('.offer-card [data-order]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[name="branch"]')).toHaveValue('kladno');
  await expect(dialog.locator('[name="course"]')).toHaveValue('vraceni');
  await expect(dialog.locator('#licence-return-ride-note')).toContainText(
    'Vyhrazujeme si právo požadovat kondiční jízdy',
  );
  await expect(dialog.locator('#quote-amount')).toHaveText('7 000 Kč');
});

test('car variants retain course, transmission, branch and price in the order dialog', async ({
  page,
}) => {
  for (const transmission of ['manual', 'automatic'] as const) {
    for (const mode of ['standard', 'l17'] as const) {
      await page.goto('/cenik#pruvodce');
      await page.locator('[data-category="auto"]').click();
      await expect(page.locator('#branch-question')).toBeVisible();
      await expect(page.locator('#transmission-question')).toBeHidden();
      await page.locator('#branch-question [data-branch="strizkov"]').click();
      await page.locator(`#transmission-question [data-transmission="${transmission}"]`).click();
      await expect(page.locator(`#mode-question [data-mode="${mode}"] strong`)).toHaveText(
        mode === 'l17'
          ? transmission === 'automatic'
            ? 'Kurz BA-L17'
            : 'Kurz L17'
          : transmission === 'automatic'
            ? 'Kurz skupiny BA'
            : 'Kurz skupiny B',
      );
      await page.locator(`[data-mode="${mode}"]`).click();
      await expect(page.locator('#offer-price')).toHaveText('25 900 Kč');
      await expect(page.locator('#offer-summary')).toContainText('Pobočka: Střížkov');
      await expect(page.locator('#offer-summary')).toContainText(
        transmission === 'automatic' ? 'automat' : 'manuál',
      );
      await page.locator('.offer-card [data-order]').click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('[name="course"]')).toHaveValue(
        mode === 'l17' ? 'l17' : transmission === 'automatic' ? 'b-automat' : 'b',
      );
      await expect(dialog.locator('[name="branch"]')).toHaveValue('strizkov');
      await expect(dialog.locator('[name="transmission"]')).toHaveValue(transmission);
      await expect(dialog.locator('#quote-amount')).toHaveText('25 900 Kč');
    }
  }
});

test('changing transmission resets mode, and unavailable automatic is disabled', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="auto"]').click();
  await page.locator('#branch-question [data-branch="strizkov"]').click();
  await page.locator('#transmission-question [data-transmission="automatic"]').click();
  await page.locator('[data-mode="l17"]').click();
  await page.locator('#wizard-path button').filter({ hasText: 'Převodovka' }).click();
  await page.locator('#transmission-question [data-transmission="manual"]').click();
  await expect(page.locator('#mode-question')).toBeVisible();
  await expect(page.locator('[data-mode="l17"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#wizard-restart').click();
  await page.locator('[data-category="auto"]').click();
  await page.locator('#branch-question [data-branch="kladno"]').click();
  await expect(
    page.locator('#transmission-question [data-transmission="automatic"]'),
  ).toBeDisabled();
});

test('moto shows price and only preliminary interest; trailer and refresher remain available', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="moto"]').click();
  await expect(page.locator('#branch-question [data-branch="kladno"]')).toBeDisabled();
  await page.locator('#branch-question [data-branch="strizkov"]').click();
  await page.locator('[data-moto-target="a1"]').click();
  await page.locator('[data-licence-status="none"]').click();
  await expect(page.locator('#offer-price')).toHaveText('31 900 Kč');
  await expect(page.locator('#moto-interest-link')).toBeVisible();
  await expect(page.locator('.offer-card [data-order]')).toBeHidden();
  for (const trailer of ['b96', 'be']) {
    await page.locator('#wizard-restart').click();
    await page.locator('[data-category="prives"]').click();
    await page.locator('#branch-question [data-branch="strizkov"]').click();
    await expect(page.locator(`[data-trailer="${trailer}"] img`)).toHaveCount(2);
    await page.locator(`[data-trailer="${trailer}"]`).click();
    await expect(page.locator('#pricing-results')).toBeVisible();
    await expect(page.locator('.offer-card [data-order]')).toHaveAttribute('data-course', trailer);
  }
  await page.locator('#wizard-restart').click();
  await page.locator('[data-category="kondicni"]').click();
  await page.locator('#branch-question [data-branch="kladno"]').click();
  await page.locator('#transmission-question [data-transmission="manual"]').click();
  await page.locator('#pricing-driving-blocks').selectOption('2');
  await expect(page.locator('#offer-price')).toHaveText('3 200 Kč');
  await expect(page.locator('.decision-card')).not.toContainText(
    '800 Kč za 45 minut. Jezdíme vždy',
  );
});

test('mobile keeps one question visible and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="auto"]').click();
  await expect(page.locator('#pricing-wizard fieldset:visible')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('result panel stays visible while the server calculates the quote', async ({ page }) => {
  await page.route('**/api/quote', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await route.continue();
  });
  await page.goto('/cenik#pruvodce');
  await page.locator('[data-category="auto"]').click();
  await page.locator('#branch-question [data-branch="strizkov"]').click();
  await page.locator('#transmission-question [data-transmission="manual"]').click();
  await page.locator('[data-mode="standard"]').click();
  await expect(page.locator('#pricing-results')).toBeVisible();
  await expect(page.locator('#result-loading')).toBeVisible();
  await expect(page.locator('.offer-card')).toBeHidden();
  await expect(page.locator('#offer-price')).toHaveText('25 900 Kč');
  await expect(page.locator('#result-loading')).toBeHidden();
  await expect(page.locator('.offer-card')).toBeVisible();
});
