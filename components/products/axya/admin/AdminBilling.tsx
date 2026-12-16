"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BarChart } from "@razzui/ui/charts/BarChart";
import { BarList } from "@razzui/ui/charts/BarList";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge, type BadgeTone } from "@razzui/ui/feedback/Badge";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { Pagination } from "@razzui/ui/navigation/Pagination";
import { SearchField } from "@razzui/ui/navigation/SearchResults";
import { Select } from "@razzui/ui/pickers/Select";
import { adminInsightsApi, type AdminBilling as Billing, type AdminInvoice, type SubscriptionState } from "@/lib/api/admin-insights";
import { cn } from "@razzui/ui/lib/utils";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { capital, count, formatDay, PersonLink, Row, RowList, settled } from "@/components/products/axya/admin/AdminInsightParts";
import { AdminLink, AdminPage, AdminSection, FigureGrid, formatCount, formatMoney, planHue, planName, useAdminRead } from "@/components/products/axya/admin/AdminParts";
import { ENTITLEMENTS, LIMITS } from "@/components/products/axya/admin/AdminPersonAccess";

const PAGE_SIZE = 25;

const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));

/* Money in its own currency; whole amounts without cents, so a column of prices reads at a glance. */
const money = (amount: number, currency: string) => {
  const whole = Number.isInteger(amount);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return formatMoney(amount, currency) ?? `${amount}`;
  }
};

/* The words for a payment state, with colour only where it means something: the danger hue for money that did not come, the warning hue for money that is waiting. */
function paymentState(status: string, invoices: { status: string }[]): { label: string; tone: BadgeTone } {
  if (status === "payment_action_required") return { label: "Waiting for the bank", tone: "warning" };
  if (status === "payment_failed") return { label: "Payment failed", tone: "failure" };
  if (status === "unpaid") return { label: "Unpaid", tone: "failure" };
  if (status === "incomplete") return { label: "Never completed", tone: "warning" };
  if (status === "past_due") return { label: "Past due", tone: "failure" };
  return invoices.some((invoice) => invoice.status !== "open") ? { label: "Payment failed", tone: "failure" } : { label: "Invoice open", tone: "warning" };
}

const INVOICE_TONES: Record<string, BadgeTone> = {
  paid: "success",
  open: "warning",
  failed: "failure",
  payment_failed: "failure",
  uncollectible: "failure",
  void: "neutral",
  draft: "neutral",
};
const STUDENT_NAMES: Record<string, string> = {
  verified: "Verified",
  pending: "Waiting",
  rejected: "Refused",
  expired: "Expired",
};
const LIMIT_NAMES = new Map(LIMITS.map((limit) => [limit.id, limit.label]));
const ENTITLEMENT_NAMES = new Map(ENTITLEMENTS.map((entitlement) => [entitlement.id, entitlement.label]));

/* "14 Pro, 11 Max, and 4 Ultra" for one state of the subscription table. */
function byPlan(data: Billing | null, state: SubscriptionState) {
  const parts = (data?.subscriptions.by_plan ?? []).filter((row) => row[state] > 0).map((row) => `${formatCount(row[state])} ${planName(row.plan)}`);
  if (parts.length < 2) return parts[0];
  return `${parts.slice(0, -1).join(", ")}${parts.length > 2 ? "," : ""} and ${parts.at(-1)}`;
}

/* What Stripe has told the server, in one sentence: set up or not, how many prices, and its last event. */
function StripeLine({ data }: { data: Billing }) {
  const { stripe } = data;
  if (!stripe.secret_key || !stripe.webhook_secret)
    return (
      <>
        <span className="text-danger">Stripe is not set up on this server, so no payment can be taken.</span> <AdminLink to="/system">See what is missing</AdminLink>
      </>
    );
  const event = stripe.last_event;
  const prices = stripe.prices < stripe.prices_total ? <AdminLink to="/system">{`${stripe.prices} of ${stripe.prices_total} prices`}</AdminLink> : `all ${stripe.prices_total} prices`;
  return (
    <>
      Stripe is set up with {prices}
      {event ? (
        <>
          ; its last event, <code className="[font-family:ui-monospace,monospace] text-[0.92em]">{event.type}</code>
          , came <RelativeTime value={event.received_at} />
          {event.outcome === "failed" ? <span className="text-danger"> and failed on the server</span> : null}.
        </>
      ) : (
        ", and no event from it has arrived yet."
      )}
    </>
  );
}

/* Revenue, subscriptions, payments that need attention, every invoice, students, and plan overrides, read from what Stripe's webhook stored. Nothing on this page asks Stripe, and nothing changes from here: plans change through Stripe, and overrides on a person's page. */
export function AdminBilling() {
  const read = useAdminRead((signal) => adminInsightsApi.billing(signal));
  const data = read.data;
  const loading = read.state === "loading";
  const [view, setView] = useState<"day" | "plan">("day");
  const [picked, setPicked] = useState<string | null>(null);

  if (read.state === "error" && !data)
    return (
      <AdminPage title="Billing">
        <LoadFailure what="billing" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  const currencies = data?.revenue.totals.map((row) => row.currency) ?? [];
  const recurringCurrencies = data?.recurring.totals.map((row) => row.currency) ?? [];
  const all = [...new Set([...currencies, ...recurringCurrencies])];
  const currency = picked && all.includes(picked) ? picked : (all[0] ?? "usd");
  const total = data?.revenue.totals.find((row) => row.currency === currency);
  const recurring = data?.recurring.totals.find((row) => row.currency === currency);
  const days = (data?.revenue.by_day ?? []).map((row) => ({
    label: dayLabel(row.day),
    paid: row.amounts[currency] ?? 0,
  }));
  const plans = (data?.revenue.by_plan ?? []).filter((row) => row.currency === currency);
  const chartState = loading ? "loading" : read.state === "refreshing" ? "refreshing" : "ready";
  const counts = data?.subscriptions.counts;
  const students = new Map((data?.students.by_status ?? []).map((row) => [row.status, row.count]));

  return (
    <AdminPage title="Billing" description={data ? <StripeLine data={data} /> : "What Stripe has told the server about payments and subscriptions."}>
      <AdminSection
        id="revenue"
        title="Revenue"
        aside={
          <>
            {all.length > 1 && (
              <Select
                fit
                aria-label="Currency"
                value={currency}
                onValueChange={setPicked}
                options={all.map((code) => ({
                  value: code,
                  label: code.toUpperCase(),
                }))}
              />
            )}
            <TabStrip
              label="Show revenue"
              size="sm"
              value={view}
              onChange={setView}
              items={tabItems([
                { value: "day", label: "By day" },
                { value: "plan", label: "By plan" },
              ] as const)}
            />
          </>
        }
        source={
          <>
            {view === "day" ? "Paid invoices, by the UTC day they were paid." : "Paid invoices, by the plan each account is on now."} Recurring is each active subscription’s list price, yearly ones as a twelfth
            {data && data.recurring.student_discounted > 0 ? `, before ${count(data.recurring.student_discounted, "student discount")}` : ""}.
          </>
        }
      >
        <div className={cn("transition-opacity duration-(--motion-fade-duration)", read.state === "refreshing" && "opacity-60")}>
          <FigureGrid
            label="Revenue"
            loading={loading}
            min={200}
            items={[
              {
                label: "Paid in 30 days",
                value: money(total?.last_30d ?? 0, currency),
                note: data ? count(total?.invoices_30d ?? 0, "invoice") : undefined,
              },
              {
                label: "Paid this month",
                value: money(total?.this_month ?? 0, currency),
                note: data ? `${count(total?.invoices_month ?? 0, "invoice")} since ${formatDay(data.revenue.month_start, "UTC")}` : undefined,
              },
              {
                label: "Monthly recurring",
                value: money(recurring?.monthly ?? 0, currency),
                note: data ? count(recurring?.subscriptions ?? 0, "active subscription") : undefined,
              },
            ]}
          />
        </div>
        {view === "day" ? (
          <BarChart
            title="Paid per day"
            hideTitle
            data={days}
            index="label"
            indexLabel="Day"
            labels={false}
            height={220}
            format={(value) => money(value, currency)}
            axisFormat={(value) => money(value, currency)}
            series={[{ key: "paid", label: "Paid", hue: "accent" }]}
            state={chartState === "ready" && (total?.last_30d ?? 0) === 0 ? "empty" : chartState}
            emptyLabel="Nothing was paid in the last 30 days."
          />
        ) : (
          <BarList
            title="Paid by plan"
            hideTitle
            items={plans.map((row) => ({
              key: row.plan,
              label: `${planName(row.plan)} (${count(row.invoices, "invoice")})`,
              value: row.amount,
            }))}
            labelHeading="Plan"
            valueHeading="Paid in 30 days"
            format={(value) => money(value, currency)}
            showShare
            hue="accent"
            state={chartState}
            emptyLabel="Nothing was paid in the last 30 days."
          />
        )}
      </AdminSection>

      <AdminSection id="subscriptions" title="Subscriptions" source="From each account's subscription status, and the start and end dates Stripe's webhook stores.">
        <FigureGrid
          label="Subscriptions"
          loading={loading}
          size="medium"
          min={160}
          items={settled(
            [
              {
                label: "Active",
                value: formatCount(counts?.active ?? 0),
                note: byPlan(data, "active"),
              },
              ...(counts?.trialing
                ? [
                    {
                      label: "On a trial",
                      value: formatCount(counts.trialing),
                      note: byPlan(data, "trialing"),
                    },
                  ]
                : []),
              {
                label: "Cancelling",
                value: formatCount(counts?.cancelling ?? 0),
                note: counts?.cancelling ? `${byPlan(data, "cancelling")}, paid to the period's end` : undefined,
              },
              {
                label: "Past due",
                value: <span className={cn(counts?.past_due ? "text-danger" : undefined)}>{formatCount(counts?.past_due ?? 0)}</span>,
                note: byPlan(data, "past_due"),
              },
              ...(counts?.paused
                ? [
                    {
                      label: "Paused",
                      value: formatCount(counts.paused),
                      note: byPlan(data, "paused"),
                    },
                  ]
                : []),
              {
                label: "New in 30 days",
                value: formatCount(data?.subscriptions.new_30d ?? 0),
              },
              {
                label: "Cancelled in 30 days",
                value: formatCount(data?.subscriptions.cancelled_30d ?? 0),
                note: `${formatCount(counts?.cancelled ?? 0)} cancelled in all`,
              },
            ] as { label: string; value: ReactNode; note?: ReactNode }[],
            !!data,
          )}
        />
      </AdminSection>

      <AdminSection id="attention" title="Payments that need attention" source="Accounts past due, and invoices from the last 90 days that were not paid. A payment Stripe retries and collects turns the invoice to paid.">
        <RowList label="Payments that need attention" loading={loading} empty="No failed payments in the last 90 days, and nobody is past due.">
          {(data?.attention ?? []).map((row) => {
            const state = paymentState(row.status, row.invoices);
            const latest = row.invoices[0];
            return (
              <Row
                key={row.person.id}
                lead={<PersonLink person={row.person} />}
                end={
                  <>
                    {latest && <span className="tabular-nums font-medium">{money(latest.amount, latest.currency)}</span>}
                    {row.since && (
                      <span className="muted whitespace-nowrap">
                        Since <RelativeTime value={row.since} />
                      </span>
                    )}
                  </>
                }
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2 type-small">
                  <Badge tone={planHue(row.person.plan)}>{planName(row.person.plan)}</Badge>
                  <Badge tone={state.tone}>{state.label}</Badge>
                  {latest ? (
                    <span className="muted whitespace-nowrap tabular-nums">
                      {latest.number}
                      {row.invoices.length > 1 ? ` and ${count(row.invoices.length - 1, "other")}` : ""}
                    </span>
                  ) : (
                    <span className="muted">No unpaid invoice on record</span>
                  )}
                </span>
              </Row>
            );
          })}
        </RowList>
      </AdminSection>

      <Invoices />

      <div className="grid gap-10 @min-[960px]/content:grid-cols-2 @min-[960px]/content:gap-12">
        <AdminSection id="students" title="Students" source="From student_verifications. Only the outcome and its dates are kept, never what the verifier saw.">
          <FigureGrid
            label="Student verifications"
            loading={loading}
            size="medium"
            min={120}
            items={["verified", "pending", "rejected", "expired"].map((status) => ({
              label: STUDENT_NAMES[status],
              value: formatCount(students.get(status) ?? 0),
            }))}
          />
          <RowList label="People with the student price" loading={loading} skeletons={1} empty="Nobody has the student price right now.">
            {(data?.students.discounted ?? []).map((row) => (
              <Row key={row.person.id} lead={<PersonLink person={row.person} />} end={row.expires_at ? <span className="muted whitespace-nowrap">Until {formatDay(row.expires_at)}</span> : null} />
            ))}
          </RowList>
        </AdminSection>

        <AdminSection id="overrides" title="Plan overrides in force" source="Set on a person's page. An override past its end date stops counting and is not listed.">
          <RowList label="Plan overrides in force" loading={loading} skeletons={1} empty="No plan overrides in force.">
            {(data?.overrides ?? []).map((row) => (
              <Row key={row.person.id} lead={<PersonLink person={row.person} />} end={<span className="muted whitespace-nowrap">{row.expires_at ? `Until ${formatDay(row.expires_at)}` : "No end date"}</span>}>
                <span className="type-small">{overrideWords(row.limits, row.entitlements)}</span>
                <span className="muted type-tiny">{row.set_by ? `Set by ${row.set_by}` : "Set outside the panel"}</span>
              </Row>
            ))}
          </RowList>
        </AdminSection>
      </div>
    </AdminPage>
  );
}

/* What an override changes, by name when it is one or two things and by count when it is more. */
function overrideWords(limits: string[], entitlements: string[]): ReactNode {
  const names = [...limits.map((id) => LIMIT_NAMES.get(id) ?? capital(id)), ...entitlements.map((id) => ENTITLEMENT_NAMES.get(id) ?? capital(id))];
  if (names.length <= 3) return names.join(", ");
  return [limits.length ? count(limits.length, "limit") : null, entitlements.length ? count(entitlements.length, "entitlement") : null].filter(Boolean).join(" and ");
}

/* Waits until typing pauses before the search reaches the server. */
function useSettled(value: string, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/* Every invoice, newest first, searched by invoice number or person on the server and filtered by status. A row opens the person's page. */
function Invoices() {
  const { go } = useAdmin();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const q = useSettled(query.trim());
  const read = useAdminRead(
    (signal) =>
      adminInsightsApi.invoices(
        {
          q: q || undefined,
          status: status === "all" ? undefined : status,
          page,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    JSON.stringify({ q, status, page }),
  );
  const data = read.data;

  const columns: DataTableColumn<AdminInvoice>[] = useMemo(
    () => [
      {
        id: "number",
        header: "Invoice",
        value: (row) => row.number,
        width: 230,
        cell: (row) => <span className="type-small tabular-nums whitespace-nowrap">{row.number}</span>,
      },
      {
        id: "person",
        header: "Person",
        value: (row) => row.person.full_name,
        grow: true,
        minWidth: 240,
        cell: (row) => <PersonLink person={row.person} />,
      },
      {
        id: "plan",
        header: "Plan now",
        value: (row) => planName(row.person.plan),
        width: 110,
        cell: (row) => <Badge tone={planHue(row.person.plan)}>{planName(row.person.plan)}</Badge>,
      },
      {
        id: "amount",
        header: "Amount",
        value: (row) => row.amount,
        width: 110,
        align: "end",
        cell: (row) => <span className="tabular-nums">{money(row.amount, row.currency)}</span>,
      },
      {
        id: "status",
        header: "Status",
        value: (row) => row.status,
        width: 110,
        cell: (row) => <Badge tone={INVOICE_TONES[row.status] ?? "neutral"}>{capital(row.status)}</Badge>,
      },
      {
        id: "date",
        header: "Date",
        value: (row) => new Date(row.invoice_date),
        width: 130,
        cell: (row) => <span className="type-small whitespace-nowrap">{formatDay(row.invoice_date)}</span>,
      },
    ],
    [],
  );

  const filtered = !!q || status !== "all";
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <AdminSection id="invoices" title="Invoices" source="From the invoices table, as Stripe's webhook wrote each one. An invoice does not record its plan, so the plan shown is the account's plan now.">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            className="min-w-[240px] flex-1"
            label="Search invoices"
            placeholder="Search by invoice number, name, or email"
            value={query}
            loading={read.state === "refreshing" && !!q}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
          />
          <Select
            fit
            aria-label="Status"
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
            options={[
              { value: "all", label: "Every status" },
              ...(data?.statuses ?? []).map((row) => ({
                value: row.status,
                label: `${capital(row.status)} (${formatCount(row.count)})`,
              })),
            ]}
          />
        </div>
        <DataTable
          label="Invoices"
          noun={{ one: "invoice", other: "invoices" }}
          rows={data?.invoices ?? []}
          rowId={(row) => row.id}
          rowLabel={(row) => row.number}
          columns={columns}
          state={read.state === "loading" ? "loading" : read.state === "error" && !data ? "error" : "ready"}
          searchable={false}
          pageSize={0}
          onRowOpen={(row) => go(`/people/${row.person.id}`)}
          emptyTitle={filtered ? "No invoice matches" : "No invoices yet"}
          emptyDescription={filtered ? "Try part of an invoice number, a name, or an address, or choose every status." : "Invoices appear here when Stripe reports a payment."}
          errorTitle="Could not load invoices"
          errorDescription={read.error instanceof Error ? read.error.message : undefined}
          onRetry={read.reload}
        />
        {data && data.total > data.limit && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} total={data.total} pageSize={data.limit} noun="invoices" label="Invoice pages" />}
      </div>
    </AdminSection>
  );
}
