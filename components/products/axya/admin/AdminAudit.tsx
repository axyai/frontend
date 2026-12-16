"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useEffect, useMemo, useState } from "react";
import { ScrollText } from "@razzui/ui/icons";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { JsonViewer } from "@razzui/ui/data-display/JsonViewer";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Input } from "@razzui/ui/inputs/Input";
import { Pagination } from "@razzui/ui/navigation/Pagination";
import { DateRangePicker } from "@razzui/ui/pickers/DateRangePicker";
import { Select } from "@razzui/ui/pickers/Select";
import { adminApi, type AuditEntry, type AuditOutcome } from "@/lib/api/admin";
import type { DateRange } from "@razzui/ui/lib/date";
import { AdminPage, formatCount, useAdminRead } from "@/components/products/axya/admin/AdminParts";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";

const PAGE_SIZE = 50;

/* Each recorded action in words; an action this list does not know reads as its own name. */
const ACTIONS: Record<string, string> = {
  "admin.access_refused": "Tried to open the panel",
  "admin.confirm": "Confirmed with a code",
  "admin.person.view": "Opened an account",
  "admin.person.session.end": "Ended a session",
  "admin.person.session.end_all": "Ended every session",
  "admin.person.two_factor.reset": "Reset two-factor sign-in",
  "admin.person.delete": "Deleted an account",
  "admin.access.update": "Changed who may sign up",
  "admin.platform_ai.update": "Turned Platform AI on or off",
  "admin.mail.test": "Sent a test message",
};
const actionName = (action: string) => ACTIONS[action] ?? action;
const OUTCOME: Record<AuditOutcome, { label: string; tone: "success" | "warning" | "failure" }> = {
  done: { label: "Done", tone: "success" },
  refused: { label: "Refused", tone: "warning" },
  failed: { label: "Failed", tone: "failure" },
};

const iso = (date: { year: number; month: number; day: number }, plusDays = 0) => new Date(Date.UTC(date.year, date.month - 1, date.day + plusDays)).toISOString();

function useSettled(value: string, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/* What changed, before beside after, and the rest of the row: why it was refused, the details kept, and the browser it came from. Secrets are removed before a row is written, so nothing here can hold one. */
function EntryDetails({ entry }: { entry: AuditEntry }) {
  const hasChange = entry.before !== null || entry.after !== null;
  return (
    <div className="flex flex-col gap-3 px-1 py-3">
      {entry.reason && (
        <p className="m-0 type-small">
          <span className="muted">Why: </span>
          {entry.reason}
        </p>
      )}
      {hasChange && (
        <div className="grid gap-3 @min-[720px]/content:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="muted type-tiny">Before</span>
            {entry.before === null ? <span className="muted type-small">Nothing</span> : <JsonViewer value={entry.before as never} label="Before" toolbar={false} defaultExpandDepth={3} />}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="muted type-tiny">After</span>
            {entry.after === null ? <span className="muted type-small">Nothing</span> : <JsonViewer value={entry.after as never} label="After" toolbar={false} defaultExpandDepth={3} />}
          </div>
        </div>
      )}
      {entry.details && <JsonViewer value={entry.details as never} label="Details" toolbar={false} defaultExpandDepth={2} />}
      <p className="muted m-0 type-tiny">
        {entry.target.type}
        {entry.target.id ? ` ${entry.target.id}` : ""}, {entry.user_agent ?? "No browser recorded"}, {new Date(entry.at).toISOString()}
      </p>
    </div>
  );
}

/* Every action taken in the panel, and every attempt to open it by someone who may not: newest first, filtered by who, what, how it ended, and when. A row opens to show the state before and after. */
export function AdminAudit() {
  const { go } = useAdmin();
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("all");
  const [outcome, setOutcome] = useState<"all" | AuditOutcome>("all");
  const [range, setRange] = useState<DateRange | null>(null);
  const [page, setPage] = useState(1);
  const who = useSettled(actor.trim());
  const query = {
    actor: who || undefined,
    action: action === "all" ? undefined : action,
    outcome: outcome === "all" ? undefined : outcome,
    from: range ? iso(range.start) : undefined,
    to: range ? iso(range.end, 1) : undefined,
    page,
    limit: PAGE_SIZE,
  };
  const read = useAdminRead((signal) => adminApi.audit(query, signal), JSON.stringify(query));
  const data = read.data;
  const filtered = !!who || action !== "all" || outcome !== "all" || !!range;

  const columns: DataTableColumn<AuditEntry>[] = useMemo(
    () => [
      { id: "at", header: "When", value: (row) => new Date(row.at), width: 150, cell: (row) => <RelativeTime value={row.at} className="type-small" absoluteAfterDays={2} /> },
      { id: "actor", header: "Who", value: (row) => row.actor?.email ?? "Signed out", width: 220, cell: (row) => <Clamp className="type-small">{row.actor?.email ?? <span className="muted">Signed out</span>}</Clamp> },
      { id: "action", header: "Did", value: (row) => actionName(row.action), grow: true, minWidth: 220, cell: (row) => <Clamp className="type-small font-medium">{actionName(row.action)}</Clamp> },
      {
        id: "target",
        header: "To",
        value: (row) => row.target.label ?? row.target.id ?? "",
        width: 260,
        cell: (row) =>
          row.target.type === "user" && row.target.id && row.action !== "admin.person.delete" ? (
            <button type="button" className="min-w-0 cursor-pointer border-0 bg-transparent p-0 text-start text-foreground underline decoration-[color-mix(in_oklch,var(--foreground)_30%,transparent)] underline-offset-[3px] hover:decoration-current" onClick={(event) => { event.stopPropagation(); go(`/people/${row.target.id}`); }}>
              <Clamp className="type-small">{row.target.label ?? row.target.id}</Clamp>
            </button>
          ) : (
            <Clamp className="muted type-small">{row.target.label ?? row.target.id ?? row.target.type}</Clamp>
          ),
      },
      { id: "outcome", header: "Result", value: (row) => OUTCOME[row.outcome]?.label ?? row.outcome, width: 100, cell: (row) => <Badge tone={OUTCOME[row.outcome]?.tone ?? "neutral"}>{OUTCOME[row.outcome]?.label ?? row.outcome}</Badge> },
      { id: "ip", header: "From", value: (row) => row.ip_address ?? "", width: 140, cell: (row) => <span className="[font-family:ui-monospace,monospace] type-tiny">{row.ip_address ?? "Unknown"}</span> },
    ],
    [go],
  );

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <AdminPage title="Audit log" description="Every change made in this panel, every account opened, and every refused attempt to open it, with who, from where, and the state before and after. Secrets are removed before a row is written.">
      <div className="flex flex-col gap-4">
        <div className="grid gap-2 @min-[900px]/content:grid-cols-[minmax(0,1fr)_auto_300px]">
          <Input aria-label="Who" placeholder="Who: part of an address, or an account id" value={actor} onChange={(event) => { setActor(event.target.value); setPage(1); }} />
          <Select fit aria-label="What" value={action} onValueChange={(value) => { setAction(value); setPage(1); }} options={[{ value: "all", label: "Every action" }, ...(data?.actions ?? []).map((row) => ({ value: row.action, label: `${actionName(row.action)} (${formatCount(row.count)})` }))]} />
          <DateRangePicker aria-label="When" value={range} onChange={(next) => { setRange(next); setPage(1); }} months={2} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TabStrip label="Result" size="sm" value={outcome} onChange={(next) => { setOutcome(next); setPage(1); }} items={tabItems([{ value: "all", label: "Every result" }, { value: "done", label: "Done" }, { value: "refused", label: "Refused" }, { value: "failed", label: "Failed" }] as const)} />
        </div>
        <DataTable
          label="Audit log"
          noun={{ one: "entry", other: "entries" }}
          rows={data?.entries ?? []}
          rowId={(row) => row.id}
          rowLabel={(row) => actionName(row.action)}
          columns={columns}
          state={read.state === "loading" ? "loading" : read.state === "error" && !data ? "error" : "ready"}
          pageSize={0}
          searchable={false}
          footer={data && data.total > data.limit ? <Pagination page={page} pageCount={pageCount} onPageChange={setPage} total={data.total} pageSize={data.limit} noun="entries" label="Audit log pages" /> : undefined}
          renderDetails={(row) => <EntryDetails entry={row} />}
          emptyIcon={<ScrollText />}
          emptyTitle={filtered ? "Nothing matches" : "Nothing recorded yet"}
          emptyDescription={filtered ? "Widen the dates, or clear a filter." : "Each change made here, and each refused attempt to open the panel, is written down as it happens."}
          errorTitle="Could not load the audit log"
          onRetry={read.reload}
        />
      </div>
    </AdminPage>
  );
}
