"use client";

import { useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Avatar } from "@razzui/ui/people/Avatar";
import { adminApi, type AdminAdmin, type AdminAdmins as Admins } from "@/lib/api/admin";
import { AdminSection, reasonOf, useAdminRead } from "@/components/products/axya/admin/AdminParts";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";

/* Who runs the panel: the root administrator (the address in ADMIN_EMAIL, who cannot be removed) and the people it made administrators. Only the root administrator grants and revokes, with a fresh authenticator code, and each change is written to the audit log; an administrator it granted sees the list and everything else in the panel, and cannot change who may sign up, Platform AI, or another administrator's account. */
export function AdminAdminsSection() {
  const admin = useAdmin();
  const read = useAdminRead((signal) => adminApi.admins(signal));
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<AdminAdmin | null>(null);
  const root = admin.me.role === "root";
  const data: Admins | null = read.data;
  const grant = async () => {
    setBusy(true);
    try {
      const done = await admin.sensitive("Making someone an administrator", () => adminApi.grantAdmin(email.trim()));
      if (done) {
        setEmail("");
        read.reload();
        toast({ title: "Administrator added", description: "They can open the panel from their next request.", tone: "success" });
      }
    } catch (reason) {
      toast({ title: "Could not add the administrator", description: reasonOf(reason), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (person: AdminAdmin) => {
    try {
      const done = await admin.sensitive("Removing an administrator", () => adminApi.revokeAdmin(person.id));
      if (done) {
        read.reload();
        toast({ title: "Administrator removed", description: `${person.full_name || person.email} can no longer open the panel.`, tone: "success" });
      }
    } catch (reason) {
      toast({ title: "Could not remove the administrator", description: reasonOf(reason), tone: "failure" });
    }
  };
  return (
    <AdminSection
      id="administrators"
      title="Administrators"
      description={root ? "People who can open this panel. Only you, the root administrator, can add or remove them; add one by the address of their existing account." : "People who can open this panel. Only the root administrator can add or remove them."}
    >
      {read.state === "error" && !data ? (
        <LoadFailure what="the administrators" reason={read.error} onRetry={read.reload} />
      ) : !data ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <ul aria-label="Administrators" className="m-0 flex list-none flex-col overflow-hidden rounded-(--radius-surface) border border-line p-0 [&>li+li]:border-t [&>li+li]:border-t-line">
          {data.root && (
            <li className="flex items-center gap-3 px-4 py-3">
              <Avatar name={data.root.full_name ?? data.root.email} src={data.root.avatar_url ?? undefined} size="sm" aria-hidden="true" role={undefined} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Clamp className="type-small font-medium">{data.root.full_name ?? data.root.email}</Clamp>
                <span className="muted type-tiny">{data.root.email}, set by ADMIN_EMAIL, cannot be removed</span>
              </span>
              <Badge tone="primary">Root</Badge>
            </li>
          )}
          {data.admins.map((person) => (
            <li key={person.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={person.full_name || person.email} src={person.avatar_url ?? undefined} size="sm" aria-hidden="true" role={undefined} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Clamp className="type-small font-medium">{person.full_name || person.username}</Clamp>
                <span className="muted type-tiny">
                  {person.email}, added <RelativeTime value={person.granted_at} absoluteAfterDays={7} />
                  {person.granted_by ? ` by ${person.granted_by}` : ""}
                </span>
              </span>
              {root && (
                <Button variant="quiet" tone="failure" onClick={() => setRevoking(person)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
          {data.admins.length === 0 && <li className="muted px-4 py-3 type-small">Nobody else yet.</li>}
        </ul>
      )}
      {root && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (email.trim()) void grant();
          }}
        >
          <Field label="Add an administrator" className="min-w-64 flex-1">
            {(control) => <Input {...control} type="email" value={email} placeholder="name@axya.org" onChange={(event) => setEmail(event.target.value)} />}
          </Field>
          <Button type="submit" variant="raised" disabled={busy || !email.trim()}>
            Add administrator
          </Button>
        </form>
      )}
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoking && void revoke(revoking)}
        title={`Remove ${revoking?.full_name || revoking?.email || "this administrator"}?`}
        description="They can no longer open the panel, from their next request. You will be asked for your authenticator code."
        confirmLabel="Remove administrator"
        destructive
      />
    </AdminSection>
  );
}
