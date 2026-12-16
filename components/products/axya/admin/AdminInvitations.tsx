"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useMemo, useState } from "react";
import { Inbox } from "@razzui/ui/icons";
import { DataTable, type DataTableColumn } from "@razzui/ui/data-display/DataTable";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { adminApi, type AdminInvitation } from "@/lib/api/admin";
import { AdminPage, useAdminRead } from "@/components/products/axya/admin/AdminParts";

/* Invitations to projects and chats, with who sent them, what they are for, and when they run out; the invitation links themselves are never shown. Mail itself has its own page (AdminMail). */
export function AdminInvitations() {
  const [status, setStatus] = useState<"pending" | "all">("pending");
  const invites = useAdminRead((signal) => adminApi.invitations(status, signal), status);

  const columns: DataTableColumn<AdminInvitation>[] = useMemo(
    () => [
      { id: "email", header: "Invited", value: (row) => row.email, grow: true, minWidth: 200 },
      {
        id: "for",
        header: "To",
        value: (row) => row.resource_title ?? "",
        width: 260,
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <Badge tone={row.resource_type === "project" ? "indigo" : "teal"}>{row.resource_type === "project" ? "Project" : "Chat"}</Badge>
            <Clamp className="type-small">{row.resource_title ?? "Deleted"}</Clamp>
          </span>
        ),
      },
      { id: "role", header: "As", value: (row) => row.role ?? "", width: 90, cell: (row) => <span className="type-small">{row.role ? row.role[0].toUpperCase() + row.role.slice(1) : "Member"}</span> },
      { id: "inviter", header: "From", value: (row) => row.inviter.full_name || row.inviter.username, width: 180 },
      { id: "sent", header: "Sent", value: (row) => new Date(row.created_at), width: 130, cell: (row) => <RelativeTime value={row.created_at} className="type-small" /> },
      {
        id: "state",
        header: "State",
        value: (row) => (row.expired ? "Expired" : row.status),
        width: 150,
        cell: (row) =>
          row.expired ? (
            <Badge tone="warning">Expired</Badge>
          ) : row.status === "pending" ? (
            <span className="type-small">{row.expires_at ? <>Ends <RelativeTime value={row.expires_at} /></> : "Pending"}</span>
          ) : (
            <Badge tone={row.status === "accepted" ? "success" : "neutral"}>{row.status[0].toUpperCase() + row.status.slice(1)}</Badge>
          ),
      },
    ],
    [],
  );

  const rows = invites.data?.invitations ?? [];
  return (
    <AdminPage
      title="Invitations"
      description={invites.data ? `${rows.length} ${status === "pending" ? "waiting" : "in all"}${rows.length === 200 ? ", the most recent shown" : ""}, to projects and chats` : "Invitations to projects and chats, and whether they were taken up."}
      actions={<TabStrip label="Which invitations" size="sm" value={status} onChange={setStatus} items={tabItems([{ value: "pending", label: "Waiting" }, { value: "all", label: "All" }] as const)} />}
    >
      <div className="flex flex-col gap-4">
        <DataTable
          label="Invitations"
          noun={{ one: "invitation", other: "invitations" }}
          rows={rows}
          rowId={(row) => row.id}
          rowLabel={(row) => row.email}
          columns={columns}
          state={invites.state === "loading" ? "loading" : invites.state === "error" && !invites.data ? "error" : "ready"}
          pageSize={0}
          searchable={rows.length > 8}
          emptyIcon={<Inbox />}
          emptyTitle={status === "pending" ? "No invitations waiting" : "No invitations yet"}
          emptyDescription="When someone invites a person to a project or a chat, it shows here until it is accepted or runs out."
          errorTitle="Could not load invitations"
          onRetry={invites.reload}
        />
        <p className="muted m-0 type-tiny">From the workspace_invites table. The links in the invitations are never shown here.</p>
      </div>
    </AdminPage>
  );
}
