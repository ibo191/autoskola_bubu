import test from 'node:test';
import assert from 'node:assert/strict';
import { robotsMeta, robotsText } from '../../src/lib/indexing';
import { quote } from '../../src/lib/pricing/quote';
import { categoryBEnrollmentGuide } from '../../src/lib/server/email/enrollment-guide';

test('preview never inherits public crawling and private pages stay excluded', () => {
  for (const env of [
    { APP_ENV: 'local' },
    { APP_ENV: 'preview' },
    { VERCEL: '1', VERCEL_ENV: 'preview', APP_ENV: 'production' },
  ]) {
    assert.match(robotsText(env), /Disallow: \/\n/);
    assert.equal(robotsMeta(env), 'noindex, nofollow');
  }
  for (const env of [{ APP_ENV: 'production' }, { VERCEL: '1', VERCEL_ENV: 'production' }]) {
    assert.equal(
      robotsText(env),
      'User-agent: *\nAllow: /\nSitemap: https://www.autoskolabubu.cz/sitemap-index.xml\n',
    );
    assert.equal(robotsMeta(env), 'index, follow');
    assert.equal(robotsMeta(env, true), 'noindex, nofollow');
  }
});

for (const [branch, amount] of Object.entries({
  strizkov: 25900,
  kladno: 22500,
  statenice: 25900,
})) {
  test(branch + ' price and transmission constraints', () => {
    for (const course of ['b', 'b-automat', 'l17']) {
      for (const transmission of ['manual', 'automatic']) {
        const result = quote({ branch, course, transmission });
        const expected =
          transmission === 'manual'
            ? course !== 'b-automat'
            : course !== 'b' && branch === 'strizkov';
        assert.equal(result.ok, expected, course + transmission);
        if (result.ok)
          assert.deepEqual(
            [result.amount, result.schoolFee, result.authorityFee],
            [amount, 1250, 700],
          );
        else assert.equal(result.code, 'UNAVAILABLE');
      }
    }
    const guide = categoryBEnrollmentGuide('https://example.invalid', amount, branch);
    for (const text of [guide.html, guide.text]) {
      assert.match(text, /na požádání vám je zdarma doplníme/);
      assert.match(text, /1–2× týdně/);
      if (branch === 'strizkov') assert.match(text, /po úspěšném interním testu ve III. bloku/);
      else {
        assert.match(text, /po I. bloku/);
        assert.doesNotMatch(text, /připouštěcí|interní test/i);
      }
    }
  });
}
