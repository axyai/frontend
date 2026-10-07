import { apiFetch } from "@/lib/api/http";

/* The operators' Mail page: what Resend reported about the mail Axya sent (through its webhook), and the addresses mail is held back from. */

export const MAIL_EVENT_TYPES = ["sent", "delivered", "delivery_delayed", "bounced", "complained", "opened", "clicked", "failed", "suppressed"] as const;
export type MailEventType = (typeof MAIL_EVENT_TYPES)[number];

export type MailSummary = {
  days: number;
  webhook_configured: boolean;
  last_event_at: string | null;
  kept_days: number;
  counts: Record<MailEventType, number>;
  /* Fractions from 0 to 1, or null when there is nothing to divide by. */
  rates: { delivered: number | null; bounced: number | null; complained: number | null; opened: number | null };
  suppressed: number;
  series: { day: string; sent: number; delivered: number; bounced: number }[];
};

export type MailEvent = { id: string; email_id: string; type: MailEventType; recipient: string; subject: string; detail: string | null; occurred_at: string };
export type MailEvents = { total: number; page: number; limit: number; events: MailEvent[] };

export type MailSuppression = { address: string; reason: "bounced" | "complained" | "suppressed"; detail: string | null; created_at: string; person: { id: string; username: string } | null };
export type MailSuppressions = { total: number; page: number; limit: number; suppressions: MailSuppression[] };

export const adminMailApi = {
  summary: (days: number, signal?: AbortSignal) => apiFetch<MailSummary>("/admin/mail/summary", { query: { days }, signal }),
  events: (query: { type?: string; q?: string; page?: number; limit?: number }, signal?: AbortSignal) => apiFetch<MailEvents>("/admin/mail/events", { query, signal }),
  suppressions: (query: { q?: string; page?: number; limit?: number }, signal?: AbortSignal) => apiFetch<MailSuppressions>("/admin/mail/suppressions", { query, signal }),
  lift: (address: string) => apiFetch<{ lifted: true }>(`/admin/mail/suppressions/${encodeURIComponent(address)}`, { method: "DELETE" }),
};
