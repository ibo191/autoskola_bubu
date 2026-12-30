import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('Kladno explains online enrollment and preselects B or L17 without appointment', async ({
  page,
}) => {
  await page.goto('/kladno');
  await expect(
    page.getByRole('heading', { name: 'Autoškola Kladno. Řidičák bez stresu.' }),
  ).toBeVisible();
  await expect(page.locator('.kladno-hero-offer')).toContainText('20 000 Kč');
  await expect(page.locator('.kladno-hero-offer')).toContainText('L17');
  await expect(page.locator('.local-trust')).toContainText('Přihlášení online');
  await expect(page.locator('#faq')).toContainText('Na osobní zápis se v Kladně nyní nedochází.');
  await expect(page.locator('[data-google-reviews]')).toContainText(
    'Recenze značky Autoškola BuBu',
  );
  await expect(page.locator('[data-google-reviews]')).not.toContainText('Střížkov');
  await expect(page.locator('.kladno-proof-visual img')).toBeVisible();
  await expect(page.locator('.kladno-proof figcaption')).toHaveCount(0);

  await page
    .locator('.page-hero')
    .getByRole('button', { name: 'Vyplnit přihlášku v Kladně ↗' })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[name="branch"]')).toHaveValue('kladno');
  await expect(dialog.locator('[name="course"]')).toHaveValue('b');
  await expect(dialog.locator('#order-intro')).toContainText('dokončíte online');
  await dialog.getByRole('button', { name: 'Pokračovat →' }).click();
  await dialog.getByLabel('Jméno', { exact: true }).fill('Test');
  await dialog.getByLabel('Příjmení', { exact: true }).fill('Žák');
  await dialog.getByLabel('E-mail', { exact: true }).fill('test@example.invalid');
  await dialog.getByLabel('Telefon', { exact: true }).fill('+420777123456');
  await dialog.getByRole('button', { name: 'Pokračovat →' }).click();
  await expect(dialog.locator('#booking-calendar')).toBeHidden();
  await expect(dialog.locator('#order-summary')).toContainText('Přihlášení online');

  await dialog.getByRole('button', { name: 'Zavřít objednávku' }).click();
  await dialog.getByRole('button', { name: 'Zahodit a zavřít' }).click();
  await page.getByRole('button', { name: /Přihlásit se na L17/ }).click();
  await expect(dialog.locator('[name="branch"]')).toHaveValue('kladno');
  await expect(dialog.locator('[name="course"]')).toHaveValue('l17');
  await expect(dialog.locator('[name="transmission"]')).toHaveValue('manual');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
test('B pricing asks for transmission and L17, with manual only outside Prague', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await expect(page.locator('#pricing-results')).toBeHidden();
  await page.getByRole('button', { name: /^Auto \/ L17/ }).click();
  await page.locator('#pruvodce').getByRole('button', { name: /^Kladno/ }).click();
  await expect(page.getByRole('button', { name: /Automat/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Manuál', exact: true }).click();
  await page.getByRole('button', { name: /Kurz skupiny B/ }).click();
  await expect(page.locator('#offer-price')).toHaveText('20 000 Kč');
  await expect(page.locator('#offer-variant')).toHaveText('Klasický kurz · manuál');
  await expect(page.locator('.offer-price')).toContainText('Nezahrnuje poplatky za zkoušku.');
});

test('Course overview renders crawlable links for every course detail', async ({ page }) => {
  await page.goto('/kurzy');
  const courseLinks = page.locator('.course-tile > a.course-tile-overlay[href^="/kurzy/"]');
  await expect(courseLinks).toHaveCount(11);
  for (const href of [
    '/kurzy/ridicak-skupina-b',
    '/kurzy/ridicak-skupina-b-automat',
    '/kurzy/l17',
    '/kurzy/ridicak-skupina-a',
    '/kurzy/ridicak-skupina-a1',
    '/kurzy/ridicak-skupina-a2',
    '/kurzy/ridicak-skupina-am',
    '/kurzy/b96',
    '/kurzy/be',
    '/kurzy/kondicni-jizdy',
    '/kurzy/vraceni-ridicskeho-opravneni',
  ])
    await expect(page.locator(`.course-tile > a.course-tile-overlay[href="${href}"]`)).toHaveCount(
      1,
    );
});

test('Price guide transfers refresher quantity, branch and transmission to the order dialog', async ({
  page,
}) => {
  for (const branch of ['Střížkov', 'Kladno', 'Statenice']) {
    await page.goto('/cenik#pruvodce');
    await page.locator('#pruvodce').getByRole('button', { name: /^Kondiční jízdy/ }).click();
    await page.locator('#pruvodce').getByRole('button', { name: new RegExp('^' + branch) }).click();
    await page
      .getByRole('button', {
        name: branch === 'Střížkov' ? /Automat/ : 'Manuál',
        exact: branch !== 'Střížkov',
      })
      .click();
    await page.locator('#pricing-driving-blocks').selectOption('2');
    await expect(page.locator('#offer-price')).toHaveText('3 200 Kč');
    await expect(page.locator('#offer-price-note')).not.toContainText('zkoušku');
    await expect(page.locator('.offer-card')).not.toContainText('Poplatky za zkoušku');
    await page.locator('.offer-card [data-order]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('[name="course"]')).toHaveValue('kondicni');
    await expect(dialog.locator('[name="drivingBlocks"]')).toHaveValue('2');
    await expect(dialog.locator('[name="transmission"]')).toHaveValue(
      branch === 'Střížkov' ? 'automatic' : 'manual',
    );
    await expect(dialog.locator('#quote-amount')).toHaveText('3 200 Kč');
  }
});

test('Moto price guide collects preliminary interest while trailer courses remain Prague-only', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.getByRole('button', { name: /^Motorku/ }).click();
  await expect(page.locator('#branch-question [data-branch="kladno"]')).toBeDisabled();
  await page.locator('#wizard-restart').click();
  await page.getByRole('button', { name: /^Auto s přívěsem/ }).click();
  await expect(page.locator('#branch-question [data-branch="kladno"]')).toBeDisabled();
});

test('Prefilled order, server price, contact back navigation and booking calendar', async ({
  page,
}) => {
  await page.goto('/cenik#pruvodce');
  await page.getByRole('button', { name: /^Auto \/ L17/ }).click();
  await page.getByRole('button', { name: /^Střížkov/ }).click();
  await page.getByRole('button', { name: 'Manuál', exact: true }).click();
  await page.getByRole('button', { name: /Kurz skupiny B/ }).click();
  await page.locator('.offer-card [data-order]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox', { name: 'Pobočka', exact: true })).toHaveValue(
    'strizkov',
  );
  await expect(dialog.locator('#quote-amount')).toHaveText('25 900 Kč');
  await dialog.getByRole('button', { name: 'Pokračovat →', exact: true }).click();
  await dialog.getByLabel('Jméno', { exact: true }).fill('Fiktivní');
  await dialog.getByLabel('Příjmení', { exact: true }).fill('Test');
  await dialog.getByLabel('E-mail', { exact: true }).fill('fixture@example.invalid');
  await dialog.getByLabel('Telefon', { exact: true }).fill('+420000000000');
  await dialog.getByRole('button', { name: 'Zpět', exact: true }).click();
  await dialog.getByRole('button', { name: 'Pokračovat →', exact: true }).click();
  await expect(dialog.getByLabel('Jméno', { exact: true })).toHaveValue('Fiktivní');
  await dialog.getByRole('button', { name: 'Pokračovat →', exact: true }).click();
  await expect(dialog.locator('#booking-calendar')).toBeVisible();
  await expect(dialog.locator('#selected-slot-label')).toHaveText('Termín zatím není vybraný.');
  await expect(dialog.locator('[name="marketing"]')).not.toBeChecked();
  await expect(dialog.locator('[name="terms"]')).not.toBeChecked();
});
test('Five-step journey reveals the selected detail', async ({ page }) => {
  await page.goto('/');
  const finalStep = page.getByRole('button', { name: /05 Závěrečná zkouška/ });
  await finalStep.click();
  await expect(finalStep).toHaveAttribute('aria-pressed', 'true');
  await expect(finalStep).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#road-detail-4')).toContainText('Teoretická část závěrečné zkoušky');
  await expect(page.getByRole('button', { name: /01 Online objednávka/ })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});
test('Order dialog excludes moto and limits Kladno and Statenice to B, L17 and refresher driving', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Přihlásit se ↗', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const course = dialog.getByRole('combobox', { name: 'Kurz', exact: true });
  await expect(course.locator('option[value="a1"]')).toHaveCount(0);
  await dialog.getByRole('combobox', { name: 'Pobočka', exact: true }).selectOption('kladno');
  await expect(course.locator('option[value="b-automat"]')).toHaveJSProperty('hidden', true);
  await expect(course.locator('option[value="b96"]')).toHaveJSProperty('hidden', true);
  await expect(course.locator('option[value="b"]')).toHaveJSProperty('hidden', false);
  await expect(course.locator('option[value="l17"]')).toHaveJSProperty('hidden', false);
  await expect(course.locator('option[value="kondicni"]')).toHaveJSProperty('hidden', false);
});

test('Refresher driving uses 90-minute blocks and only offers automatic in Střížkov', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/kurzy/kondicni-jizdy');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Vybrat Střížkov ↗', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#quote-amount')).toHaveText('1 600 Kč');
  await dialog.locator('[name="drivingBlocks"]').selectOption('2');
  await expect(dialog.locator('#quote-amount')).toHaveText('3 200 Kč');
  await dialog.locator('[name="transmission"]').selectOption('automatic');
  await expect(dialog.locator('#quote-amount')).toHaveText('3 200 Kč');
  for (const branch of ['kladno', 'statenice']) {
    await dialog.locator('[name="branch"]').selectOption(branch);
    await expect(dialog.locator('[name="course"]')).toHaveValue('kondicni');
    await expect(dialog.locator('[name="transmission"]')).toHaveValue('manual');
    await expect(
      dialog.locator('[name="transmission"] option[value="automatic"]'),
    ).toHaveJSProperty('disabled', true);
    await expect(
      dialog.locator('[name="transmission"] option[value="automatic"]'),
    ).toHaveJSProperty('hidden', true);
    await expect(dialog.locator('#quote-amount')).toHaveText('3 200 Kč');
  }
  await dialog.getByRole('button', { name: 'Pokračovat →', exact: true }).click();
  await dialog.getByLabel('Jméno', { exact: true }).fill('Fiktivní');
  await dialog.getByLabel('Příjmení', { exact: true }).fill('Test');
  await dialog.getByLabel('E-mail', { exact: true }).fill('fixture@example.invalid');
  await dialog.getByLabel('Telefon', { exact: true }).fill('777111222');
  await dialog.getByRole('button', { name: 'Pokračovat →', exact: true }).click();
  await expect(dialog.locator('#booking-calendar')).toBeVisible();
});
test('Dialog keyboard confinement, safe discard and focus restoration', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Přihlásit se ↗', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Pobočka', exact: true }).selectOption('kladno');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Pokračovat ve výběru' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Zahodit a zavřít' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
  }
});
test('Reject price tampering and foreign origin', async ({ request }) => {
  const tampered = await request.post('/api/quote', {
    headers: { origin: 'http://127.0.0.1:4322' },
    data: { course: 'b', branch: 'kladno', amount: 1 },
  });
  expect(tampered.status()).toBe(422);
  const foreign = await request.post('/api/quote', {
    headers: { origin: 'https://example.com' },
    data: { course: 'b', branch: 'kladno' },
  });
  expect(foreign.status()).toBe(403);
});
for (const path of [
  '/',
  '/cenik',
  '/strizkov',
  '/kladno',
  '/kurzy/ridicak-skupina-b',
  '/kurzy/kondicni-jizdy',
  '/blog',
])
  test(`WCAG automated checks ${path}`, async ({ page }) => {
    await page.goto(path);
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(result.violations).toEqual([]);
    await expect(page.locator('h1')).toHaveCount(1);
  });
test('Mobile layout and fullscreen dialog', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Přihlásit se ↗', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.getByRole('dialog').evaluate((el) => el.getBoundingClientRect().width)).toBe(
    390,
  );
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(result.violations).toEqual([]);
});
