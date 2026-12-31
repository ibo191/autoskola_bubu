import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

test('legacy interest URL preserves preselection and campaign parameters in one permanent redirect', async ({
  request,
}) => {
  const query =
    '?skupina=a2&zdroj=cenik&ridicak=yes&opravneni=B&varianta=moto-basic&utm_campaign=moto2027';
  const response = await request.get(`/motorky-2027${query}`, { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(response.headers().location).toBe(`/motorky${query}`);
  expect((await request.get(response.headers().location!)).status()).toBe(200);
  for (const [oldPath, current] of [
    ['/a-kurz', '/kurzy/ridicak-skupina-a'],
    ['/kurz-a2', '/kurzy/ridicak-skupina-a2'],
  ]) {
    const legacy = await request.get(oldPath!, { maxRedirects: 0 });
    expect(legacy.status()).toBe(301);
    expect(legacy.headers().location).toBe(current);
  }
});

test('main content, prices, metadata and visible FAQs work without JavaScript', async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/motorky');
  await expect(page).toHaveTitle('Autoškola na motorku Praha – AM, A1, A2, A | BuBu');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('Řidičák na motorku v Praze');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://www.autoskolabubu.cz/motorky',
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    'https://www.autoskolabubu.cz/motorky',
  );
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
    'content',
    'Autoškola na motorku Praha – AM, A1, A2, A | BuBu',
  );
  await expect(page.locator('.moto-price-label')).toHaveText([
    'Cena pro sezonu 2027',
    'Cena pro sezonu 2027',
  ]);
  await expect(page.locator('.moto-price')).toHaveText(['24 900 Kč', '34 900 Kč']);
  await page.getByText('Je předběžný zájem závazný?', { exact: true }).click();
  await expect(
    page.getByText(
      'Ne. Vyplněním formuláře nevzniká objednávka, smlouva ani povinnost platit. Místo v kurzu tím není rezervované.',
      { exact: true },
    ),
  ).toBeVisible();
  const graph = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}',
  );
  expect(graph['@graph'].some((node: { '@type': string }) => node['@type'] === 'Service')).toBe(
    true,
  );
  expect(JSON.stringify(graph)).not.toMatch(/"Offer"|"FAQPage"|aggregateRating|InStock/);
  expect(await page.locator('a[href^="/motorky-2027"]').count()).toBe(0);
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('<loc>https://www.autoskolabubu.cz/motorky</loc>');
  expect(sitemap).not.toContain('/motorky-2027');
  await context.close();
});

test('desktop, tablet and mobile retain preselection, campaign parameters and usable form controls', async ({
  page,
}, testInfo) => {
  await page.context().addCookies([
    {
      name: 'bubu_cookie_consent',
      value: encodeURIComponent(
        JSON.stringify({ version: 1, necessary: true, analytics: false, marketing: false }),
      ),
      domain: '127.0.0.1',
      path: '/',
    },
  ]);
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(
      '/motorky?skupina=a2&ridicak=yes&opravneni=B&varianta=moto-basic&zdroj=cenik&utm_source=search',
    );
    const form = page.locator('#moto-interest-form');
    await expect(form.locator('[name="course"]')).toHaveValue('a2');
    await expect(form.locator('[name="package"][value="moto-basic"]')).toBeChecked();
    await page.locator('[data-moto-package="moto-confidence"]').click();
    await expect(form.locator('[name="package"][value="moto-basic"]')).toBeChecked();
    await expect(form.locator('[name="package"][value="moto-confidence"]')).toBeHidden();
    expect(new URL(page.url()).searchParams.get('utm_source')).toBe('search');
    expect(new URL(page.url()).searchParams.get('zdroj')).toBe('cenik');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const option = form.locator('[data-package-choice="moto-basic"]');
    const box = await option.boundingBox();
    const radio = await option.locator('input').boundingBox();
    expect(radio!.width).toBeLessThan(25);
    expect(radio!.x - box!.x).toBeLessThan(30);
    if (width === 1280 || width === 390) {
      await page.screenshot({ path: testInfo.outputPath(`moto-form-${width}.png`) });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: testInfo.outputPath(`moto-hero-${width}.png`) });
    }
  }
  await page.goto(
    '/motorky?skupina=a&ridicak=yes&opravneni=A2&doba=more-than-two&varianta=supplement&utm_source=email',
  );
  await expect(
    page.locator('#moto-interest-form [name="package"][value="supplement"]'),
  ).toBeChecked();
  expect(new URL(page.url()).searchParams.get('utm_source')).toBe('email');
});

test('moto analytics require analytics consent and use only the existing Google event channel', async ({
  page,
}) => {
  const helper = readFileSync(
    new URL('../../src/lib/admin-route.ts', import.meta.url),
    'utf8',
  ).replace('export function', 'function');
  const source = readFileSync(
    new URL('../../src/scripts/google-tag.ts', import.meta.url),
    'utf8',
  ).replace("import { isInternalAdminPath } from '../lib/admin-route';", helper);
  const script = ts
    .transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace(/export\s*\{\s*\};?/g, '');
  const consentCookie = (analytics: boolean) => ({
    name: 'bubu_cookie_consent',
    value: encodeURIComponent(
      JSON.stringify({ version: 1, necessary: true, analytics, marketing: !analytics }),
    ),
    domain: '127.0.0.1',
    path: '/',
  });
  await page.route(/googletagmanager\.com/, (route) =>
    route.fulfill({ contentType: 'application/javascript', body: '' }),
  );
  await page.context().addCookies([consentCookie(false)]);
  await page.goto('/motorky');
  await page.evaluate(() => {
    document.body.dataset.googleTagId = 'AW-123456';
  });
  await page.addScriptTag({ content: script });
  const send = () =>
    page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent('bubu:tracking', {
          detail: {
            name: 'moto_interest_submit',
            course: 'a2',
            branch: 'strizkov',
            email: 'never-send@example.invalid',
          },
        }),
      ),
    );
  await send();
  const sent = () =>
    page.evaluate(() =>
      (window.dataLayer ?? [])
        .filter(
          (entry) =>
            (entry as IArguments)[0] === 'event' &&
            (entry as IArguments)[1] === 'moto_interest_submit',
        )
        .map((entry) => (entry as IArguments)[2]),
    );
  expect(await sent()).toEqual([]);
  await page.context().addCookies([consentCookie(true)]);
  await page.evaluate(() =>
    document.dispatchEvent(
      new CustomEvent('bubu:cookie-consent-updated', {
        detail: { analytics: true, marketing: false },
      }),
    ),
  );
  await send();
  expect(await sent()).toEqual([{ course: 'A2', branch: 'strizkov' }]);
  expect(
    await page.evaluate(() =>
      (window.dataLayer ?? []).filter(
        (entry) => (entry as Record<string, unknown>).event === 'moto_interest_submit',
      ),
    ),
  ).toEqual([]);
});

test('only a successful interest submission emits one event without personal information', async ({
  page,
}) => {
  let submissions = 0;
  let fail = true;
  await page.route('https://www.google.com/recaptcha/api.js?*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.grecaptcha={ready:cb=>cb(),execute:()=>Promise.resolve("test-token")};',
    }),
  );
  await page.route('**/api/moto-interest', async (route) => {
    submissions++;
    const body = route.request().postDataJSON();
    expect(body.source).toBe('course');
    expect(body.course).toBe('a2');
    expect(body.package).toBe('moto-confidence');
    expect(body.notificationConsent).toBe(true);
    await route.fulfill({
      status: fail ? 503 : 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: !fail }),
    });
  });
  await page.goto('/motorky?skupina=a2&zdroj=course');
  await page.evaluate(() => {
    document.body.dataset.recaptchaSiteKey = 'test-key';
    const recorder = window as Window & { motoEvents?: Record<string, unknown>[] };
    recorder.motoEvents = [];
    window.addEventListener('bubu:tracking', (event) => {
      const detail = (event as CustomEvent).detail;
      if (detail.name === 'moto_interest_submit') recorder.motoEvents!.push(detail);
    });
  });
  const form = page.locator('#moto-interest-form');
  await form.locator('[name="firstName"]').fill('Test');
  await form.locator('[name="lastName"]').fill('Student');
  await form.locator('[name="email"]').fill('fixture@example.invalid');
  await form.locator('[name="phone"]').fill('777123456');
  await form.locator('[name="licenceStatus"][value="none"]').check();
  await form.locator('[name="notificationConsent"]').check();
  const submit = form.getByRole('button', { name: 'Mám zájem o moto kurz', exact: true });
  await submit.click();
  await expect(page.locator('#interest-status')).toContainText('Zájem se nepodařilo odeslat');
  expect(
    await page.evaluate(() => (window as Window & { motoEvents?: unknown[] }).motoEvents),
  ).toEqual([]);
  fail = false;
  await submit.click();
  await expect(page.locator('#interest-status')).toHaveText(
    'Děkujeme za tvůj zájem. Až budeme mít potvrzené informace o přihlašování, ozveme se ti na uvedený kontakt.',
  );
  await expect(submit).toBeDisabled();
  await form.dispatchEvent('submit');
  expect(submissions).toBe(2);
  expect(
    await page.evaluate(() => (window as Window & { motoEvents?: unknown[] }).motoEvents),
  ).toEqual([{ name: 'moto_interest_submit', course: 'a2', branch: 'strizkov' }]);
});

test('contextual links reach the evergreen hub and group details retain their own URLs', async ({
  page,
  request,
}) => {
  for (const path of [
    '/',
    '/kurzy',
    '/cenik',
    '/strizkov',
    '/jak-probiha-vyuka',
    '/blog/jak-vybrat-autoskolu-praha',
    '/kurzy/ridicak-skupina-am',
    '/kurzy/ridicak-skupina-a1',
    '/kurzy/ridicak-skupina-a2',
    '/kurzy/ridicak-skupina-a',
  ]) {
    await page.goto(path);
    expect(await page.locator('main a[href^="/motorky"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href^="/motorky-2027"]').count()).toBe(0);
  }
  await page.goto('/motorky');
  const targets = await page
    .locator('main a[href^="/"]')
    .evaluateAll((anchors) => [
      ...new Set(anchors.map((anchor) => anchor.getAttribute('href')!.split('?')[0]!)),
    ]);
  for (const target of targets) expect((await request.get(target)).status()).toBe(200);
});
