import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminView, adminSections } from '../../src/lib/admin-sections';
test('each admin section is addressable and overrides unrelated filter state', () => {
  const ids = adminSections.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids)
    assert.equal(
      adminView(
        new URLSearchParams({
          view: id,
          appointmentDate: '2026-12-17',
          q: 'Eva',
          scheduleBranch: 'strizkov',
        }),
      ),
      id,
    );
});
test('existing bookmarks and action redirects still select their section', () => {
  for (const [query, id] of Object.entries({
    '': 'overview',
    'view=unknown': 'overview',
    'schoolGroups=1': 'groups',
    'christmasVouchers=1&from=2026-12-01': 'vouchers',
    'period=this-month': 'orders',
    'q=Eva': 'orders',
    'status=no_show': 'orders',
    'appointmentMonth=2026-12&from=2026-12-01': 'calendar',
    'reportResult=sent&appointmentDate=2026-12-17': 'schedule',
    'scheduleResult=close_day': 'schedule',
    'appointmentDate=2026-12-17&actionResult=rescheduled': 'calendar',
  }))
    assert.equal(adminView(new URLSearchParams(query)), id, query);
});
