import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const path = '/blog/jak-dlouho-trva-autoskola-skupina-b';

test('article is listed but calendar stays on its own page', async ({ page, request }) => {
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('.article-byline')).toContainText('Jakub Abrahám');
  await expect(page.locator('.article-cta a[href="/strizkov"]')).toBeVisible();
  await expect(page.locator('.article-cover img')).toHaveAttribute('alt', /Škoda Fabia/);
  await expect(page.locator('body')).not.toHaveAttribute('data-google-tag-id');
  for (const url of ['/blog', '/sitemap-0.xml']) {
    const response = await request.get(url);
    expect(response.ok()).toBeTruthy();
    expect(await response.text()).toContain(path);
  }
  await page.goto('/blog/jak-probiha-autoskola-skupiny-b');
  await expect(page.locator('article h1')).toHaveCount(1);
  await expect(page.locator('#planovac')).toHaveCount(0);
});

test.describe('driving calendar', () => {
  test.use({ timezoneId: 'America/New_York' });
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-30T11:00:00Z'));
    await page.goto(path);
  });
  test('readable without scripts', async ({ browser, baseURL }) => {
    const page = await browser.newPage({
      baseURL,
      javaScriptEnabled: false,
      viewport: { width: 320, height: 680 },
    });
    await page.goto(path);
    await expect(page.locator('blockquote')).toContainText('14 jízd za 10 týdnů');
    await expect(page.locator('#planovac')).toBeHidden();
    await expect(page.locator('#zkouska')).toBeVisible();
    await expect(page.locator('#simLink')).toHaveAttribute('href', '#zkouska');
    await page.close();
  });
  test('Prague midnight and leap day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2028-01-31T23:10:00Z'));
    await page.reload();
    await expect(page.locator('#monthB')).toHaveText('Únor 2028');
    await expect(page.locator('[aria-current=date]')).toHaveText('1');
    await expect(page.locator('.dayB')).toHaveCount(29);
    await expect(page.locator('.dayB').last()).toHaveAccessibleName(/Úterý 29/);
  });
  for (const width of [320, 390, 768, 860, 1440]) {
    test('layout ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('[data-cookie-reject]').first().click();
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('.article-perex')).toHaveCount(1);
      await expect(page.locator('article a[href="/kurzy/ridicak-skupina-b"]')).toHaveCount(1);
      await page.locator('#simLink').click();
      await expect(page.locator('#planovac')).toBeInViewport();
      await page.locator('.timeB:enabled').first().click();
      await page.locator('#selectedB summary').click();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(
        await page
          .locator('#planovac, #planovac button, .timescol')
          .evaluateAll((nodes) =>
            nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent),
          ),
      ).toEqual([]);
      if (width === 390 || width === 1440) {
        await page.setViewportSize({ width, height: 2000 });
        await page
          .locator('#planovac')
          .evaluate((node) => node.scrollIntoView({ behavior: 'instant' }));
        await page.locator('#planovac').screenshot({ path: 'tmp/calendar-' + width + '.png' });
        await page.screenshot({ path: 'tmp/article-' + width + '.png', fullPage: true });
        const scan = await new AxeBuilder({ page }).include('#planovac').analyze();
        expect(scan.violations.map((v) => [v.id, v.nodes[0]?.failureSummary])).toEqual([]);
      }
    });
  }
  test('selection, counts, limits, privacy and navigation', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.reload();
    await page.locator('[data-cookie-reject]').first().click();
    // Load the related cards before measuring requests during calendar interaction.
    await page.locator('.related-grid img').evaluateAll((images) =>
      Promise.all(
        images.map((image) => {
          const img = image as HTMLImageElement;
          img.loading = 'eager';
          return img.decode();
        }),
      ),
    );
    await page.waitForLoadState('networkidle');
    const requests: string[] = [];
    page.on('request', (req) => requests.push(req.url()));
    const day = (n: number) => page.locator('.dayB').nth(n - 1);
    const free = page.locator('.timeB:enabled');
    const count = page.locator('#numB');
    const result = page.locator('#resB');
    const next = page.locator('#nextM'),
      prev = page.locator('#prevM');
    await expect(page.locator('#amText')).toHaveText('Volných 44 z 60');
    await expect(page.locator('#pmText')).toHaveText('Volných 10 z 60');
    await expect(count).toHaveText('0 / 14');
    await expect(day(1)).toBeDisabled();
    await day(4).press('Enter');
    await expect(day(4)).toBeFocused();
    await expect(page.locator('.busy').first()).toBeDisabled();
    await free.first().press('Space');
    await expect(count).toHaveText('1 / 14');
    await free.last().click();
    await expect(count).toHaveText('1 / 14');
    await expect(free.last()).toHaveAttribute('aria-pressed', 'true');
    await free.last().click();
    await expect(count).toHaveText('0 / 14');
    for (const n of [4, 5, 6]) {
      await day(n).click();
      await free.first().click();
      await expect(count).toHaveText(n - 3 + ' / 14');
      if (n < 6) await expect(result).not.toContainText('víc než dvě');
    }
    await expect(result).toContainText('víc než dvě');
    await prev.click();
    await expect(page.locator('#monthB')).toHaveText('Prosinec 2026');
    await expect(day(29)).toBeDisabled();
    await expect(prev).toBeDisabled();
    await next.click();
    await expect(page.locator('.has-ride')).toHaveCount(3);
    await next.click();
    const choices = page.locator('.dayB:has(.free)');
    for (let i = 0; i < 11; i++) {
      await choices.nth(i).click();
      await free.first().click();
    }
    const last = Number(await choices.nth(10).innerText());
    await expect(result).toContainText(28 + last + ' dní');
    await choices.nth(11).click();
    await expect(free).toHaveCount(0);
    await expect(count).toHaveText('14 / 14');
    await page.locator('#selectedB summary').click();
    await page.locator('.removeB').first().click();
    await expect(count).toHaveText('13 / 14');
    await free.first().click();
    await expect(result).toContainText(27 + Number(await choices.nth(11).innerText()) + ' dní');
    await page.locator('#clearB').click();
    await expect(count).toHaveText('0 / 14');
    await free.first().click();
    expect(requests).toEqual([]);
    await page.reload();
    await expect(count).toHaveText('0 / 14');
    await page.locator('.breadcrumbs a[href="/blog"]').click();
    await page.goBack();
    await expect(page.locator('.timeB')).toHaveCount(6);
    await free.first().click();
    await expect(count).toHaveText('1 / 14');
    expect(errors).toEqual([]);
  });
});
