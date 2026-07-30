import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/http";

/* The signed-in person's billing: /billing/*. A plan changes only through Stripe's webhook, so nothing here sets one; checkout and the portal hand back a Stripe address to go to. Amounts are decimal strings in the currency's main unit, as Prisma sends them. */

export type BillingRow = {
  id: string;
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan_name: string | null;
  billing_cycle: string | null;
  amount: string | number | null;
  currency: string | null;
  next_billing_date: string | null;
  payment_method_last4: string | null;
  payment_method_brand: string | null;
  user?: { subscription_tier: string; subscription_status: string };
};

export type InvoiceRow = {
  id: string;
  invoice_number: string;
  amount: string | number;
  currency: string;
  status: string;
  invoice_date: string;
  due_date: string | null;
  paid_date: string | null;
  description: string | null;
  invoice_url: string | null;
};

export const readBilling = () => apiFetch<BillingRow>("/billing/me");
/* Whether paid plans can be bought right now (BILLING_PLANS_ACTIVE on the server). While they are paused the server refuses checkout, the Stripe portal, plan changes, and student verification, whatever the page shows. */
export const billingStatus = () => apiFetch<{ active: boolean }>("/billing/status");

/* Whether paid plans can be bought, read once per page: null until the server answers (and if it cannot be reached), so a page shows its usual buttons until it knows they are paused. */
export function useBillingActive(): boolean | null {
  const [active, setActive] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    billingStatus().then(
      (status) => live && setActive(status.active),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return active;
}
export const listInvoices = () => apiFetch<InvoiceRow[]>("/billing/invoices");
export const startCheckout = (priceId: string, successUrl: string, cancelUrl: string) =>
  apiFetch<{ url: string | null; sessionId: string }>("/billing/checkout", { method: "POST", body: { priceId, successUrl, cancelUrl } });
export const openPortal = (returnUrl: string) => apiFetch<{ url: string }>("/billing/portal", { method: "POST", body: { returnUrl } });
export const cancelSubscription = () => apiFetch<BillingRow>("/billing/subscription/cancel", { method: "POST" });
export const resumeSubscription = () => apiFetch<BillingRow>("/billing/subscription/resume", { method: "POST" });

/* What can be bought here: each paid plan and interval the backend has a Stripe price for (GET /billing/plans), empty until prices are set. Checkout takes one of these `price_id`s and no other. */
export type PurchasablePlan = { plan: "pro" | "max" | "ultra"; interval: "month" | "year"; price_id: string };
export const listPlans = () => apiFetch<PurchasablePlan[]>("/billing/plans");
