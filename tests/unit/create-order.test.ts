import { test } from 'node:test';
import assert from 'node:assert/strict';
import type {
  BookingRepository,
  OrderWithoutAppointmentInput,
  ProvisionalInput,
} from '../../src/lib/booking/repository';
import { CreateOrderService, type OrderLegalSettings } from '../../src/lib/booking/create-order';
import { LocalCaptcha, LocalEmail } from '../../src/lib/integrations/local';
import { LocalRateLimiter, requestFingerprint } from '../../src/lib/security/rate-limit';
import { priceSource } from '../../src/lib/catalog';

const env = { APP_ENV: 'local' };
const now = new Date('2026-08-31T10:00:00Z');
const legal: OrderLegalSettings = {
  approved: true,
  terms: { version: 'LOCAL-TEST-ONLY-v1', wording: 'Fiktivní testovací souhlas.' },
  marketing: { version: 'LOCAL-TEST-ONLY-v1', wording: 'Fiktivní testovací marketing.' },
};
const baseBody = {
  slotId: '11111111-1111-4111-8111-111111111111',
  contact: {
    firstName: 'Fiktivní',
    lastName: 'Test',
    email: 'fixture@example.invalid',
    phone: '+420000000000',
  },
  selection: { course: 'b', branch: 'strizkov', transmission: 'manual' },
  captchaToken: 'replaced-in-test-000000',
  priceVersion: priceSource.version,
  termsAccepted: true,
  privacyAccepted: true,
  marketingAccepted: false,
} as const;

class FakeRepository implements BookingRepository {
  calls: ProvisionalInput[] = [];
  attributionCalls: { orderId: string; gclid?: string }[] = [];
  kladnoCalls: OrderWithoutAppointmentInput[] = [];
  shouldFail = false;
  async storeAttribution(orderId: string, attribution: { gclid?: string }) {
    this.attributionCalls.push({ orderId, gclid: attribution.gclid });
  }
  async listAvailableSlots() {
    return [];
  }
  async createProvisional(input: ProvisionalInput) {
    if (this.shouldFail) throw new Error('synthetic failure');
    this.calls.push(input);
    return {
      orderId: '22222222-2222-4222-8222-222222222222',
      publicCode: 'BUBU-TEST1234',
      appointmentId: '33333333-3333-4333-8333-333333333333',
      expiresAt: '2026-08-31T10:15:00.000Z',
      startsAt: '2026-08-31T10:00:00.000Z',
      endsAt: '2026-08-31T10:10:00.000Z',
    };
  }
  async createWithoutAppointment(input: OrderWithoutAppointmentInput) {
    if (this.shouldFail) throw new Error('synthetic failure');
    this.kladnoCalls.push(input);
    return {
      orderId: '22222222-2222-4222-8222-222222222222',
      publicCode: 'BUBU-KLADNO1',
      appointmentId: null,
      expiresAt: null,
      startsAt: null,
      endsAt: null,
    };
  }
  async verifyEmail() {
    return { ok: false };
  }
  async getPublicOrder() {
    return null;
  }
  async rescheduleAppointment() {
    return { ok: false as const };
  }
  async cancelAppointment() {
    return { ok: false };
  }
  async adminSummary() {
    return { ordersTotal: 0, ordersConfirmed: 0, appointmentsTotal: 0, byCourse: [], byDay: [] };
  }
}

function fixture(
  overrides: Partial<{
    legal: OrderLegalSettings;
    validateGroupMember: (token: string) => Promise<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      courseType: 'school' | 'isp';
    } | null>;
  }> = {},
) {
  const repository = new FakeRepository();
  const captcha = new LocalCaptcha(env);
  const email = new LocalEmail(env);
  const rateLimiter = new LocalRateLimiter();
  const service = new CreateOrderService({
    repository,
    captcha,
    email,
    rateLimiter,
    legal: overrides.legal ?? legal,
    origin: 'http://127.0.0.1:4321',
    notificationEmail: 'orders@example.invalid',
    validateGroupMember: overrides.validateGroupMember,
  });
  const execute = (body: unknown = baseBody, at = now) =>
    service.execute({ body, hostname: '127.0.0.1', clientFingerprint: 'hashed-client', now: at });
  return { repository, captcha, email, rateLimiter, service, execute };
}

test('direct motorcycle orders stay blocked after December and in the 2027 season', async () => {
  for (const date of ['2026-12-04T10:00:00Z', '2027-03-01T10:00:00Z']) {
    const at = new Date(date);
    for (const course of ['am', 'a1', 'a2', 'a']) {
      const f = fixture();
      const result = await f.execute(
        {
          ...baseBody,
          selection: { course, branch: 'strizkov', package: 'moto-confidence' },
          captchaToken: f.captcha.issue('order', at),
        },
        at,
      );
      assert.deepEqual(result, { ok: false, code: 'SELECTION_UNAVAILABLE' });
      assert.equal(f.repository.calls.length, 0);
      assert.equal(f.repository.kladnoCalls.length, 0);
      assert.equal(f.email.messages.size, 0);
    }
  }
});

test('school price cannot be ordered without a confirmed matching invitation', async () => {
  const body = {
    ...baseBody,
    selection: {
      ...baseBody.selection,
      partnerSchool: 'gymnazium_manna',
      schoolCourseType: 'school',
    },
    priceVersion: `${priceSource.version}-manna-school`,
  };
  const noToken = fixture();
  assert.deepEqual(
    await noToken.execute({ ...body, captchaToken: noToken.captcha.issue('order', now) }),
    { ok: false, code: 'INVALID_REQUEST' },
  );
  assert.equal(noToken.repository.calls.length, 0);
  const withToken = fixture({
    validateGroupMember: async (token) =>
      token === 'signed-test-token-0001'
        ? {
            id: '44444444-4444-4444-8444-444444444444',
            firstName: 'Fiktivní',
            lastName: 'Test',
            email: 'fixture@example.invalid',
            courseType: 'school',
          }
        : null,
  });
  const result = await withToken.execute({
    ...body,
    groupToken: 'signed-test-token-0001',
    captchaToken: withToken.captcha.issue('order', now),
  });
  assert.equal(result.ok, true);
  assert.equal(
    withToken.repository.calls[0]?.groupMemberId,
    '44444444-4444-4444-8444-444444444444',
  );
  assert.equal(withToken.repository.calls[0]?.price.amount, 30500);
});

test('order workflow fails closed while legal texts are not approved', async () => {
  const f = fixture({ legal: { ...legal, approved: false } });
  assert.deepEqual(await f.execute(), { ok: false, code: 'ORDERS_DISABLED' });
  assert.equal(f.repository.calls.length, 0);
});

test('advertising click is stored only with separate cookie consent', async () => {
  const attribution = {
    gclid: 'test-click',
    utm: { utm_source: 'google' },
    landingPage: 'http://127.0.0.1:4321/kladno',
    firstClickAt: now.toISOString(),
    consentAt: now.toISOString(),
  };
  const denied = fixture();
  await denied.service.execute({
    body: { ...baseBody, attribution, captchaToken: denied.captcha.issue('order', now) },
    hostname: '127.0.0.1',
    clientFingerprint: 'denied',
    now,
    advertisingConsent: false,
  });
  assert.equal(denied.repository.attributionCalls.length, 0);
  const accepted = fixture();
  await accepted.service.execute({
    body: { ...baseBody, attribution, captchaToken: accepted.captcha.issue('order', now) },
    hostname: '127.0.0.1',
    clientFingerprint: 'accepted',
    now,
    advertisingConsent: true,
  });
  assert.deepEqual(accepted.repository.attributionCalls, [
    { orderId: '22222222-2222-4222-8222-222222222222', gclid: 'test-click' },
  ]);
});

test('Refresher order stores quantity and sends relevant instructions and price', async () => {
  const f = fixture();
  const result = await f.execute({
    ...baseBody,
    captchaToken: f.captcha.issue('order', now),
    selection: {
      course: 'kondicni',
      branch: 'strizkov',
      transmission: 'automatic',
      drivingBlocks: 2,
    },
  });
  assert.ok(result.ok);
  assert.equal(f.repository.calls[0]?.selection.drivingBlocks, 2);
  assert.equal(f.repository.calls[0]?.price.amount, 3200);
  for (const message of f.email.messages.values()) {
    assert.match(message.text, /automat.*2 × 90 minut/);
  }
  const customer = [...f.email.messages.values()].find(
    (item) => item.to === baseBody.contact.email,
  )!;
  assert.equal(customer.attachments, undefined);
  assert.doesNotMatch(customer.text, /zdravotní posudek|Vyplňte přihlášku/i);
  assert.match(customer.text, /platný řidičský průkaz/);
});

test('order workflow recalculates price, stores a hash, then sends customer and internal order messages', async () => {
  const f = fixture();
  const captchaToken = f.captcha.issue('order', now);
  const result = await f.execute({
    ...baseBody,
    note: 'Prosím o zápis po 16. hodině.',
    captchaToken,
  });
  assert.equal(result.ok, true);
  assert.equal(f.repository.calls.length, 1);
  assert.equal(f.repository.calls[0]?.price.amount, 25900);
  assert.match(f.repository.calls[0]?.verificationHash ?? '', /^[a-f0-9]{64}$/);
  assert.equal(f.repository.calls[0]?.terms.accepted, true);
  assert.equal(f.repository.calls[0]?.marketing.accepted, false);
  assert.equal(f.email.messages.size, 2);
  const customer = [...f.email.messages.values()].find(
    (item) => item.to === 'fixture@example.invalid',
  );
  const internal = [...f.email.messages.values()].find(
    (item) => item.to === 'orders@example.invalid',
  );
  assert.ok(customer);
  assert.ok(internal);
  assert.equal(internal.replyTo, 'fixture@example.invalid');
  assert.match(customer.text, /Prosím o zápis po 16\. hodině\./);
  assert.match(internal.text, /Prosím o zápis po 16\. hodině\./);
  const message = customer;
  assert.match(message?.text ?? '', /BUBU-TEST1234/);
  assert.match(message?.text ?? '', /\/dekujeme\?kod=BUBU-TEST1234/);
  assert.match(message?.text ?? '', /\/spravovat-termin\?kod=BUBU-TEST1234/);
  assert.doesNotMatch(
    message?.text ?? '',
    new RegExp(f.repository.calls[0]?.verificationHash ?? 'x'),
  );
});

test('winter campaign is identified only in the internal order message', async () => {
  const f = fixture();
  const result = await f.execute({
    ...baseBody,
    campaign: 'zimni-kampan',
    captchaToken: f.captcha.issue('order', now),
  });
  assert.equal(result.ok, true);
  const customer = [...f.email.messages.values()].find(
    (item) => item.to === 'fixture@example.invalid',
  );
  const internal = [...f.email.messages.values()].find(
    (item) => item.to === 'orders@example.invalid',
  );
  assert.ok(customer);
  assert.ok(internal);
  assert.doesNotMatch(customer.text, /Zimní kampaň/);
  assert.match(internal.text, /Zdroj: Zimní kampaň/);
});

test('client price fields and stale price versions are rejected', async () => {
  const f = fixture();
  let token = f.captcha.issue('order', now);
  assert.deepEqual(await f.execute({ ...baseBody, captchaToken: token, amount: 1 }), {
    ok: false,
    code: 'INVALID_REQUEST',
  });
  token = f.captcha.issue('order', now);
  assert.deepEqual(await f.execute({ ...baseBody, captchaToken: token, priceVersion: 'old' }), {
    ok: false,
    code: 'QUOTE_CHANGED',
  });
  assert.equal(f.repository.calls.length, 0);
});

test('Kladno stores a complete order without a booking slot and continues by email', async () => {
  const f = fixture();
  const captchaToken = f.captcha.issue('order', now);
  const result = await f.execute({
    ...baseBody,
    slotId: undefined,
    captchaToken,
    selection: { course: 'b', branch: 'kladno', transmission: 'manual' },
  });
  assert.equal(result.ok, true);
  assert.equal(f.repository.calls.length, 0);
  assert.equal(f.repository.kladnoCalls.length, 1);
  assert.equal(result.ok && result.appointmentId, null);
  const internal = [...f.email.messages.values()].find(
    (item) => item.to === 'orders@example.invalid',
  );
  assert.match(internal?.text ?? '', /Dokumenty a další postup vyřiďte e-mailem/i);
  assert.doesNotMatch(internal?.text ?? '', /termín zápisu/i);
});

test('invalid contact, honeypot and failed captcha never reach storage', async () => {
  const f = fixture();
  assert.equal(
    (await f.execute({ ...baseBody, contact: { ...baseBody.contact, website: 'bot' } })).ok,
    false,
  );
  assert.deepEqual(
    await f.execute({
      ...baseBody,
      note: 'x'.repeat(1001),
      captchaToken: f.captcha.issue('order', now),
    }),
    { ok: false, code: 'INVALID_REQUEST' },
  );
  assert.deepEqual(await f.execute(), { ok: false, code: 'CAPTCHA_FAILED' });
  assert.equal(f.repository.calls.length, 0);
});

test('order accepts Czech mobile autofill and normalizes contact before storage', async () => {
  const f = fixture();
  const result = await f.execute({
    ...baseBody,
    contact: {
      ...baseBody.contact,
      email: '  FIXTURE@example.invalid  ',
      phone: '725 717 755',
    },
    captchaToken: f.captcha.issue('order', now),
  });
  assert.equal(result.ok, true);
  assert.equal(f.repository.calls[0]?.contact.phone, '+420725717755');
  assert.equal(f.repository.calls[0]?.contact.email, 'fixture@example.invalid');
});

test('storage failure sends no verification message', async () => {
  const f = fixture();
  f.repository.shouldFail = true;
  const captchaToken = f.captcha.issue('order', now);
  assert.deepEqual(await f.execute({ ...baseBody, captchaToken }), {
    ok: false,
    code: 'STORAGE_FAILED',
  });
  assert.equal(f.email.messages.size, 0);
});

test('sixth order attempt in ten minutes is rate limited', async () => {
  const f = fixture();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await f.execute({ ...baseBody, captchaToken: f.captcha.issue('order', now) });
  }
  assert.deepEqual(await f.execute({ ...baseBody, captchaToken: f.captcha.issue('order', now) }), {
    ok: false,
    code: 'RATE_LIMITED',
    retryAfterSeconds: 600,
  });
});

test('request fingerprints use a keyed hash and never expose the identifier', () => {
  const identifier = '192.0.2.10';
  const fingerprint = requestFingerprint(identifier, 'local-test-secret-with-at-least-32-chars');
  assert.match(fingerprint, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(fingerprint, new RegExp(identifier.replaceAll('.', '\\.')));
  assert.throws(() => requestFingerprint(identifier, 'short'));
});
