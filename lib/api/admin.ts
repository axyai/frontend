import { ApiError, apiFetch } from "@/lib/api/http";

/* The operators' panel's API (backend/src/admin): the root administrator and the administrators it granted, from the admin host or localhost. Every other account gets 403 and a signed-out request 401; the panel shows the plain not-found page for both. Reads carry accounts, counts, sizes, dates, and titles, never what people wrote. Sensitive changes answer 403 with `code` "confirm_required" or "two_factor_required" until the session confirms with an authenticator code (POST /admin/confirm), which lasts five minutes. */

/* `role`: root is the address in ADMIN_EMAIL, who alone grants and revokes administrators, changes who may sign up, and turns Platform AI on or off; admin was granted the panel by the root. */
export type AdminRole = "root" | "admin";
export type AdminMe = { id: string; email: string; username: string; full_name: string; role: AdminRole; two_factor_enabled: boolean; confirmed_until: string | null };

export type TokenTotals = { calls: number; input_tokens: number; output_tokens: number };

export type AdminOverview = {
  generated_at: string;
  people: { total: number; new_7d: number; active_7d: number; active_30d: number };
  plans: { plan: string; people: number }[];
  content: { chats: number; messages: number; projects: number; pending_invites: number };
  activity: { day: string; chats: number; questions: number; replies: number }[];
  usage: {
    days: number;
    totals: TokenTotals;
    by_provider: (TokenTotals & { provider: string })[];
    by_plan: (TokenTotals & { plan: string })[];
    by_source: (TokenTotals & { source: string })[];
  };
  storage: { files: { count: number; bytes: number }; pdfs: { count: number; bytes: number }; total_bytes: number };
  /* Recordings and connections as they stand, dictation over the last 30 days, and verified students now. */
  recordings: { count: number; new_30d: number; hours: number; bytes: number; by_kind: { kind: string; count: number }[] };
  connections: { accounts: number; by_provider: { provider: string; active: number; reconnect: number }[]; linked_sources: number };
  dictation: { days: number; clips: number; minutes: number; people: number };
  students: { verified: number; ending_14d: number; pending: number };
};

export type ServiceState = "ok" | "down" | "unused" | "unset";
export type ServiceCheck = { id: "api" | "database" | "redis" | "bucket" | "ai" | "compiler"; name: string; state: ServiceState; ms: number | null; target: string; detail: string | null };
export type AdminHealth = { checked_at: string; services: ServiceCheck[] };

export type AdminPersonRow = {
  id: string;
  email: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  plan: string;
  status: string;
  created_at: string;
  last_login_at: string;
  last_active_at: string | null;
  two_factor_enabled: boolean;
  suspended?: boolean;
  administrator?: boolean;
  chats: number;
  projects: number;
  sessions: number;
};
export type AdminPeople = { total: number; page: number; limit: number; plans: { plan: string; people: number }[]; people: AdminPersonRow[] };
export type PersonSort = "created" | "name" | "last_login";

export type AdminSession = { id: string; device_name: string | null; browser: string | null; os: string | null; ip_address: string | null; location: string | null; last_active: string; created_at: string };

export type MonthUsage = {
  plan: string;
  plan_name: string;
  overridden: boolean;
  period: { start: string; resets_at: string };
  measures: Record<string, { used: number; limit: number | null; remaining: number | null }>;
};

export type AdminPerson = {
  person: { id: string; email: string; username: string; full_name: string; avatar_url: string | null; bio: string | null; plan: string; status: string; created_at: string; updated_at: string; last_login_at: string; root_admin?: boolean; admin_granted_at?: string | null; suspended_at?: string | null };
  /* Set while the account is suspended: when, the reason given (for operators only), and who did it. */
  suspension?: { at: string; reason: string | null; by: string | null } | null;
  billing: {
    plan_name: string | null;
    billing_cycle: string | null;
    amount: number | null;
    currency: string | null;
    next_billing_date: string | null;
    payment_method_brand: string | null;
    payment_method_last4: string | null;
    has_stripe_customer: boolean;
    has_subscription: boolean;
    updated_at: string;
    invoices: { invoice_number: string; amount: number; currency: string; status: string; invoice_date: string; paid_date: string | null }[];
  } | null;
  override: { limits: Record<string, unknown>; entitlements: Record<string, unknown>; note: string | null; set_by: string | null; expires_at: string | null; updated_at: string } | null;
  security: { two_factor_enabled: boolean; backup_codes_remaining: number; updated_at: string | null };
  sessions: AdminSession[];
  usage: { last_30_days: TokenTotals; month: MonthUsage | null; own_keys: number };
  counts: { chats: number; projects: number; memberships: number; messages: number; pdfs: number; pdf_bytes: number; files: number; file_bytes: number };
  chats: { id: string; title: string; created_at: string; last_active_at: string; archived: boolean; messages: number; pdfs: number; participants: number; project: { id: string; title: string } | null }[];
  projects: { id: string; title: string; created_at: string; last_activity_at: string; archived: boolean; chats: number; members: number }[];
};

/* A plan override as the panel sets it: only what differs from the plan (a limit of null is unlimited), a note, and an end. */
export type PlanOverrideInput = { limits: Record<string, number | null>; entitlements: Record<string, boolean>; note: string | null; expires_at: string | null };

export type AdminAdmin = { id: string; email: string; username: string; full_name: string; avatar_url: string | null; granted_at: string; granted_by: string | null };
export type AdminAdmins = { root: { id: string | null; email: string; username: string | null; full_name: string | null; avatar_url: string | null } | null; admins: AdminAdmin[] };

export type AccessMode = "restricted" | "open";
export type AdminAccess = { mode: AccessMode; domains: string[]; stored: boolean; updated_at: string | null; updated_by: string | null; default_domains: string[]; admin_email: string | null };

export type PlatformAi = { enabled: boolean; configured: boolean; provider: string | null; model: string | null; updated_at: string | null; updated_by: string | null };
export type AdminAssistant = {
  platform: PlatformAi & { key: { set: boolean; last4: string | null }; premium_model: string | null };
  /* The embeddings provider retrieval ranks by meaning with (EMBEDDING_PROVIDER), whether it runs here (production, or AI_CHAT_LIVE_IN_DEV), and how many passages carry its vectors; null when none is set. */
  embeddings?: { provider: string; model: string; live: boolean; passages: number; embedded: number } | null;
  days: number;
  /* Calls made for fused answers in the window, the answers they made, and calls per answer (null with none). */
  fusion?: { calls: number; answers: number; calls_per_answer: number | null };
  by_day: { day: string; calls: number; input_tokens: number; output_tokens: number; platform_tokens: number; own_tokens: number; local_tokens: number }[];
  by_model: { provider: string; model: string; source: string; calls: number; failed: number; input_tokens: number; output_tokens: number; people: number }[];
};

export type AdminInvitation = {
  id: string;
  resource_type: string;
  resource_id: string;
  resource_title: string | null;
  email: string;
  role: string | null;
  status: string;
  expired: boolean;
  expires_at: string | null;
  accepted_at: string | null;
  created_at: string;
  inviter: { id: string; username: string; full_name: string; email: string };
};

export type MailDelivery = "send" | "log" | "drop";
export type AdminMail = { configured: boolean; provider: string; from: string; environment: string; admin_email: string; delivery: MailDelivery };

export type AuditOutcome = "done" | "refused" | "failed";
export type AuditEntry = {
  id: string;
  at: string;
  action: string;
  outcome: AuditOutcome;
  risk: string;
  actor: { id: string; email: string | null } | null;
  target: { type: string; id: string | null; label: string | null };
  before: unknown;
  after: unknown;
  details: Record<string, unknown> | null;
  reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
};
export type AdminAudit = { total: number; page: number; limit: number; actions: { action: string; count: number }[]; entries: AuditEntry[] };
export type AuditQuery = { actor?: string; action?: string; outcome?: AuditOutcome; from?: string; to?: string; page?: number; limit?: number };

export type ConfigCheck = { name: string; group: string; need: "required" | "recommended" | "optional"; set: boolean; problem: boolean; without: string };
export type AdminSystem = {
  api: { version: string; node: string; environment: string; started_at: string; uptime_seconds: number; memory: { rss_bytes: number; heap_used_bytes: number; heap_total_bytes: number } };
  build: { commit: string | null; branch: string | null; deployment: string | null; platform_environment: string | null };
  config: ConfigCheck[];
  links: { metrics: string; metrics_protected: boolean; status: string; site: string; api: string };
  monitoring?: { error_reporting: { configured: boolean; traces_sample_rate: number }; alerts: AlertsStatus | null };
};

/* Alerts to the operators' webhook: where they go (the service, never the address), how often the checks run and when they last did, the last message posted, and the conditions open now. */
export type AlertsStatus = {
  configured: boolean;
  destination: "slack" | "discord" | "webhook" | null;
  every_minutes: number;
  checked_at: string | null;
  last: { at: string; kind: string; subject: string; phase: "alert" | "reminder" | "resolved"; delivered: boolean; status: number | null } | null;
  open: { kind: string; subject: string; summary: string | null; since: string | null; last_sent_at: string | null }[];
};

/* Why a sensitive change was refused before it ran: the session needs a fresh confirmation, or the administrator has no two-factor sign-in to confirm with. */
export function stepUpNeeded(reason: unknown): "confirm_required" | "two_factor_required" | null {
  if (!(reason instanceof ApiError) || reason.status !== 403) return null;
  const code = reason.body?.code;
  return code === "confirm_required" || code === "two_factor_required" ? code : null;
}

export const adminApi = {
  me: (signal?: AbortSignal) => apiFetch<AdminMe>("/admin/me", { signal }),
  confirm: (code: string) => apiFetch<{ confirmed_until: string }>("/admin/confirm", { method: "POST", body: { code } }),
  unconfirm: () => apiFetch<{ confirmed_until: null }>("/admin/confirm", { method: "DELETE" }),
  overview: (signal?: AbortSignal) => apiFetch<AdminOverview>("/admin/overview", { signal }),
  health: (signal?: AbortSignal) => apiFetch<AdminHealth>("/admin/health", { signal }),
  people: (query: { q?: string; plan?: string; sort?: PersonSort; page?: number; limit?: number }, signal?: AbortSignal) => apiFetch<AdminPeople>("/admin/people", { query, signal }),
  person: (id: string, signal?: AbortSignal) => apiFetch<AdminPerson>(`/admin/people/${encodeURIComponent(id)}`, { signal }),
  endSession: (id: string, sessionId: string) => apiFetch<{ ended: number }>(`/admin/people/${encodeURIComponent(id)}/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }),
  endAllSessions: (id: string) => apiFetch<{ ended: number }>(`/admin/people/${encodeURIComponent(id)}/sessions`, { method: "DELETE" }),
  resetTwoFactor: (id: string) => apiFetch<{ two_factor_enabled: false }>(`/admin/people/${encodeURIComponent(id)}/two-factor`, { method: "DELETE" }),
  deletePerson: (id: string, confirm: string) => apiFetch<{ deleted: true }>(`/admin/people/${encodeURIComponent(id)}`, { method: "DELETE", body: { confirm } }),
  suspend: (id: string, reason: string) => apiFetch<{ suspended: true; sessions_ended: number }>(`/admin/people/${encodeURIComponent(id)}/suspension`, { method: "POST", body: { reason } }),
  liftSuspension: (id: string) => apiFetch<{ suspended: false }>(`/admin/people/${encodeURIComponent(id)}/suspension`, { method: "DELETE" }),
  setOverride: (id: string, override: PlanOverrideInput) => apiFetch<{ override: unknown }>(`/admin/people/${encodeURIComponent(id)}/plan-override`, { method: "PUT", body: override }),
  clearOverride: (id: string) => apiFetch<{ override: null }>(`/admin/people/${encodeURIComponent(id)}/plan-override`, { method: "DELETE" }),
  admins: (signal?: AbortSignal) => apiFetch<AdminAdmins>("/admin/admins", { signal }),
  grantAdmin: (email: string) => apiFetch<AdminAdmins>("/admin/admins", { method: "POST", body: { email } }),
  revokeAdmin: (id: string) => apiFetch<AdminAdmins>(`/admin/admins/${encodeURIComponent(id)}`, { method: "DELETE" }),
  access: (signal?: AbortSignal) => apiFetch<AdminAccess>("/admin/access", { signal }),
  setAccess: (mode: AccessMode, domains: string[]) => apiFetch<AdminAccess>("/admin/access", { method: "PUT", body: { mode, domains } }),
  assistant: (days: number, signal?: AbortSignal) => apiFetch<AdminAssistant>("/admin/assistant", { query: { days }, signal }),
  setPlatformAi: (enabled: boolean) => apiFetch<PlatformAi>("/admin/platform-ai", { method: "PUT", body: { enabled } }),
  invitations: (status: "pending" | "all", signal?: AbortSignal) => apiFetch<{ invitations: AdminInvitation[] }>("/admin/invitations", { query: { status }, signal }),
  mail: (signal?: AbortSignal) => apiFetch<AdminMail>("/admin/mail", { signal }),
  /* Sends one short message to the administrator's own address; the route takes no recipient. */
  testMail: () => apiFetch<AdminMail & { handled: boolean }>("/admin/mail/test", { method: "POST" }),
  audit: (query: AuditQuery, signal?: AbortSignal) => apiFetch<AdminAudit>("/admin/audit", { query, signal }),
  system: (signal?: AbortSignal) => apiFetch<AdminSystem>("/admin/system", { signal }),
};
