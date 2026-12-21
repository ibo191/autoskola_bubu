import { test, expect } from '@playwright/test';
for (const tablet of [true, false]) {
  test(
    'enrollment survey ' + (tablet ? 'tablet clears previous answers' : 'phone skips parents'),
    async ({ page }) => {
      await page.setViewportSize(
        tablet ? { width: 768, height: 1024 } : { width: 375, height: 812 },
      );
      const saved: any[] = [];
      await page.route('**/api/dotaznik', (route) => {
        saved.push(route.request().postDataJSON());
        return route.fulfill({
          status: saved.length === 1 ? 503 : 200,
          json: { ok: saved.length > 1 },
        });
      });
      await page.goto('/dotaznik' + (tablet ? '?tablet=1' : ''));
      await page.locator('#start').click();
      for (let i = 0; i < (tablet ? 15 : 14); i++) {
        const field = page.locator('fieldset:visible');
        const name = await field.getAttribute('data-id');
        if (!tablet) expect(name).not.toBe('parentReasons');
        await field
          .locator('label')
          .nth(tablet && name === 'parents' ? 1 : 0)
          .click();
        if (name === 'alternatives') {
          const names = field.locator('input[type=text]:visible');
          await expect(names).toHaveCount(0);
          await field.getByText('Dvě', { exact: true }).click();
          await expect(page.locator('button[type=submit]')).toBeEnabled();
          await names.fill('Autoškola A, Autoškola B');
          if (!tablet) await field.getByText('Žádnou', { exact: true }).click();
        }
        if (name === 'reasons') {
          await field.locator('label').nth(1).click();
          await field.locator('label').nth(2).click();
          await expect(field.locator('input').nth(3)).toBeDisabled();
        }
        await page.locator('button[type=submit]').click();
      }
      await expect(page.getByRole('alert')).toBeVisible();
      await page.locator('button[type=submit]').click();
      await expect(page.locator('#thanks')).toBeVisible();
      expect(saved[0]).toEqual(saved[1]);
      expect(saved[0].details).toEqual(
        tablet ? { alternatives_2: 'Autoškola A, Autoškola B' } : {},
      );
      expect(saved[0].channel).toBe(tablet ? 'tablet' : 'link');
      expect(saved[0].answers.parentReasons).toEqual(tablet ? [0] : undefined);
      await expect(page.locator('input:checked')).toHaveCount(0);
      if (tablet) {
        await page.locator('#again').click();
        await page.locator('#start').click();
        await expect(page.locator('input:disabled')).toHaveCount(0);
        await expect(page.locator('button[type=submit]')).toBeDisabled();
      }
    },
  );
}
