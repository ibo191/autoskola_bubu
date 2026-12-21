import { z } from 'zod';
import { readConfig } from '../config';
import { cancellationReasonCodes, type CancellationReason } from '../booking/cancellation-reasons';
import type {
  AdminSummary,
  AvailableSlot,
  BookingRepository,
  ProvisionalInput,
  AdAttribution,
  OrderWithoutAppointmentInput,
  PublicOrderOverview,
} from '../booking/repository';
import type { RateLimiter } from '../security/rate-limit';

const createdSchema = z.object({
  orderId: z.uuid(),
  publicCode: z.string().min(6),
  appointmentId: z.uuid(),
  expiresAt: z.iso.datetime({ offset: true }),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
});
const createdWithoutAppointmentSchema = z.object({
  orderId: z.uuid(),
  publicCode: z.string().min(6),
  appointmentId: z.null(),
  expiresAt: z.null(),
  startsAt: z.null(),
  endsAt: z.null(),
});
const slotSchema = z.object({
  id: z.uuid(),
  branch: z.string(),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
  remaining: z.number().int().positive(),
});
const publicOrderSchema = z
  .object({
    orderId: z.uuid(),
    publicCode: z.string(),
    status: z.string(),
    canRebookCancelled: z.boolean().optional(),
    contact: z.object({
      firstName: z.string(),
      lastName: z.string(),
      email: z.string(),
      phone: z.string(),
    }),
    selection: z.unknown(),
    price: z.unknown(),
    addons: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        quantity: z.number().int(),
        unitPrice: z.number().int(),
        total: z.number().int(),
      }),
    ),
    appointment: z
      .object({
        id: z.uuid(),
        branch: z.string(),
        status: z.string(),
        revision: z.number().int().positive().optional(),
        startsAt: z.iso.datetime({ offset: true }),
        endsAt: z.iso.datetime({ offset: true }),
      })
      .nullable(),
    createdAt: z.iso.datetime({ offset: true }),
  })
  .nullable();
const adminSummarySchema = z.object({
  ordersTotal: z.number().int().nonnegative(),
  ordersConfirmed: z.number().int().nonnegative(),
  appointmentsTotal: z.number().int().nonnegative(),
  revenueCzk: z.number().int().nonnegative().optional(),
  byCourse: z.array(z.object({ course: z.string(), count: z.number().int().nonnegative() })),
  byDay: z.array(z.object({ date: z.string(), count: z.number().int().nonnegative() })),
});
const adminUserSchema = z.object({ email: z.string(), name: z.string() });
const adminLoginSchema = z.union([
  z.object({
    ok: z.literal(true),
    token: z.string().min(32),
    expiresAt: z.iso.datetime({ offset: true }),
    user: adminUserSchema,
  }),
  z.object({ ok: z.literal(false) }),
]);
const adminSessionSchema = z.union([
  z.object({ ok: z.literal(true), user: adminUserSchema }),
  z.object({ ok: z.literal(false) }),
]);
const adminOrderSchema = z.object({
  orderId: z.uuid(),
  publicCode: z.string(),
  createdAt: z.iso.datetime({ offset: true }),
  status: z.string(),
  branch: z.string(),
  course: z.string(),
  package: z.string(),
  totalCzk: z.number().int(),
  conversionConfirmedAt: z.iso.datetime({ offset: true }).nullable(),
  conversionValueCzk: z.number().int().positive().nullable(),
  contact: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string(),
    phone: z.string(),
  }),
  selection: z.unknown(),
  price: z.unknown(),
  addons: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      quantity: z.number().int(),
      unitPrice: z.number().int(),
      total: z.number().int(),
    }),
  ),
  appointment: z
    .object({
      id: z.uuid(),
      branch: z.string(),
      status: z.string(),
      startsAt: z.iso.datetime({ offset: true }),
      endsAt: z.iso.datetime({ offset: true }),
    })
    .nullable(),
});
const adminAppointmentSchema = z.object({
  appointmentId: z.uuid(),
  orderId: z.uuid(),
  status: z.string(),
  branch: z.string(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  publicCode: z.string(),
  course: z.string(),
  package: z.string(),
  totalCzk: z.number().int(),
  contact: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string(),
    phone: z.string(),
  }),
});
const nextAppointmentDaySchema = z
  .object({ date: z.string(), count: z.number().int().nonnegative() })
  .nullable();
const appointmentHistorySchema = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      moved: z.number(),
      cancelled: z.number(),
      expired: z.number(),
      lateMoved: z.number(),
      lateCancelled: z.number(),
    }),
  ),
  entries: z.array(
    adminAppointmentSchema
      .pick({
        branch: true,
        startsAt: true,
        endsAt: true,
        publicCode: true,
        course: true,
        contact: true,
      })
      .extend({
        kind: z.enum(['moved', 'cancelled', 'expired']),
        cancellationReason: z.enum(cancellationReasonCodes).nullish(),
        cancellationDetail: z.string().nullish(),
        changedAt: z.iso.datetime({ offset: true }),
        newStartsAt: z.iso.datetime({ offset: true }).nullable(),
        late: z.boolean(),
      }),
  ),
});
const rescheduleResultSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    appointmentId: z.uuid(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    revision: z.number().int().positive().optional(),
  }),
  z.object({ ok: z.literal(false) }),
]);
const adminRescheduleResultSchema = z.discriminatedUnion('ok', [
  rescheduleResultSchema.options[0].extend({ publicCode: z.string() }),
  rescheduleResultSchema.options[1].extend({ reason: z.literal('unauthorized').optional() }),
]);
const adminScheduleDaySchema = z.object({
  closed: z.boolean(),
  managedClosure: z.boolean().default(false),
  slots: z.array(
    z.object({
      id: z.uuid(),
      startsAt: z.iso.datetime({ offset: true }),
      endsAt: z.iso.datetime({ offset: true }),
      capacity: z.number().int().positive(),
      booked: z.number().int().nonnegative(),
      blocked: z.boolean(),
      managedBlock: z.boolean(),
    }),
  ),
});
const adminDashboardSchema = z.object({
  summary: adminSummarySchema,
  orders: z.array(adminOrderSchema),
  appointments: z.array(adminAppointmentSchema),
  nextAppointmentDay: nextAppointmentDaySchema,
  appointmentDays: z.array(z.object({ date: z.string(), count: z.number().int().nonnegative() })),
  scheduleDay: adminScheduleDaySchema,
});
const adminDashboardAuthorizedSchema = z.union([
  z.object({ ok: z.literal(true), user: adminUserSchema, dashboard: adminDashboardSchema }),
  z.object({ ok: z.literal(false) }),
]);
type AdminDashboardInput = {
  from: string;
  to: string;
  course: string | null;
  branch: string | null;
  status: string | null;
  query: string | null;
  limit: number;
  appointmentDate: string;
  appointmentBranch: string | null;
  appointmentMonth: string;
  today: string;
  scheduleBranch: 'strizkov' | 'statenice';
};
function adminDashboardPayload(input: AdminDashboardInput) {
  return {
    p_from: input.from,
    p_to: input.to,
    p_course: input.course,
    p_order_branch: input.branch,
    p_status: input.status,
    p_query: input.query,
    p_limit: input.limit,
    p_appointment_date: input.appointmentDate,
    p_appointment_branch: input.appointmentBranch,
    p_month: `${input.appointmentMonth}-01`,
    p_today: input.today,
    p_schedule_branch: input.scheduleBranch,
  };
}
export type AdminUser = z.infer<typeof adminUserSchema>;
export type AdminOrder = z.infer<typeof adminOrderSchema>;
export type AdminAppointment = z.infer<typeof adminAppointmentSchema>;
export type NextAppointmentDay = z.infer<typeof nextAppointmentDaySchema>;

/** Server-only REST adapter. Browser code must never import this module. */
export class SupabaseBookingRepository implements BookingRepository {
  private base: string;
  private key: string;
  constructor(env: Record<string, string | undefined>) {
    readConfig(env);
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)
      throw new Error('Local Supabase configuration is missing');
    this.base = new URL('/rest/v1/rpc/', env.SUPABASE_URL).href;
    this.key = env.SUPABASE_SERVICE_ROLE_KEY;
  }
  private async rpc(
    name:
      | 'bubu_available_slots'
      | 'bubu_create_provisional'
      | 'bubu_create_without_appointment'
      | 'bubu_verify_email'
      | 'bubu_admin_summary'
      | 'bubu_public_order'
      | 'bubu_reschedule_appointment'
      | 'bubu_admin_reschedule_appointment'
      | 'bubu_admin_appointment_history'
      | 'bubu_cancel_appointment'
      | 'bubu_customer_cancel_appointment'
      | 'bubu_customer_cancel_appointment_with_detail'
      | 'bubu_admin_login'
      | 'bubu_admin_auth_login'
      | 'bubu_admin_session'
      | 'bubu_admin_logout'
      | 'bubu_admin_orders'
      | 'bubu_admin_appointments'
      | 'bubu_admin_appointment_days'
      | 'bubu_admin_order_action'
      | 'bubu_admin_next_appointment_day'
      | 'bubu_admin_schedule_day'
      | 'bubu_admin_dashboard'
      | 'bubu_admin_dashboard_authorized'
      | 'bubu_admin_schedule_action'
      | 'bubu_store_order_attribution'
      | 'bubu_create_school_order',
    body: unknown,
  ) {
    const response = await fetch(this.base + name, {
      method: 'POST',
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Booking database operation failed');
    return response.json() as Promise<unknown>;
  }
  async listAvailableSlots(input: { branch: string; from: string; to: string }) {
    const rows = z.array(slotSchema).parse(
      await this.rpc('bubu_available_slots', {
        p_branch: input.branch,
        p_from: input.from,
        p_to: input.to,
      }),
    );
    return rows.map((row): AvailableSlot => ({
      id: row.id,
      branch: row.branch,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      remaining: row.remaining,
    }));
  }
  async createProvisional(input: ProvisionalInput) {
    return createdSchema.parse(
      await this.rpc(input.groupMemberId ? 'bubu_create_school_order' : 'bubu_create_provisional', {
        p_slot: input.slotId,
        p_contact: input.contact,
        p_selection: input.selection,
        p_price: input.price,
        p_terms: input.terms,
        p_privacy: input.privacy,
        p_marketing: input.marketing,
        p_items: input.addons.map((item) => ({
          product_id: item.id,
          variant_id: item.id,
          title: item.title,
          quantity: item.quantity,
          unit_price_czk: item.unitPrice,
        })),
        p_token_hash: input.verificationHash,
        ...(input.groupMemberId ? { p_member_id: input.groupMemberId } : {}),
      }),
    );
  }
  async storeAttribution(orderId: string, attribution: AdAttribution) {
    await this.rpc('bubu_store_order_attribution', {
      p_order_id: orderId,
      p_attribution: attribution,
    });
  }
  async createWithoutAppointment(input: OrderWithoutAppointmentInput) {
    return createdWithoutAppointmentSchema.parse(
      await this.rpc('bubu_create_without_appointment', {
        p_contact: input.contact,
        p_selection: input.selection,
        p_price: input.price,
        p_terms: input.terms,
        p_privacy: input.privacy,
        p_marketing: input.marketing,
        p_items: input.addons.map((item) => ({
          product_id: item.id,
          variant_id: item.id,
          title: item.title,
          quantity: item.quantity,
          unit_price_czk: item.unitPrice,
        })),
        p_token_hash: input.verificationHash,
      }),
    );
  }
  async verifyEmail(hash: string) {
    z.string()
      .regex(/^[a-f0-9]{64}$/)
      .parse(hash);
    return z
      .object({ ok: z.boolean(), orderId: z.uuid().optional() })
      .parse(await this.rpc('bubu_verify_email', { p_hash: hash }));
  }
  async getPublicOrder(publicCode: string) {
    const parsed = publicOrderSchema.parse(
      await this.rpc('bubu_public_order', { p_public_code: publicCode }),
    );
    return parsed as PublicOrderOverview | null;
  }
  async rescheduleAppointment(input: { publicCode: string; slotId: string }) {
    return rescheduleResultSchema.parse(
      await this.rpc('bubu_reschedule_appointment', {
        p_public_code: input.publicCode,
        p_slot: input.slotId,
      }),
    );
  }
  async adminRescheduleAppointment(
    token: string,
    input: { orderId: string; slotId: string; expectedStartsAt: string },
  ) {
    return adminRescheduleResultSchema.parse(
      await this.rpc('bubu_admin_reschedule_appointment', {
        p_token: token,
        p_order_id: input.orderId,
        p_slot: input.slotId,
        p_expected_starts_at: input.expectedStartsAt,
      }),
    );
  }
  async adminAppointmentHistory(input: { date: string; month: string; branch: string | null }) {
    return appointmentHistorySchema.parse(
      await this.rpc('bubu_admin_appointment_history', {
        p_date: input.date,
        p_month: `${input.month}-01`,
        p_branch: input.branch,
      }),
    );
  }
  async cancelAppointment(publicCode: string) {
    return z
      .object({ ok: z.boolean() })
      .parse(await this.rpc('bubu_cancel_appointment', { p_public_code: publicCode }));
  }
  async customerCancelAppointment(
    publicCode: string,
    reason: CancellationReason,
    revision: number,
    followUp: { idempotencyKey: string; subject: string; metadata: unknown } | null,
    reasonDetail?: string,
  ) {
    return z
      .discriminatedUnion('ok', [
        z.object({
          ok: z.literal(true),
          revision: z.number().int().positive(),
          canRebook: z.boolean(),
        }),
        z.object({ ok: z.literal(false) }),
      ])
      .parse(
        await this.rpc('bubu_customer_cancel_appointment_with_detail', {
          p_public_code: publicCode,
          p_reason: reason,
          p_expected_revision: revision,
          p_follow_up: followUp,
          p_reason_detail: reason === 'other' ? (reasonDetail ?? null) : null,
        }),
      );
  }
  async adminSummary(input: { from: string; to: string; course?: string | null }) {
    return adminSummarySchema.parse(
      await this.rpc('bubu_admin_summary', {
        p_from: input.from,
        p_to: input.to,
        p_course: input.course || null,
      }),
    ) as AdminSummary;
  }
  async adminDashboard(input: AdminDashboardInput) {
    return adminDashboardSchema.parse(
      await this.rpc('bubu_admin_dashboard', adminDashboardPayload(input)),
    );
  }
  async adminDashboardAuthorized(token: string, input: AdminDashboardInput) {
    return adminDashboardAuthorizedSchema.parse(
      await this.rpc('bubu_admin_dashboard_authorized', {
        p_token: token,
        ...adminDashboardPayload(input),
      }),
    );
  }
  async adminLogin(input: { email: string; password: string }) {
    return adminLoginSchema.parse(
      await this.rpc('bubu_admin_login', { p_email: input.email, p_password: input.password }),
    );
  }
  async adminSession(token: string) {
    return adminSessionSchema.parse(await this.rpc('bubu_admin_session', { p_token: token }));
  }
  async adminLoginWithAuth(verifiedEmail: string) {
    return adminLoginSchema.parse(
      await this.rpc('bubu_admin_auth_login', { p_email: verifiedEmail }),
    );
  }
  async adminLogout(token: string) {
    return z
      .object({ ok: z.boolean() })
      .parse(await this.rpc('bubu_admin_logout', { p_token: token }));
  }
  async adminOrders(input: {
    from: string;
    to: string;
    course?: string | null;
    branch?: string | null;
    status?: string | null;
    query?: string | null;
    limit?: number;
  }) {
    return z.array(adminOrderSchema).parse(
      await this.rpc('bubu_admin_orders', {
        p_from: input.from,
        p_to: input.to,
        p_course: input.course || null,
        p_branch: input.branch || null,
        p_status: input.status || null,
        p_query: input.query || null,
        p_limit: input.limit ?? 200,
      }),
    );
  }
  async adminAppointments(input: { date: string; branch?: string | null }) {
    return z.array(adminAppointmentSchema).parse(
      await this.rpc('bubu_admin_appointments', {
        p_local_date: input.date,
        p_branch: input.branch || null,
      }),
    );
  }
  async adminAppointmentDays(input: { month: string; branch?: string | null }) {
    return z.array(z.object({ date: z.string(), count: z.number().int().nonnegative() })).parse(
      await this.rpc('bubu_admin_appointment_days', {
        p_month: `${input.month}-01`,
        p_branch: input.branch || null,
      }),
    );
  }
  async adminOrderAction(token: string, orderId: string, action: 'attend' | 'cancel' | 'no_show') {
    return z
      .object({
        ok: z.boolean(),
        status: z.string().optional(),
        recipient: z.email().optional(),
        publicCode: z.string().optional(),
        appointmentId: z.uuid().nullable().optional(),
        course: z.string().optional(),
      })
      .parse(
        await this.rpc('bubu_admin_order_action', {
          p_token: token,
          p_order_id: orderId,
          p_action: action,
        }),
      );
  }
  async adminNextAppointmentDay(input: { from: string; branch?: string | null }) {
    return nextAppointmentDaySchema.parse(
      await this.rpc('bubu_admin_next_appointment_day', {
        p_from: input.from,
        p_branch: input.branch || null,
      }),
    );
  }
  async adminScheduleDay(branch: 'strizkov' | 'statenice', date: string) {
    return adminScheduleDaySchema.parse(
      await this.rpc('bubu_admin_schedule_day', {
        p_branch: branch,
        p_local_date: date,
      }),
    );
  }
  async adminScheduleAction(input: {
    token: string;
    branch: 'strizkov' | 'statenice';
    date: string;
    action: 'close_day' | 'open_day' | 'add_slot' | 'remove_slot' | 'restore_slot';
    start?: string;
    slotId?: string;
    reason?: string;
  }) {
    return z
      .object({ ok: z.boolean(), code: z.string().optional(), booked: z.number().optional() })
      .parse(
        await this.rpc('bubu_admin_schedule_action', {
          p_token: input.token,
          p_branch: input.branch,
          p_local_date: input.date,
          p_action: input.action,
          p_start: input.start || null,
          p_slot_id: input.slotId || null,
          p_reason: input.reason || null,
        }),
      );
  }
}

const rateSchema = z.object({
  allowed: z.boolean(),
  retryAfterSeconds: z.number().int().nonnegative(),
});

export class SupabaseRateLimiter implements RateLimiter {
  private base: string;
  private key: string;
  constructor(env: Record<string, string | undefined>) {
    readConfig(env);
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)
      throw new Error('Supabase rate limit configuration is missing');
    this.base = new URL('/rest/v1/rpc/', env.SUPABASE_URL).href;
    this.key = env.SUPABASE_SERVICE_ROLE_KEY;
  }
  async consume(input: {
    scope: 'create_order' | 'exam_contact' | 'moto_interest' | 'school_group';
    key: string;
    now: Date;
    limit: number;
    windowMs: number;
  }) {
    const response = await fetch(this.base + 'bubu_rate_limit_consume', {
      method: 'POST',
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_scope: input.scope,
        p_key: input.key,
        p_limit: input.limit,
        p_window_seconds: Math.ceil(input.windowMs / 1000),
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Rate limit operation failed');
    return rateSchema.parse(await response.json());
  }
}
