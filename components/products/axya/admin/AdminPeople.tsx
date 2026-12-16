"use client";

import { useEffect, useMemo, useState } from "react";
import { Users } from "@razzui/ui/icons";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { SearchField } from "@razzui/ui/navigation/SearchResults";
import { Pagination } from "@razzui/ui/navigation/Pagination";
import { Avatar } from "@razzui/ui/people/Avatar";
import { Select } from "@razzui/ui/pickers/Select";
import { adminApi, type AdminPersonRow, type PersonSort } from "@/lib/api/admin";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { AdminPage, formatCount, planHue, planName, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const PAGE_SIZE = 50;

/* Waits until typing pauses before the search reaches the server. */
function useSettled(value: string, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/* Everyone with an account: searched by name, username, or address on the server, filtered by plan, newest first by default. A row opens the person's page. */
export function AdminPeople() {
  const { go } = useAdmin();
  const [query, setQuery] = useState("");
  const [plan, setPlan] = useState("all");
  const [sort, setSort] = useState<PersonSort>("created");
  const [page, setPage] = useState(1);
  const q = useSettled(query.trim());
  const key = JSON.stringify({ q, plan, sort, page });
  const read = useAdminRead((signal) => adminApi.people({ q: q || undefined, plan: plan === "all" ? undefined : plan, sort, page, limit: PAGE_SIZE }, signal), key);
  const data = read.data;
  const plans = data?.plans ?? [];
  const everyone = plans.reduce((sum, row) => sum + row.people, 0);

  const columns: DataTableColumn<AdminPersonRow>[] = useMemo(
    () => [
      {
        id: "person",
        header: "Person",
        value: (row) => row.full_name,
        grow: true,
        minWidth: 240,
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={row.full_name || row.username} src={row.avatar_url ?? undefined} size="sm" aria-hidden="true" role={undefined} />
            <span className="flex min-w-0 flex-col leading-tight">
              <Clamp className="type-small font-medium">{row.full_name || row.username}</Clamp>
              <Clamp className="muted type-tiny">{row.email}</Clamp>
            </span>
          </span>
        ),
      },
      { id: "username", header: "Username", value: (row) => row.username, width: 140 },
      { id: "plan", header: "Plan", value: (row) => planName(row.plan), width: 100, cell: (row) => <Badge tone={planHue(row.plan)}>{planName(row.plan)}</Badge> },
      { id: "two_factor", header: "Two-factor", value: (row) => (row.two_factor_enabled ? "On" : "Off"), width: 110, cell: (row) => (row.two_factor_enabled ? <Badge tone="success">On</Badge> : <span className="muted type-small">Off</span>) },
      { id: "chats", header: "Chats", value: (row) => row.chats, width: 84, align: "end" },
      { id: "projects", header: "Projects", value: (row) => row.projects, width: 92, align: "end" },
      { id: "joined", header: "Joined", value: (row) => new Date(row.created_at), width: 140, cell: (row) => <RelativeTime value={row.created_at} className="type-small" /> },
      { id: "active", header: "Last active", value: (row) => (row.last_active_at ? new Date(row.last_active_at) : null), width: 140, cell: (row) => (row.last_active_at ? <RelativeTime value={row.last_active_at} className="type-small" /> : <span className="muted type-small">Never</span>) },
    ],
    [],
  );

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const filtered = !!q || plan !== "all";

  return (
    <AdminPage
      title="People"
      description={data ? `${formatCount(everyone)} accounts. Open one to see its plan, sessions, two-factor sign-in, usage, and what it holds, as counts and titles.` : "Every account, searchable by name, username, or address."}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField className="min-w-[240px] flex-1" label="Search people" placeholder="Search by name, username, or email" value={query} loading={read.state === "refreshing" && !!q} onChange={(value) => { setQuery(value); setPage(1); }} />
          <Select
            fit
            aria-label="Plan"
            value={plan}
            onValueChange={(value) => { setPlan(value); setPage(1); }}
            options={[{ value: "all", label: `Every plan` }, ...plans.map((row) => ({ value: row.plan, label: `${planName(row.plan)} (${formatCount(row.people)})` }))]}
          />
          <Select
            fit
            aria-label="Order"
            value={sort}
            onValueChange={(value) => { setSort(value as PersonSort); setPage(1); }}
            options={[{ value: "created", label: "Newest first" }, { value: "last_login", label: "Signed in recently" }, { value: "name", label: "By name" }]}
          />
        </div>
        <DataTable
          label="People"
          noun={{ one: "person", other: "people" }}
          rows={data?.people ?? []}
          rowId={(row) => row.id}
          rowLabel={(row) => row.full_name || row.username}
          columns={columns}
          state={read.state === "loading" ? "loading" : read.state === "error" && !data ? "error" : "ready"}
          searchable={false}
          pageSize={0}
          onRowOpen={(row) => go(`/people/${row.id}`)}
          emptyIcon={<Users />}
          emptyTitle={filtered ? "Nobody matches" : "No accounts yet"}
          emptyDescription={filtered ? "Try part of a name, a username, or an address, or choose every plan." : "People appear here when they sign up."}
          errorTitle="Could not load people"
          errorDescription={read.error instanceof Error ? read.error.message : undefined}
          onRetry={read.reload}
        />
        {data && data.total > data.limit && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} total={data.total} pageSize={data.limit} noun="people" label="People pages" />}
      </div>
    </AdminPage>
  );
}
