"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useMemo, useState } from "react";
import { Inbox, Mail, Send } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { BarChart } from "@razzui/ui/charts/BarChart";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { DescriptionList } from "@razzui/ui/data-display/DescriptionList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge, type BadgeTone } from "@razzui/ui/feedback/Badge";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { StatusDot } from "@razzui/ui/feedback/StatusDot";
import { toast } from "@razzui/ui/feedback/Toast";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Input } from "@razzui/ui/inputs/Input";
import { Pagination } from "@razzui/ui/navigation/Pagination";
import { Select } from "@razzui/ui/pickers/Select";
import { adminApi, type AdminMail as MailSettings } from "@/lib/api/admin";
import { adminMailApi, MAIL_EVENT_TYPES, type MailEvent, type MailEventType, type MailSuppression } from "@/lib/api/admin-mail";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { AdminLink, AdminPage, AdminSection, FigureGrid, formatCount, reasonOf, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const EVENT_NAMES: Record<MailEventType, string> = {
  sent: "Sent",
  delivered: "Delivered",
  delivery_delayed: "Delayed",
  bounced: "Bounced",
  complained: "Marked as spam",
  opened: "Opened",
  clicked: "Clicked",
  failed: "Failed",
  suppressed: "Suppressed",
};

/* Colour only where it means something: what reached the inbox, what is waiting, what went wrong. */
const EVENT_TONES: Record<MailEventType, BadgeTone> = {
  sent: "neutral",
  delivered: "success",
  delivery_delayed: "warning",
  bounced: "failure",
  complained: "failure",
  opened: "blue",
  clicked: "blue",
  failed: "failure",
  suppressed: "warning",
};

const REASONS: Record<MailSuppression["reason"], string> = { bounced: "Bounced for good", complained: "Marked as spam", suppressed: "Suppressed by Resend" };

const percent = (value: number | null) => (value === null ? "None yet" : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 0.1 ? 1 : 0 }).format(value * 100)}%`);

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/* What happens to a message to the administrator's own address on this server, in words. */
function deliveryText(mail: MailSettings) {
  if (mail.delivery === "send") return "Sent through Resend.";
  if (mail.delivery === "log") return "Written to the server log instead.";
  return mail.configured ? "Dropped: this address cannot receive mail." : "Dropped: RESEND_API_KEY is not set.";
}

/* A search box's text, settled for a moment before it is sent. */
function useSettled(value: string, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/* Mail: whether it is set up and where a message to the operator goes, then what Resend reported through its webhook (counts and rates over a window, deliveries and bounces by day, every event with its address and subject), and the addresses mail is held back from because they bounced for good, reported spam, or were suppressed, each of which can be lifted. Clicked links are shown without their query strings, which the server never keeps. */
export function AdminMail() {
  const { me } = useAdmin();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [type, setType] = useState<"all" | MailEventType>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [heldSearch, setHeldSearch] = useState("");
  const [heldPage, setHeldPage] = useState(1);
  const [sending, setSending] = useState(false);
  const [lifting, setLifting] = useState<string | null>(null);
  const q = useSettled(search);
  const heldQ = useSettled(heldSearch);

  const settings = useAdminRead((signal) => adminApi.mail(signal));
  const summary = useAdminRead((signal) => adminMailApi.summary(Number(days), signal), days);
  const events = useAdminRead((signal) => adminMailApi.events({ type: type === "all" ? undefined : type, q: q || undefined, page, limit: 50 }, signal), `${type}|${q}|${page}`);
  const held = useAdminRead((signal) => adminMailApi.suppressions({ q: heldQ || undefined, page: heldPage, limit: 25 }, signal), `${heldQ}|${heldPage}`);

  const sendTest = async () => {
    setSending(true);
    try {
      const answer = await adminApi.testMail();
      toast(
        answer.handled
          ? { title: answer.delivery === "send" ? "Test message sent" : "Test message logged", description: answer.delivery === "send" ? `Check ${me.email}.` : "This server writes mail to its log instead of sending it.", tone: "success" }
          : { title: "The test message did not go", description: deliveryText(answer), tone: "failure" },
      );
      if (answer.handled && answer.delivery === "send") setTimeout(() => (summary.reload(), events.reload()), 4000);
    } catch (reason) {
      toast({ title: "Could not send the test message", description: reasonOf(reason), tone: "failure" });
    } finally {
      setSending(false);
    }
  };

  const lift = async (address: string) => {
    setLifting(address);
    try {
      await adminMailApi.lift(address);
      toast({ title: "Mail goes to this address again", description: address, tone: "success" });
      held.reload();
      summary.reload();
    } catch (reason) {
      toast({ title: "Could not lift it", description: reasonOf(reason), tone: "failure" });
    } finally {
      setLifting(null);
    }
  };

  const data = summary.data;
  const loading = !data;
  const series = data?.series ?? [];
  const sentInWindow = data?.counts.sent ?? 0;

  const eventColumns: DataTableColumn<MailEvent>[] = useMemo(
    () => [
      { id: "type", header: "What", value: (row) => EVENT_NAMES[row.type], width: 150, cell: (row) => <Badge tone={EVENT_TONES[row.type]}>{EVENT_NAMES[row.type]}</Badge> },
      { id: "recipient", header: "To", value: (row) => row.recipient, width: 240, cell: (row) => <Clamp className="type-small">{row.recipient || "Unknown"}</Clamp> },
      {
        id: "subject",
        header: "Message",
        value: (row) => row.subject,
        grow: true,
        minWidth: 240,
        cell: (row) => (
          <span className="flex min-w-0 flex-col">
            <Clamp className="type-small">{row.subject || "No subject"}</Clamp>
            {row.detail && <Clamp className="muted type-tiny">{row.detail}</Clamp>}
          </span>
        ),
      },
      { id: "when", header: "When", value: (row) => new Date(row.occurred_at), width: 130, cell: (row) => <RelativeTime value={row.occurred_at} className="type-small" /> },
    ],
    [],
  );

  const heldColumns: DataTableColumn<MailSuppression>[] = useMemo(
    () => [
      {
        id: "address",
        header: "Address",
        value: (row) => row.address,
        grow: true,
        minWidth: 220,
        cell: (row) => (row.person ? <AdminLink to={`/people/${row.person.id}`}>{row.address}</AdminLink> : <Clamp className="type-small">{row.address}</Clamp>),
      },
      {
        id: "reason",
        header: "Why",
        value: (row) => REASONS[row.reason] ?? row.reason,
        width: 260,
        cell: (row) => (
          <span className="flex min-w-0 flex-col">
            <span className="type-small">{REASONS[row.reason] ?? row.reason}</span>
            {row.detail && <Clamp className="muted type-tiny">{row.detail}</Clamp>}
          </span>
        ),
      },
      { id: "since", header: "Since", value: (row) => new Date(row.created_at), width: 120, cell: (row) => <RelativeTime value={row.created_at} className="type-small" /> },
      {
        id: "lift",
        header: "",
        value: () => "",
        width: 96,
        cell: (row) => (
          <Button variant="quiet" onClick={() => void lift(row.address)} disabled={lifting === row.address}>
            {lifting === row.address ? "Lifting" : "Lift"}
          </Button>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `lift` only reads state through its argument and the reloads, which are stable.
    [lifting],
  );

  const eventRows = events.data?.events ?? [];
  const heldRows = held.data?.suppressions ?? [];
  const eventPages = events.data ? Math.max(1, Math.ceil(events.data.total / events.data.limit)) : 1;
  const heldPages = held.data ? Math.max(1, Math.ceil(held.data.total / held.data.limit)) : 1;

  return (
    <AdminPage title="Mail" description="Whether mail leaves the server, and what happened to each message after it did.">
      <AdminSection
        id="settings"
        title="Sending"
        description={settings.data ? (settings.data.configured ? "Set up with Resend." : "Not set up: no mail leaves this server.") : "Whether the server can send mail."}
        aside={
          <Button variant="raised" onClick={() => void sendTest()} disabled={sending || !settings.data}>
            <Send />
            {sending ? "Sending" : "Send me a test message"}
          </Button>
        }
        source={`The test message goes to ${me.email} only; the route cannot address anyone else.`}
      >
        {settings.state === "error" && !settings.data ? (
          <LoadFailure what="the mail settings" reason={settings.error} onRetry={settings.reload} size="panel" />
        ) : (
          <DescriptionList
            columns={2}
            loading={!settings.data || !data}
            items={[
              { term: "Provider key", description: settings.data ? <StatusDot tone={settings.data.configured ? "success" : "warning"} label={settings.data.configured ? "Set" : "Not set"} /> : null },
              { term: "Sent from", description: settings.data?.from },
              { term: "A message to you", description: settings.data ? deliveryText(settings.data) : null },
              {
                term: "Delivery reports",
                description: data ? (
                  data.webhook_configured ? (
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                      <StatusDot tone="success" label={data.last_event_at ? "Set, last heard" : "Set, nothing heard yet"} />
                      {data.last_event_at && <RelativeTime value={data.last_event_at} />}
                    </span>
                  ) : (
                    <StatusDot tone="warning" label="RESEND_WEBHOOK_SECRET is not set" />
                  )
                ) : null,
              },
            ]}
          />
        )}
      </AdminSection>

      <AdminSection
        id="delivery"
        title="Delivery"
        description={data ? `${formatCount(sentInWindow)} messages sent in the last ${data.days} days, in UTC.` : "What Resend reported, by day."}
        aside={<TabStrip label="Window" size="sm" value={days} onChange={(next) => setDays(next)} items={tabItems([{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }] as const)} />}
        source={data ? `From Resend's webhook, kept ${data.kept_days} days. Bounces count against messages sent; spam reports and opens against messages delivered.` : undefined}
      >
        {summary.state === "error" && !data ? (
          <LoadFailure what="the delivery numbers" reason={summary.error} onRetry={summary.reload} size="panel" />
        ) : (
          <>
            <FigureGrid
              label="Delivery"
              loading={loading}
              min={160}
              items={[
                { label: "Delivered", value: percent(data?.rates.delivered ?? null), note: data ? `${formatCount(data.counts.delivered)} messages` : undefined },
                { label: "Bounced", value: percent(data?.rates.bounced ?? null), note: data ? `${formatCount(data.counts.bounced)} messages` : undefined },
                { label: "Marked as spam", value: percent(data?.rates.complained ?? null), note: data ? `${formatCount(data.counts.complained)} reports` : undefined },
                { label: "Opened", value: percent(data?.rates.opened ?? null), note: data ? `${formatCount(data.counts.opened)} opens` : undefined },
                { label: "Held back", value: data ? formatCount(data.suppressed) : null, note: "addresses" },
              ]}
            />
            <BarChart
              title="Messages per day"
              hideTitle
              data={series.map((day) => ({ ...day, label: dayLabel(day.day) }))}
              index="label"
              indexLabel="Day"
              layout="grouped"
              labels={false}
              height={220}
              series={[
                { key: "sent", label: "Sent", hue: "gray" },
                { key: "delivered", label: "Delivered", hue: "green" },
                { key: "bounced", label: "Bounced", hue: "red" },
              ]}
              state={loading ? "loading" : sentInWindow + (data?.counts.delivered ?? 0) + (data?.counts.bounced ?? 0) === 0 ? "empty" : "ready"}
              emptyLabel={data?.webhook_configured ? `No mail reported in the last ${data.days} days.` : "Nothing is reported until RESEND_WEBHOOK_SECRET is set."}
            />
          </>
        )}
      </AdminSection>

      <AdminSection
        id="events"
        title="Every event"
        description="Each report from Resend, newest first."
        aside={
          <>
            <Input aria-label="Search events" placeholder="Address or subject" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="w-[240px]" />
            <Select fit aria-label="Which events" value={type} onValueChange={(value) => { setType(value as "all" | MailEventType); setPage(1); }} options={[{ value: "all", label: "Every event" }, ...MAIL_EVENT_TYPES.map((value) => ({ value, label: EVENT_NAMES[value] }))]} />
          </>
        }
        source="Links that were clicked are kept without their query strings, which can carry a sign-in or invitation token."
      >
        <DataTable
          label="Mail events"
          noun={{ one: "event", other: "events" }}
          rows={eventRows}
          rowId={(row) => row.id}
          rowLabel={(row) => `${EVENT_NAMES[row.type]}, ${row.recipient}`}
          columns={eventColumns}
          state={events.state === "loading" ? "loading" : events.state === "error" && !events.data ? "error" : "ready"}
          pageSize={0}
          searchable={false}
          footer={events.data && events.data.total > events.data.limit ? <Pagination page={page} pageCount={eventPages} onPageChange={setPage} total={events.data.total} pageSize={events.data.limit} noun="events" label="Mail event pages" /> : undefined}
          emptyIcon={<Inbox />}
          emptyTitle={q || type !== "all" ? "No events match" : "No mail events yet"}
          emptyDescription={q || type !== "all" ? "Try another address, subject, or kind of event." : "Resend reports each message here once the webhook is set up and mail goes out."}
          errorTitle="Could not load mail events"
          onRetry={events.reload}
        />
      </AdminSection>

      <AdminSection
        id="held"
        title="Held back"
        description="Addresses that get no mail until lifted."
        aside={held.data && (held.data.total > 8 || heldQ) ? <Input aria-label="Search held-back addresses" placeholder="Address" value={heldSearch} onChange={(event) => { setHeldSearch(event.target.value); setHeldPage(1); }} className="w-[220px]" /> : undefined}
        source="An address is held back when it bounces for good, its owner marks the mail as spam, or Resend suppresses it. Lifting it lets sign-in codes and invitations reach it again."
      >
        <DataTable
          label="Held-back addresses"
          noun={{ one: "address", other: "addresses" }}
          rows={heldRows}
          rowId={(row) => row.address}
          rowLabel={(row) => row.address}
          columns={heldColumns}
          state={held.state === "loading" ? "loading" : held.state === "error" && !held.data ? "error" : "ready"}
          pageSize={0}
          searchable={false}
          footer={held.data && held.data.total > held.data.limit ? <Pagination page={heldPage} pageCount={heldPages} onPageChange={setHeldPage} total={held.data.total} pageSize={held.data.limit} noun="addresses" label="Held-back address pages" /> : undefined}
          emptyIcon={<Mail />}
          emptyTitle={heldQ ? "No address matches" : "No addresses held back"}
          emptyDescription={heldQ ? "Try part of another address." : "Addresses that bounce for good or report spam show here."}
          errorTitle="Could not load held-back addresses"
          onRetry={held.reload}
        />
      </AdminSection>
    </AdminPage>
  );
}
