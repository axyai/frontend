"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { BillingOverview, type BillingMeter, type BillingStatus, type BillingSubscription, type Invoice, type InvoiceStatus, type PaymentCard } from "@razzui/ui/account/Billing";
import { Badge } from "@razzui/ui/feedback/Badge";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { Skeleton } from "@/components/feedback/EmptyState";
import { SettingGroup, SettingGroupHeading, SettingRow, settingGroup, settingRow } from "@razzui/ui/account/Settings";
import { SectionSkeleton } from "@/components/products/ProductSettings";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Modal } from "@razzui/ui/overlays/Modal";
import { PricingPlans, formatMoney, type BillingPeriod } from "@razzui/ui/account/PricingPlans";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { toast } from "@razzui/ui/feedback/Toast";
import { billingStatus, cancelSubscription, listInvoices, listPlans, openPortal, readBilling, resumeSubscription, startCheckout, type BillingRow, type InvoiceRow, type PurchasablePlan } from "@/lib/api/billing";
import { errorMessage } from "@/lib/api/http";
import { confirmStudentVerification, readStudent, startStudentVerification, type StudentState } from "@/lib/api/students";
import { axyaPricing } from "@/lib/axya/Plans";
import type { ProductPricing } from "@razzui/ui/lib/pricing";
import { entryHref, entryUrl } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";

/* Axya's billing on the backend's /billing routes: the plan and its state from GET /billing/me, invoices from GET /billing/invoices, the card Stripe keeps on file, and the design's four plans (lib/axya/Plans.ts) for Upgrade. A plan changes only through Stripe: choosing one starts a Stripe checkout (POST /billing/checkout) and the card is managed in Stripe's portal (POST /billing/portal), each only when the backend has what it needs (a configured price for the plan, a Stripe customer for the portal); until then the buttons say billing is not open yet and nothing is sent. */

export type BillingProps = {
  /* The product name, for the plans table's accessible label. */
  product: string;
  pricing: ProductPricing;
  currentPlan?: string;
  subscription?: BillingSubscription;
  usage?: readonly BillingMeter[];
  resetsIn?: string;
  card?: PaymentCard | null;
  invoices?: readonly Invoice[];
};

const NOT_OPEN = "This plan is arranged by hand. Write to us and we set it up for you.";
const monthName = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
/* "9 Oct 2026", in UTC. */
function formatDay(value: string) {
  const date = new Date(value);
  return `${date.getUTCDate()} ${monthName.format(date)} ${date.getUTCFullYear()}`;
}
const PLAN_NAMES: Record<string, string> = { free: "Free", pro: "Pro", max: "Max", ultra: "Ultra", enterprise: "Enterprise" };
const planName = (id: string) => PLAN_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
function statusOf(value: string | undefined): BillingStatus {
  if (value === "cancelling" || value === "cancelled" || value === "canceled") return "canceling";
  if (value === "payment_failed" || value === "past_due" || value === "payment_action_required") return "past-due";
  return "active";
}
const INVOICE: Record<string, InvoiceStatus> = { paid: "paid", open: "open", draft: "open", failed: "failed", uncollectible: "failed", void: "refunded", refunded: "refunded" };

/* The plan the account is on. The person's `subscription_tier` is what the backend acts on (the assistant reads it, and Stripe's webhook writes it); the billing row's `plan_name` only follows a Stripe purchase, so a plan granted by hand shows there as free. */
export const planOf = (row: BillingRow) => row.user?.subscription_tier || row.plan_name || "free";

function subscriptionOf(row: BillingRow): BillingSubscription {
  const plan = planOf(row);
  const price = row.amount === null || row.amount === undefined ? 0 : Number(row.amount);
  return {
    plan: planName(plan),
    price: plan === "free" ? 0 : price,
    interval: row.billing_cycle === "yearly" || row.billing_cycle === "year" ? "year" : "month",
    renewsOn: row.next_billing_date ? formatDay(row.next_billing_date) : "",
    status: statusOf(row.user?.subscription_status),
  };
}
const cardOf = (row: BillingRow): PaymentCard | null => (row.payment_method_last4 ? { brand: row.payment_method_brand ?? "Card", last4: row.payment_method_last4, expires: "" } : null);
const invoiceOf = (row: InvoiceRow): Invoice & { url: string | null } => ({ id: row.id, number: row.invoice_number, date: formatDay(row.invoice_date), amount: Number(row.amount), status: INVOICE[row.status] ?? "open", url: row.invoice_url });

type Read = { state: "loading" } | { state: "error"; reason: unknown } | { state: "ready"; billing: BillingRow; invoices: (Invoice & { url: string | null })[]; plans: PurchasablePlan[]; active: boolean };

const readAll = () => Promise.all([readBilling(), listInvoices(), listPlans(), billingStatus()]).then(([billing, invoices, plans, status]): Read => ({ state: "ready", billing, invoices: invoices.map(invoiceOf), plans, active: status.active }));

/* What the billing screens say while paid plans are paused (BILLING_PLANS_ACTIVE is not "true"): one block, and nothing that would start a payment. */
function BillingPaused() {
  return (
    <Alert tone="neutral" title="Paid plans are coming soon">
      Billing is under maintenance, and we are sorry for the wait. Everything on the Free plan works in the meantime.
    </Alert>
  );
}

/* The billing body's state: the stored billing and invoices, read each time `open` turns true, and which view shows (the overview or the plans table). */
export function useBillingState({ open = true }: { open?: boolean } = {}) {
  const [read, setRead] = useState<Read>({ state: "loading" });
  const [view, setShownView] = useState<"billing" | "plans">("billing");
  const [pending, setPending] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState("");
  const load = useCallback(() => {
    setRead({ state: "loading" });
    return readAll().then(setRead, (reason: unknown) => setRead({ state: "error", reason }));
  }, []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    readAll().then(
      (next) => live && setRead(next),
      (reason: unknown) => live && setRead({ state: "error", reason }),
    );
    return () => {
      live = false;
    };
  }, [open]);
  const setView = (next: "billing" | "plans") => {
    setNotice("");
    setShownView(next);
  };
  /* A plan with a configured price goes to Stripe's checkout; any other says billing is not open, and nothing is sent. */
  const priceFor = (id: string, period: BillingPeriod) => (read.state === "ready" ? read.plans.find((entry) => entry.plan === id && entry.interval === (period === "annual" ? "year" : "month"))?.price_id : undefined);
  const choose = async (id: string, period: BillingPeriod) => {
    const price = priceFor(id, period);
    if (!price) {
      setNotice(NOT_OPEN);
      return;
    }
    setPending(id);
    try {
      const back = entryUrl("axya-settings", "billing");
      const { url } = await startCheckout(price, `${back}?checkout=success`, `${back}?checkout=cancelled`);
      if (!url) throw new Error("Stripe did not start a checkout. Try again.");
      window.location.assign(url);
    } catch (reason) {
      setPending(undefined);
      toast({ title: "Checkout did not start", description: errorMessage(reason), tone: "failure" });
    }
  };
  /* The card and the subscription are managed in Stripe's portal, for someone Stripe knows. */
  const manage = async () => {
    if (read.state !== "ready" || !read.billing.stripe_customer_id) {
      setNotice(NOT_OPEN);
      return;
    }
    try {
      const { url } = await openPortal(entryUrl("axya-settings", "billing"));
      window.location.assign(url);
    } catch (reason) {
      toast({ title: "The billing portal did not open", description: errorMessage(reason), tone: "failure" });
    }
  };
  /* Cancel and resume act through Stripe; shown at once, put back with the server's sentence if refused. */
  const setCanceled = async (canceled: boolean) => {
    if (read.state !== "ready") return;
    const before = read;
    setRead({ ...read, billing: { ...read.billing, user: { subscription_tier: read.billing.user?.subscription_tier ?? "free", subscription_status: canceled ? "cancelling" : "active" } } });
    try {
      const billing = await (canceled ? cancelSubscription() : resumeSubscription());
      setRead((current) => (current.state === "ready" ? { ...current, billing } : current));
    } catch (reason) {
      setRead(before);
      toast({ title: canceled ? "The plan was not canceled" : "The plan was not resumed", description: errorMessage(reason), tone: "failure" });
    }
  };
  return { read, load, view, setView, pending, choose, priceFor, manage, notice, setNotice, cancel: () => void setCanceled(true), resume: () => void setCanceled(false) };
}

/* The body itself: a word when something is not open yet, then BillingOverview, or PricingPlans with the current plan marked while the plans view shows. */
export function BillingBody({ state, product = "Axya", pricing = axyaPricing, usage = [], resetsIn }: { state: ReturnType<typeof useBillingState>; product?: string; pricing?: ProductPricing; usage?: readonly BillingMeter[]; resetsIn?: string }) {
  const { read, view, setView, choose, notice } = state;
  if (read.state === "error") return <LoadFailure size="panel" what="your billing" reason={read.reason} onRetry={() => void state.load()} />;
  const ready = read.state === "ready" ? read : null;
  const subscription: BillingSubscription = ready ? subscriptionOf(ready.billing) : { plan: "", price: 0, interval: "month", renewsOn: "", status: "active" };
  const paid = Boolean(ready?.billing.stripe_subscription_id);
  const current = ready ? planOf(ready.billing) : "free";
  const paused = ready ? !ready.active : false;
  return (
    <>
      {paused && <BillingPaused />}
      {notice && (
        <Alert tone="neutral" title="Arranged by hand" onDismiss={() => state.setNotice("")}>
          {notice}
        </Alert>
      )}
      {view === "plans" && !paused ? (
        <PricingPlans
          plans={pricing.plans}
          groups={pricing.groups}
          defaultPeriod={subscription.interval === "year" ? "annual" : "monthly"}
          currentPlan={pricing.plans.some((plan) => plan.id === current) ? current : undefined}
          currentPeriod={subscription.interval === "year" ? "annual" : "monthly"}
          pending={state.pending}
          onSelect={(id, period) => void choose(id, period)}
          label={`${product} plans`}
          className="w-full"
        />
      ) : (
        <BillingOverview
          loading={!ready}
          subscription={subscription}
          usage={usage}
          resetsIn={resetsIn}
          card={ready ? cardOf(ready.billing) : null}
          invoices={ready ? ready.invoices : []}
          onChangePlan={paused ? undefined : () => setView("plans")}
          onCancel={paid && !paused ? state.cancel : undefined}
          onResume={paid && !paused ? state.resume : undefined}
          onUpdateCard={paused ? undefined : () => void state.manage()}
          onDownloadInvoice={(invoice) => {
            const url = ready?.invoices.find((entry) => entry.id === invoice.id)?.url;
            if (url) window.open(url, "_blank", "noopener");
            else toast({ title: "No copy of that invoice yet", description: "Stripe has not sent a copy of it." });
          }}
          className="w-full"
        />
      )}
    </>
  );
}

const RANK: Record<string, number> = { free: 0, pro: 1, max: 2, ultra: 3, enterprise: 4 };

/* A day as the billing rows write it: 12 November 2027. */
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/* Student pricing, one quiet row: Verify, which opens the verifier's own form (it sends the person back here with its id, which is recorded), or the day a verification holds until, with Verify again in its last two weeks. Nothing shows where verification is not offered and the person was never verified. */
function StudentPricingRow() {
  const [student, setStudent] = useState<StudentState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const back = new URLSearchParams(window.location.search).get("verificationId");
    if (back) {
      /* Said once: the id leaves the address, so a reload does not record it again. */
      const url = new URL(window.location.href);
      url.searchParams.delete("verificationId");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      confirmStudentVerification(back).then(
        (next) => {
          setStudent(next);
          toast({ title: "Student pricing verified", tone: "success" });
        },
        (reason: unknown) => {
          toast({ title: "Student pricing was not verified", description: errorMessage(reason), tone: "failure" });
          void readStudent().then(setStudent, () => undefined);
        },
      );
    } else readStudent(controller.signal).then(setStudent, () => undefined);
    return () => controller.abort();
  }, []);
  if (!student || (!student.available && student.status !== "verified")) return null;
  const verify = () => {
    setBusy(true);
    startStudentVerification().then(
      (next) => {
        if (next.url) window.location.assign(next.url);
        else {
          setStudent(next);
          setBusy(false);
        }
      },
      (reason: unknown) => {
        setBusy(false);
        toast({ title: "Verification did not start", description: errorMessage(reason), tone: "failure" });
      },
    );
  };
  const until = student.verified_until ? dayOf(student.verified_until) : null;
  const description = student.status === "verified" && until ? `Verified until ${until}` : student.status === "expired" && until ? `Ended on ${until}` : undefined;
  return (
    <SettingRow label="Student pricing" description={description}>
      {student.can_verify && (
        <BusyButton state={busy ? "busy" : "idle"} busyLabel="Opening verification" onClick={verify}>
          {student.status === "verified" || student.status === "expired" ? "Verify again" : "Verify"}
        </BusyButton>
      )}
    </SettingRow>
  );
}

/* Billing as a settings section: the plan the account is on with its card and renewal, the four plans side by side with Monthly or Annual (a plan the backend has a price for offers checkout; one without says billing for it is not open yet, and nothing is sent), Enterprise by arrangement, and the invoices. Returning from Stripe's checkout says how it went. */
/* Stripe names a card's network in lowercase (mastercard, amex); the page names it as the network does. */
const CARD_BRANDS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay", cartes_bancaires: "Cartes Bancaires" };
const cardBrand = (brand: string) => CARD_BRANDS[brand.toLowerCase()] ?? brand.charAt(0).toUpperCase() + brand.slice(1);

export function AxyaBillingSection() {
  const state = useBillingState();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [canceling, setCanceling] = useState(false);
  useEffect(() => {
    const outcome = new URLSearchParams(window.location.search).get("checkout");
    if (outcome === "success") toast({ title: "Payment received", description: "Your plan changes as soon as Stripe confirms it.", tone: "success" });
    else if (outcome === "cancelled") toast({ title: "Checkout canceled", description: "Nothing was charged." });
    /* Said once: the word leaves the address, so a reload or a shared link does not say it again. */
    if (outcome) {
      const url = new URL(window.location.href);
      url.searchParams.delete("checkout");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);
  const { read } = state;
  if (read.state === "error") return <LoadFailure size="panel" what="your billing" reason={read.reason} onRetry={() => void state.load()} />;
  if (read.state === "loading")
    return (
      <div className="flex flex-col gap-8" role="status" aria-label="Loading your billing" aria-busy="true">
        <SectionSkeleton rows={2} label="Loading your plan" />
        <div className="grid gap-3 @min-[560px]/section:grid-cols-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-56 rounded-(--radius-card)" />
          ))}
        </div>
      </div>
    );
  const { billing, invoices, active } = read;
  const paused = !active;
  const current = planOf(billing);
  const subscription = subscriptionOf(billing);
  const subscribed = Boolean(billing.stripe_subscription_id);
  const canceled = subscription.status === "canceling";
  const card = cardOf(billing);
  const currentName = planName(current);
  const plans = axyaPricing.plans;
  return (
    <div className="flex flex-col gap-8">
      {paused && <BillingPaused />}
      {state.notice && (
        <Alert tone="neutral" title="Arranged by hand" onDismiss={() => state.setNotice("")}>
          {state.notice}
        </Alert>
      )}
      <SettingGroup title="Your plan">
        <div className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-3 py-4", settingRow)}>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex items-center gap-2">
              <span className="text-[22px] font-semibold leading-tight tracking-[-0.02em]">{currentName}</span>
              <Badge tone={subscription.status === "past-due" ? "danger" : canceled ? "warning" : "success"}>{subscription.status === "past-due" ? "Past due" : canceled ? "Ends soon" : "Active"}</Badge>
            </p>
            <p className="muted type-small tabular-nums">
              {subscribed && subscription.price > 0
                ? `${formatMoney(subscription.price)} a ${subscription.interval}${subscription.renewsOn ? `, ${canceled ? "ends" : "renews"} on ${subscription.renewsOn}` : ""}`
                : current === "free"
                  ? "No card needed."
                  : "Arranged for you, so nothing is billed."}
            </p>
          </div>
          {subscribed &&
            !paused &&
            (canceled ? (
              <Button onClick={state.resume}>Resume plan</Button>
            ) : (
              <Button variant="quiet" tone="failure" onClick={() => setCanceling(true)}>
                Cancel plan
              </Button>
            ))}
        </div>
        <SettingRow label="Payment method" description={card ? `${cardBrand(card.brand)} ending in ${card.last4}` : "No card on file."}>
          {billing.stripe_customer_id && !paused && (
            <Button onClick={() => void state.manage()}>
              Manage in Stripe
            </Button>
          )}
        </SettingRow>
        {!paused && <StudentPricingRow />}
      </SettingGroup>

      <section className="flex min-w-0 flex-col gap-3" aria-labelledby="axya-billing-plans">
        <SettingGroupHeading
          id="axya-billing-plans"
          title="Plans"
          description="Prices in US dollars."
          end={<Segmented label="Billing period" size="sm" value={period} onChange={setPeriod} options={[{ value: "monthly", label: "Monthly" }, { value: "annual", label: "Annual" }]} />}
        />
        <div className="grid gap-3 @min-[560px]/section:grid-cols-2">
          {plans.map((plan) => {
            const isCurrent = plan.id === current;
            const price = period === "annual" ? (plan.annual ?? plan.monthly) : plan.monthly;
            const priceId = state.priceFor(plan.id, period);
            const higher = (RANK[plan.id] ?? 0) > (RANK[current] ?? 0);
            return (
              <article
                key={plan.id}
                aria-label={`${plan.name}${isCurrent ? ", your plan" : ""}`}
                className="flex min-w-0 flex-col gap-4 rounded-(--radius-card) border border-line bg-card p-5 data-current:border-[color-mix(in_oklch,var(--accent)_60%,var(--line))] data-current:shadow-[inset_0_0_0_1px_color-mix(in_oklch,var(--accent)_35%,transparent)]"
                data-current={isCurrent || undefined}
              >
                <header className="flex min-w-0 items-center justify-between gap-2">
                  <h4 className="type-base font-semibold">{plan.name}</h4>
                  {isCurrent ? <Badge tone="accent">Your plan</Badge> : plan.recommended ? <Badge>Recommended</Badge> : null}
                </header>
                <div className="flex flex-col gap-1">
                  <p className="flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-[28px] font-semibold leading-none tracking-[-0.03em]">{formatMoney(price)}</span>
                    <span className="muted type-small">a month</span>
                  </p>
                  <p className="muted type-tiny tabular-nums">{price === 0 ? "No card needed" : period === "annual" ? `${formatMoney(price * 12)} billed once a year` : "Billed each month"}</p>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {(plan.highlights ?? []).slice(0, 4).map((line) => (
                    <li key={line} className="flex items-start gap-2 type-small">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
                      <span className="min-w-0">{line}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-1">
                  {isCurrent ? null : paused && plan.monthly > 0 ? (
                    <p className="muted type-small">Coming soon</p>
                  ) : plan.monthly === 0 ? (
                    subscribed && !paused && <p className="muted type-small">Cancel your plan to return to Free.</p>
                  ) : priceId ? (
                    <BusyButton variant={higher ? "primary" : "raised"} className="w-full" state={state.pending === plan.id ? "busy" : "idle"} busyLabel="Opening checkout" onClick={() => void state.choose(plan.id, period)}>
                      {higher ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}
                    </BusyButton>
                  ) : (
                    <Link href={entryHref("axya-contact")} className="link type-small">
                      Ask us about {plan.name}
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {axyaPricing.contact && (
          <div className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3 py-3", settingGroup)}>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="type-small font-medium">{axyaPricing.contact.name}</p>
              <p className="muted type-tiny text-pretty">{axyaPricing.contact.description}</p>
            </div>
            <Link href={entryHref("axya-contact")} className="link type-small">
              {axyaPricing.contact.cta}
            </Link>
          </div>
        )}
      </section>

      {(!paused || invoices.length > 0) && (
      <SettingGroup title="Invoices">
        {invoices.length === 0 ? (
          <p className={cn("muted px-3 py-3 type-small", settingRow)}>No invoices yet.</p>
        ) : (
          invoices.map((invoice) => (
            <SettingRow key={invoice.id} label={<span className="tabular-nums">{invoice.date}</span>} description={<span className="tabular-nums">{invoice.number}</span>}>
              <span className="type-small font-medium tabular-nums">{formatMoney(invoice.amount)}</span>
              <Badge tone={invoice.status === "paid" ? "neutral" : invoice.status === "failed" ? "danger" : "warning"}>{invoice.status === "paid" ? "Paid" : invoice.status === "failed" ? "Failed" : invoice.status === "refunded" ? "Refunded" : "Open"}</Badge>
              {invoice.url ? (
                <a className="link type-small" href={invoice.url} target="_blank" rel="noreferrer">
                  View
                </a>
              ) : null}
            </SettingRow>
          ))
        )}
      </SettingGroup>
      )}
      <ConfirmDialog
        open={canceling}
        onClose={() => setCanceling(false)}
        onConfirm={state.cancel}
        title={`Cancel ${currentName}?`}
        description={`${currentName} stays active until ${subscription.renewsOn || "the end of this period"}. After that the account returns to Free, and you can resume any time before then.`}
        confirmLabel="Cancel plan"
        cancelLabel="Keep plan"
        destructive
      />
    </div>
  );
}

/* A product's plan dialog: BillingOverview (plan, card, invoices), and Change plan swaps the body for PricingPlans with the current plan marked. The plan, card, and invoices are always the signed-in account's; samples a host passes are not shown. */
export function BillingDialog({ open, onClose, product, pricing, usage, resetsIn }: BillingProps & { open: boolean; onClose: () => void; account?: unknown }) {
  const state = useBillingState({ open });
  const close = () => {
    onClose();
    state.setView("billing");
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title={state.view === "plans" ? "Change plan" : "Billing"}
      size="lg"
      headerExtra={
        state.view === "plans" ? (
          <Button variant="quiet" onClick={() => state.setView("billing")}>
            <ArrowLeft aria-hidden="true" />
            Billing
          </Button>
        ) : undefined
      }
    >
      <ScrollFade className="min-h-0 flex-1">
        <div className="flex flex-col gap-4 p-5">
          <BillingBody state={state} product={product} pricing={pricing} usage={usage} resetsIn={resetsIn} />
        </div>
      </ScrollFade>
    </Modal>
  );
}
