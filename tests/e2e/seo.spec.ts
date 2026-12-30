import { test, expect, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { publicRoutes } from '../../src/lib/routes';

const origin = 'https://www.autoskolabubu.cz';
const articles = readdirSync('src/content/articles')
  .filter((f) => /\.(md|astro)$/.test(f))
  .map((f) => '/blog/' + f.replace(/\.(md|astro)$/, ''));
const graph = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .first()
    .evaluate((el) => JSON.parse(el.textContent!)['@graph'] as Record<string, any>[]);
const names = { strizkov: 'Střížkov', kladno: 'Kladno', statenice: 'Statenice' };
const credits =
  'Když vám během kurzu dojdou kredity na cvičné eTesty, na požádání vám je zdarma doplníme.';
const frequency =
  'Naším cílem je, abyste jezdili alespoň jednou týdně, ideálně dvakrát. Konkrétní termíny jízd v Autoškole BuBu vždy určuje přidělený instruktor. Podle jeho kapacity se může počet jízd v jednotlivých týdnech lišit. Když má instruktor volno, můžete v rámci kurzu jezdit častěji bez příplatku za vyšší frekvenci.';

test('sitemap, metadata, internal destinations and all articles without JavaScript', async ({
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(120000);
  const page = await browser.newPage({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const locs = async (path: string) =>
    [...(await (await request.get(path)).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]!);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  const files = await locs('/sitemap-index.xml');
  expect(files).toEqual([origin + '/sitemap-0.xml']);
  const urls = await locs('/sitemap-0.xml');
  expect(articles).toHaveLength(13);
  expect(urls.sort()).toEqual([...publicRoutes, ...articles].map((p) => origin + p).sort());
  const links = new Set<string>();
  const titles = new Set<string>(),
    descriptions = new Set<string>();
  for (const url of urls) {
    const path = new URL(url).pathname;
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', /^cs/);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', url);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toBeVisible();
    const title = await page.title(),
      desc = await page.locator('meta[name=description]').getAttribute('content');
    expect(title && !titles.has(title), path + title).toBeTruthy();
    expect(desc && !descriptions.has(desc), path + desc).toBeTruthy();
    titles.add(title);
    descriptions.add(desc!);
    const nodes = await graph(page);
    expect(nodes.find((n) => n['@type'] === 'WebPage')?.url).toBe(url);
    const image = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(image).toContain(origin);
    links.add(new URL(image!).pathname);
    for (const href of await page
      .locator('a[href],img[src]')
      .evaluateAll((els) =>
        els.map((e) => e.getAttribute('href') || e.getAttribute('src') || ''),
      )) {
      const target = new URL(href, url);
      if (target.origin === origin && !target.pathname.startsWith('/sprava'))
        links.add(target.pathname);
    }
    if (path != '/kladno')
      expect(await page.content()).not.toMatch(/Havířská 1141|Cyrila Boudy 2954/);
    if (articles.includes(path)) {
      const post = nodes.find((n) => n['@type'] === 'BlogPosting')!;
      expect(post.image).toBe(image);
      expect(post.mainEntityOfPage).toBe(url);
      expect(post.author['@type']).toBe(
        post.author.name === 'Autoškola BuBu' ? 'Organization' : 'Person',
      );
      expect(post.publisher['@id']).toBe(origin + '/#organization');
      expect(Date.parse(post.dateModified)).toBeGreaterThanOrEqual(Date.parse(post.datePublished));
      expect(nodes.find((n) => n['@type'] === 'BreadcrumbList')?.itemListElement.at(-1).item).toBe(
        url,
      );
      await expect(page.locator('h1')).toHaveText(post.headline);
      await expect(page.locator('.article-cover img')).toHaveJSProperty('complete', true);
      for (const h of await page.locator('.article-body h2,.article-body h3').allTextContents())
        expect(h.trim().length).toBeGreaterThan(3);
      if (path.includes('teoretickou')) {
        await expect(page.locator('.article-body')).toContainText(
          'jedna otázka ze zdravotnické přípravy za jeden bod',
        );
        await expect(page.locator('.article-body')).toContainText('za čtyři body');
      }
      if (path.includes('kolik-stoji'))
        for (const amount of ['25 900', '1 000', '700', '27 600', '28 800'])
          await expect(page.locator('.article-body')).toContainText(amount + ' Kč');
    }
    if (path === '/cenik') {
      for (const [branch, amount] of Object.entries({
        strizkov: '25 900 Kč',
        kladno: '20 000 Kč',
        statenice: '25 900 Kč',
      })) {
        const panel = page.locator('[data-panel="' + branch + '-auto"]');
        await expect(panel).toBeVisible();
        await expect(panel.locator('.fallback')).toContainText(names[branch as keyof typeof names]);
        await expect(panel.locator('strong').first()).toHaveText(amount);
      }
    }
    expect
      .soft(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path)
      .toBe(true);
  }
  for (const link of links) {
    const r = await request.get(link, { maxRedirects: 0 });
    expect.soft(r.status(), link).toBe(200);
    if (/\.(png|webp|svg|jpe?g)$/.test(link))
      expect.soft(r.headers()['content-type'], link).toContain('image/');
    await r.dispose();
  }
  await page.close();
});

test('legacy paths, Czech characters, ended campaign and missing URL', async ({
  request,
  baseURL,
}) => {
  const redirects: Record<string, string> = JSON.parse(readFileSync('src/redirects.json', 'utf8'));
  redirects['/motorky-2027?skupina=a'] = '/motorky?skupina=a';
  for (const [from, to] of Object.entries(redirects)) {
    const r = await request.get(encodeURI(from), { maxRedirects: 0 });
    expect.soft([301, 308], from).toContain(r.status());
    expect
      .soft(new URL(r.headers().location ?? '/', baseURL).href, from)
      .toBe(new URL(to, baseURL).href);
    expect.soft((await request.get(to, { maxRedirects: 0 })).status(), to).toBe(200);
  }
  expect((await request.get('/nenalezena-testovaci-stranka')).status()).toBe(404);
  expect(await (await request.get('/black-friday')).text()).toContain('Black Friday skončil');
  const result = await request.post('/api/campaign-requests', {
    headers: { Origin: baseURL! },
    data: {
      campaignId: 'black-friday',
      contact: { firstName: 'Test', email: 'test@example.invalid', phone: '777000000' },
      termsAccepted: true,
    },
  });
  expect(result.status()).toBe(410);
});

test('office hours, contacts and branch-specific first drives', async ({ page }) => {
  for (const [branch, name] of Object.entries(names)) {
    await page.goto('/' + branch);
    const local = (await graph(page)).find(
      (n) => n['@id'] === origin + '/' + branch + '#localbusiness',
    )!;
    expect(local.email).toBe('info@autoskolabubu.cz');
    await expect(page.locator('a[href="mailto:info@autoskolabubu.cz"]').first()).toBeVisible();
    if (branch === 'kladno') {
      expect(local.address).toBeUndefined();
      expect(local.openingHoursSpecification).toBeUndefined();
      await expect(page.locator('main')).toContainText('Místo výuky se řídí potvrzeným termínem');
    } else {
      expect(local.address['@type']).toBe('PostalAddress');
      expect(local.openingHoursSpecification).toMatchObject(
        branch === 'strizkov'
          ? { opens: '15:00', closes: '18:00', dayOfWeek: ['Monday', 'Thursday'] }
          : { opens: '15:45', closes: '18:30', dayOfWeek: ['Wednesday'] },
      );
      await expect(page.locator('main')).toContainText(
        branch === 'strizkov' ? '15:00–18:00' : '15:45–18:30',
      );
    }
    await page.goto('/kontakt');
    const card = page.locator('article').filter({ hasText: name }).first();
    await expect(card.locator('a[href="mailto:info@autoskolabubu.cz"]').first()).toBeVisible();
  }
  await page.goto('/jak-probiha-vyuka');
  for (const text of [
    credits,
    frequency,
    'úspěšném interním testu ve III. bloku',
    'po I. bloku bez interního testu',
    'na cvičišti až s přiděleným instruktorem',
  ])
    await expect(page.locator('main')).toContainText(text);
  await expect(page.locator('main')).not.toContainText(
    /100 kreditů|bez omezení počtu pokusů|neomezeně procvičovat/,
  );
});

async function fillContact(page: Page) {
  const d = page.locator('#order-dialog');
  await d.locator('#order-next').click();
  for (const [key, value] of Object.entries({
    firstName: 'Test',
    lastName: 'Student',
    phone: '777123456',
    email: 'test@example.invalid',
  }))
    await d.locator('[name="' + key + '"]').fill(value);
  await d.locator('#order-next').click();
}

for (const [branch, name] of Object.entries(names)) {
  test('B and L17 from card to summary in ' + branch, async ({ page }) => {
    test.setTimeout(60000);
    const price = branch === 'kladno' ? '20 000 Kč' : '25 900 Kč';
    await page.setViewportSize({ width: branch === 'strizkov' ? 1280 : 390, height: 900 });
    await page.goto('/');
    await page.locator('[data-cookie-reject]').first().click();
    for (const course of ['b', 'l17']) {
      const card = page
        .locator('.course-card')
        .filter({ has: page.locator('[data-course="' + course + '"]') });
      const line = card.locator('.location-price').filter({ hasText: name });
      await expect(line).toContainText(price);
      await expect(line).toContainText(
        course === 'l17' && branch === 'strizkov' ? 'manuál / automat' : 'manuál',
      );
      await card.locator('[data-order]').click();
      await expect(page.locator('#order-dialog [name=branch]')).toHaveValue('');
      await page.locator('#order-dialog [name=branch]').selectOption(branch);
      await expect(page.locator('#quote-amount')).toHaveText(price);
      await page.goto('/');
    }
    for (const [id, slug] of Object.entries({
      b: 'ridicak-skupina-b',
      'b-automat': 'ridicak-skupina-b-automat',
      l17: 'l17',
    })) {
      await page.goto('/kurzy/' + slug);
      const offers = (await graph(page)).find((n) => n['@type'] === 'Course')!.offers;
      expect(offers).toHaveLength(id === 'b' ? 3 : id === 'l17' ? 4 : 1);
      await expect(page.locator('main')).toContainText(credits);
      await expect(page.locator('main')).not.toContainText(/100 kreditů|Další test stojí/);
      const section = page.locator('#cena-' + branch);
      if (id === 'b-automat' && branch !== 'strizkov') {
        await expect(section).toHaveCount(0);
        expect(offers.some((o: any) => o.areaServed === name)).toBe(false);
        continue;
      }
      await expect(section).toContainText(price);
      for (const transmission of id === 'l17' && branch === 'strizkov'
        ? ['manual', 'automatic']
        : [id === 'b-automat' ? 'automatic' : 'manual']) {
        const label = transmission === 'manual' ? 'manuál' : 'automat';
        await expect(section).toContainText(label);
        const offer = offers.find((o: any) => o.areaServed === name && o.name.endsWith(label));
        expect(offer).toMatchObject({
          price: branch === 'kladno' ? 20000 : 25900,
          priceCurrency: 'CZK',
        });
        expect(offer.availability).toBeUndefined();
        await page.goto('/cenik?branch=' + branch + '&category=auto');
        const panel = page.locator('[data-panel="' + branch + '-auto"]');
        await expect(panel).toBeVisible();
        const selector = '[data-course="' + id + '"][data-transmission="' + transmission + '"]';
        const cta = panel.locator(selector);
        const card = panel.locator('article').filter({ has: page.locator(selector) });
        await expect(card.locator('strong')).toHaveText(price);
        await expect(cta).toHaveAttribute('data-branch', branch);
        await cta.click();
        await expect(page.locator('#order-dialog [name=course]')).toHaveValue(id);
        await expect(page.locator('#quote-amount')).toHaveText(price);
        await fillContact(page);
        for (const text of [name, price, label])
          await expect(page.locator('#order-summary')).toContainText(text);
        await expect(
          page.getByRole('group', {
            name: branch === 'kladno' ? 'Potvrzení online' : 'Osobní zápis',
          }),
        ).toBeVisible();
        await page.goto('/kurzy/' + slug);
      }
    }
  });
}

test('direct price filters, history, reset and branch switch inside application', async ({
  page,
}) => {
  await page.goto('/cenik?branch=kladno&category=auto');
  const active = page.locator('[data-panel]:visible');
  await expect(active).toHaveAttribute('data-panel', 'kladno-auto');
  await page.reload();
  await expect(active.locator('strong')).toHaveText('20 000 Kč');
  await expect(active.locator('[data-transmission=automatic]')).toHaveCount(0);
  await page.locator('[data-place=strizkov]').click();
  await expect(active.locator('[data-course=b-automat]')).toBeEnabled();
  await page.goBack();
  await expect(active.locator('strong')).toHaveText('20 000 Kč');
  await page.goForward();
  await expect(active.locator('strong').first()).toHaveText('25 900 Kč');
  await page.goto('/cenik?branch=kladno&category=moto');
  await expect(active).toHaveAttribute('data-panel', 'kladno-auto');
  await expect(page.locator('[data-kind=moto]')).toBeHidden();
  await page.goto('/cenik?branch=bad&category=bad');
  await expect(active).toHaveAttribute('data-panel', 'strizkov-auto');
  await page.goto('/kladno');
  await page.locator('.page-hero [data-order]').first().click();
  const d = page.locator('#order-dialog');
  for (const branch of ['strizkov', 'kladno', 'statenice', 'kladno']) {
    await d.locator('[name=branch]').selectOption(branch);
    await expect(d.locator('#quote-amount')).toHaveText(
      branch === 'kladno' ? '20 000 Kč' : '25 900 Kč',
    );
    await fillContact(page);
    await expect(d.locator('#booking-calendar')).toBeVisible({ visible: branch !== 'kladno' });
    await expect(d.locator('#order-final-legend')).toHaveText(
      branch === 'kladno' ? 'Potvrzení online' : 'Osobní zápis',
    );
    if (branch === 'kladno')
      await expect(d.locator('#order-summary')).not.toContainText(
        /Osobní zápis|Statenice|Střížkov/i,
      );
    await d.locator('#order-back').click();
    await d.locator('#order-back').click();
  }
});

test('one accepted server response, no personal data, no repeat on receipt reload', async ({
  page,
}) => {
  await page.route(/https:\/\//, (r) => r.abort());
  await page.goto('/kladno');
  test.skip(
    !(await page.locator('body').getAttribute('data-google-tag-id')),
    'Requires local tag fixture',
  );
  await page.locator('[data-cookie-accept]').click();
  const id = '22222222-2222-4222-8222-222222222222';
  const collected: unknown[] = [];
  await page.exposeFunction('captureLead', (args: unknown) => collected.push(args));
  await page.evaluate(() => {
    const layer = window.dataLayer!;
    const original = layer.push.bind(layer);
    layer.push = (...items) => {
      for (const item of items)
        if ((item as IArguments)[1] === 'generate_lead')
          (window as any).captureLead((item as IArguments)[2]);
      return original(...items);
    };
  });
  await page.route('**/api/orders', (route) =>
    route.fulfill({
      json: {
        ok: true,
        orderId: id,
        publicCode: 'BUBU-12345678',
        thankYouUrl: '/dekujeme?kod=BUBU-12345678',
      },
    }),
  );
  await page.locator('.page-hero [data-order]').first().click();
  await fillContact(page);
  await page.locator('#order-submit').click();
  expect(collected).toEqual([]);
  await page.locator('#order-dialog [name=terms]').check();
  await page.locator('#order-submit').click();
  await page.waitForURL(/dekujeme|overeni-objednavky/);
  await page.reload();
  expect(collected).toEqual([{ branch: 'kladno', course: 'B', application_id: id }]);
  await expect(
    page.locator('script[src*="googletagmanager"],script[src*="clarity.ms"]'),
  ).toHaveCount(0);
});

test('mobile review scrolling, article navigation and contrast', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    '/',
    '/blog/jak-probiha-autoskola-skupiny-b',
    '/o-nas',
    '/zimni-kurzy-praha-8',
  ]) {
    await page.goto(path);
    const result = await new AxeBuilder({ page })
      .withRules(['scrollable-region-focusable', 'target-size', 'color-contrast'])
      .analyze();
    expect(result.violations, path).toEqual([]);
  }
});
