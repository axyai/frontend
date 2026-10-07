import { apiFetch } from "@/lib/api/http";

/* The operators' Billing and Operations pages (backend/src/admin/admin-insights.controller.ts): reads only, under the same guard as the rest of the panel. Money stays in each invoice's own currency (lowercase ISO codes, as Stripe writes them) and is never added across currencies. */

export type PersonRef = { id: string; full_name: string; username: string; email: string; avatar_url: string | null; plan: string };

export type SubscriptionState = "active" | "trialing" | "cancelling" | "past_due" | "paused" | "cancelled";

export type StripeEvent = { type: string; created_at: string | null; received_at: string; outcome: "handled" | "failed" };

export type AdminBilling = {
  generated_at: string;
  /* Whether each Stripe setting has a value (never the value), how many of the six prices are set, and the last webhook event the server received. */
  stripe: { secret_key: boolean; webhook_secret: boolean; prices: number; prices_total: number; student_coupon: boolean; last_event: StripeEvent | null };
  revenue: {
    month_start: string;
    totals: { currency: string; last_30d: number; invoices_30d: number; this_month: number; invoices_month: number }[];
    /* The last 30 days, by the plan each account is on now (an invoice does not record its plan). */
    by_plan: { plan: string; currency: string; amount: number; invoices: number }[];
    by_day: { day: string; amounts: Record<string, number> }[];
  };
  /* Active subscriptions that renew, at list price, yearly ones divided by 12; the student coupon lives in Stripe and is not taken off. */
  recurring: { totals: { currency: string; monthly: number; subscriptions: number }[]; student_discounted: number };
  subscriptions: {
    counts: Record<SubscriptionState, number>;
    by_plan: ({ plan: string } & Record<SubscriptionState, number>)[];
    new_30d: number;
    cancelled_30d: number;
  };
  /* One row per person: past due, an unpaid invoice from the last 90 days, or both; longest waiting first. */
  attention: { person: PersonRef; status: string; state: SubscriptionState; invoices: { number: string; amount: number; currency: string; status: string; date: string }[]; since: string | null }[];
  students: {
    by_status: { status: string; count: number }[];
    discounted: { person: PersonRef; verified_at: string | null; expires_at: string | null; discount_applied_at: string | null }[];
  };
  overrides: { person: PersonRef; limits: string[]; entitlements: string[]; note: string | null; set_by: string | null; expires_at: string | null; updated_at: string }[];
};

export type AdminInvoice = { id: string; number: string; amount: number; currency: string; status: string; invoice_date: string; paid_date: string | null; person: PersonRef };
export type AdminInvoices = { total: number; page: number; limit: number; statuses: { status: string; count: number }[]; invoices: AdminInvoice[] };

export type Timing = { kind: string; done: number; median_seconds: number | null; p90_seconds: number | null };

export type PurgeRun = { at: string; deleted: Record<string, number>; messages: number; uploads: number; removed: number; kept: number; queued: number };

export type AdminOperations = {
  generated_at: string;
  papers: {
    by_state: { status: string; source: string; count: number }[];
    /* Text-layer reads pending longer than the server waits before taking a read as lost. */
    stuck: number;
    failed: { id: string; title: string; error: string | null; attempts: number; source: string; at: string; person: PersonRef }[];
    /* Scans waiting to be read page by page; `waiting` is true when no copy of the server holds one now. */
    optical_queue: { id: string; title: string; done: number; total: number; attempts: number; uploaded_at: string; claimed_at: string | null; waiting: boolean; person: PersonRef }[];
    timing: Timing[];
  };
  recordings: {
    by_status: { status: string; count: number }[];
    seek: { status: string; count: number }[];
    failed: { id: string; title: string; kind: string; error: string | null; attempts: number; at: string; person: PersonRef }[];
    working: { id: string; title: string; kind: string; status: string; done: number; total: number; since: string; held: boolean; person: PersonRef }[];
    seek_queue: { id: string; title: string; kind: string; since: string; held: boolean; person: PersonRef }[];
    timing: Timing[];
  };
  connections: {
    accounts: { provider: string; status: string; count: number }[];
    sources: { provider: string; status: string; count: number }[];
    failed: { id: string; title: string; provider: string; error: string | null; read_at: string | null; at: string; disconnected: boolean; person: PersonRef }[];
    stopped: { id: string; title: string; provider: string; done: number; total: number; since: string; person: PersonRef }[];
    reading: number;
    reconnect: { id: string; provider: string; status: string; error: string | null; at: string; person: PersonRef }[];
  };
  storage: {
    deletions: {
      retrying: number;
      gave_up: number;
      max_attempts: number;
      /* By the folder of the key, never the file or an address. */
      rows: { id: string; folder: string; reason: string; attempts: number; error: string | null; next_attempt_at: string | null; gave_up_at: string | null; created_at: string }[];
    };
    uploads: { waiting: number; due: number; grace_hours: number; next_due_at: string | null };
    last_purge: PurgeRun | null;
  };
  trash: { kinds: { kind: string; count: number; next_erase_at: string | null }[]; waiting: number; next_erase_at: string | null };
};

export const adminInsightsApi = {
  billing: (signal?: AbortSignal) => apiFetch<AdminBilling>("/admin/billing", { signal }),
  invoices: (query: { q?: string; status?: string; page?: number; limit?: number }, signal?: AbortSignal) => apiFetch<AdminInvoices>("/admin/billing/invoices", { query, signal }),
  operations: (signal?: AbortSignal) => apiFetch<AdminOperations>("/admin/operations", { signal }),
};
