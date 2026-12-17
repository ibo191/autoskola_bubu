import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const script = ts.transpileModule(
  readFileSync(new URL('../../src/scripts/admin-portal.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText;
test('mobile navigation, failed drawer action and return to the same order', async ({ page }) => {
  await page.route('**/sprava**', (route) => {
    if (route.request().method() === 'POST')
      return route.fulfill({ status: 409, contentType: 'text/plain', body: 'Termín se změnil.' });
    return route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<section class="admin-section" data-admin-enhance="true" data-view="orders">
 <button class="nav-toggle" aria-expanded="false">Menu</button>
 <details class="order-detail"><summary>Eva</summary><article class="order-card">
 <form method="post" action="/sprava/action"><button type="submit">Potvrdit</button></form></article></details></section>`,
    });
  });
  await page.goto('/sprava?view=orders');
  await page.addScriptTag({ content: script });
  const menu = page.getByText('Menu');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await page.getByText('Eva').click();
  const panel = page.getByRole('dialog');
  await panel.getByText('Potvrdit').click();
  await expect(panel.getByRole('alert')).toHaveText('Termín se změnil.');
  await expect(panel.getByText('Potvrdit')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(page.getByText('Eva')).toBeFocused();
  await page.getByText('Eva').click();
  await expect(panel.getByText('Potvrdit')).toBeVisible();
});
