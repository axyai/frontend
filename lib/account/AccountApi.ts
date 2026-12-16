import type { AccountAvatar, ProfileDto, SecurityDto } from "@/lib/dto/account";
import type { ApiKeyDto, ApiKeyProduct, CreatedApiKeyDto } from "@/lib/dto/apiKeys";
import type { BillingDto, InvoiceDto } from "@/lib/dto/billing";
import type { Page, Product } from "@/lib/dto/common";
import type { Delivery, NotificationPageDto } from "@/lib/dto/notifications";
import { apiRequest, send, withQuery, type ListOptions } from "@/lib/account/ApiClient";
import { answeredWithError, reach } from "@razzui/ui/lib/failure";

/* The browser side of the shared account, for one of the five people (each product's Settings names its person: Thry and TeXeR Razz, Axya Chris, Eigennote Marc). Settings reads and writes the profile, notification delivery, Security, and Connections through these (components/products/ProductSettings.tsx); the shells' bells read their feeds (lib/notifications.ts); Axya's and TeXeR's billing reads and changes the subscription (components/products/BillingDialog.tsx); faces are lib/account/AccountFaces.ts; API keys are account/ApiKeysSection.tsx; sign-in's second factor is lib/account/SignIn.ts. */

export type AccountUser = "razz" | "bour" | "marc" | "pats" | "chris";

async function call(url: string, init?: RequestInit): Promise<SecurityDto> {
  const response = await reach(url, { ...init, headers: { "content-type": "application/json" }, cache: "no-store" });
  const body = (await response.json().catch(() => null)) as (SecurityDto & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? answeredWithError(response.status));
  return body;
}

export const readSecurity = (user: AccountUser) => call(`/api/account/security?user=${user}`);
export const actOnAccount = (user: AccountUser, action: Record<string, unknown>) =>
  call("/api/account/security", { method: "POST", body: JSON.stringify({ user, ...action }) });

export const readProfile = (user: AccountUser) => apiRequest<ProfileDto>(withQuery("/api/account/profile", { user }));
export const updateProfile = (user: AccountUser, patch: Partial<{ name: string; email: string; bio: string | null; affiliation: string | null; location: string | null; avatar: AccountAvatar }>) =>
  send<ProfileDto>("PATCH", "/api/account/profile", { user, ...patch });
/* Every person's saved face, for lib/account/AccountFaces.ts. */
export const readFaces = () => apiRequest<Partial<Record<AccountUser, AccountAvatar>>>("/api/account/faces");

/* A product's bell: newest first, without dismissed rows, with the unread count for the badge. */
export const listNotifications = (user: AccountUser, product: Product, options: { limit?: number; offset?: number; unread?: boolean; kind?: string } = {}) =>
  apiRequest<NotificationPageDto>(withQuery("/api/account/notifications", { user, product, ...options }));
export const markNotification = (user: AccountUser, product: Product, id: string, read: boolean) => send<{ changed: number }>("POST", "/api/account/notifications", { user, product, action: read ? "read" : "unread", id });
export const markAllNotificationsRead = (user: AccountUser, product: Product) => send<{ changed: number }>("POST", "/api/account/notifications", { user, product, action: "read-all" });
export const dismissNotification = (user: AccountUser, product: Product, id: string) => send<{ changed: number }>("POST", "/api/account/notifications", { user, product, action: "dismiss", id });
export const readNotificationPreferences = (user: AccountUser, product: Product) => apiRequest<Record<string, Delivery>>(withQuery("/api/account/notifications/preferences", { user, product }));
export const setNotificationPreference = (user: AccountUser, product: Product, event: string, delivery: Delivery) =>
  send<Record<string, Delivery>>("PUT", "/api/account/notifications/preferences", { user, product, event, delivery });

/* Billing amounts are cents; nothing is charged. */
export const readBilling = (user: AccountUser, product: Product) => apiRequest<BillingDto>(withQuery("/api/account/billing", { user, product }));
export const listInvoices = (user: AccountUser, product: Product, options: ListOptions<"issued" | "amount"> & { status?: InvoiceDto["status"] } = {}) =>
  apiRequest<Page<InvoiceDto>>(withQuery("/api/account/billing/invoices", { user, product, ...options }));
export const changePlan = (user: AccountUser, product: Product, planId: string, interval: "month" | "year") => send<BillingDto>("POST", "/api/account/billing", { user, product, action: "change-plan", planId, interval });
export const cancelSubscription = (user: AccountUser, product: Product) => send<BillingDto>("POST", "/api/account/billing", { user, product, action: "cancel" });
export const resumeSubscription = (user: AccountUser, product: Product) => send<BillingDto>("POST", "/api/account/billing", { user, product, action: "resume" });

/* A product's API keys (Axya and TeXeR only). createApiKey's answer is the only one that carries the secret; nothing reads it back later. */
export const listApiKeys = (user: AccountUser, product: ApiKeyProduct) => apiRequest<ApiKeyDto[]>(withQuery("/api/account/api-keys", { user, product }));
export const createApiKey = (user: AccountUser, product: ApiKeyProduct, name: string) => send<CreatedApiKeyDto>("POST", "/api/account/api-keys", { user, product, name });
export const renameApiKey = (user: AccountUser, id: string, name: string) => send<ApiKeyDto>("PATCH", `/api/account/api-keys/${encodeURIComponent(id)}`, { user, name });
export const deleteApiKey = (user: AccountUser, id: string) => apiRequest<void>(withQuery(`/api/account/api-keys/${encodeURIComponent(id)}`, { user }), { method: "DELETE" });
