"use client";

import { useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { Field } from "@razzui/ui/inputs/Field";
import { RadioGroup } from "@razzui/ui/inputs/RadioGroup";
import { TagInput } from "@razzui/ui/inputs/TagInput";
import { adminApi, type AccessMode, type AdminAccess as Access } from "@/lib/api/admin";
import { AdminPage, AdminSection, reasonOf, useAdminRead } from "@/components/products/axya/admin/AdminParts";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { AdminAdminsSection } from "@/components/products/axya/admin/AdminAdmins";

const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const clean = (tag: string) => tag.trim().toLowerCase().replace(/^@+/, "");

/* Who may sign up and sign in: only addresses at a list of domains (the launch setting), or anyone. The server reads it on every sign-in with a ten-second cache, always lets the administrator's own address in, and records every change with the list before and after. Saving needs the administrator's authenticator code. */
export function AdminAccess() {
  const admin = useAdmin();
  const read = useAdminRead((signal) => adminApi.access(signal));
  const [draft, setDraft] = useState<{ mode: AccessMode; domains: string[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const data: Access | null = read.data;
  const current = data ? { mode: data.mode, domains: data.domains } : null;
  const value = draft ?? current;
  const changed = !!draft && !!current && (draft.mode !== current.mode || draft.domains.join(",") !== current.domains.join(","));
  const invalid = value?.mode === "restricted" && value.domains.length === 0;

  const save = async () => {
    if (!draft || invalid) return;
    setSaving(true);
    try {
      const answer = await admin.sensitive("Changing who may sign up", () => adminApi.setAccess(draft.mode, draft.domains));
      if (answer) {
        setDraft(null);
        read.reload();
        toast({ title: "Access saved", description: answer.mode === "open" ? "Anyone can now sign up." : `Only ${answer.domains.map((domain) => `@${domain}`).join(", ")} addresses can sign up and sign in.`, tone: "success" });
      }
    } catch (reason) {
      toast({ title: "Could not save", description: reasonOf(reason), tone: "failure" });
    } finally {
      setSaving(false);
    }
  };

  if (read.state === "error" && !data)
    return (
      <AdminPage title="Access">
        <LoadFailure what="who may sign up" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  return (
    <AdminPage
      title="Access"
      description="Who may make an account and sign in. It applies to both, from the next attempt: an address outside the list is refused before any code is sent."
      actions={
        <>
          {changed && (
            <Button variant="quiet" onClick={() => setDraft(null)} disabled={saving}>
              Discard
            </Button>
          )}
          <Button variant="primary" onClick={() => void save()} disabled={admin.me.role !== "root" || !changed || invalid || saving}>
            {saving ? "Saving" : "Save"}
          </Button>
        </>
      }
    >
      <AdminSection id="who" title="Who may sign up" source={data ? <>{data.stored ? <>Changed <RelativeTime value={data.updated_at!} />.</> : "Nothing has been changed here yet, so the launch list applies."} Stored as the sign_up_access platform setting.</> : undefined}>
        {!value ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <RadioGroup<AccessMode>
            label="Who may sign up"
            variant="cards"
            value={value.mode}
            onChange={(mode) => setDraft({ mode, domains: value.domains.length ? value.domains : (data?.default_domains ?? []) })}
            options={[
              { value: "restricted", label: "Only addresses at these domains", description: "Everyone else is told sign-up is restricted, and their existing accounts cannot sign in." },
              { value: "open", label: "Open to everyone", description: "Any address can make an account. Use this at launch." },
            ]}
          />
        )}
      </AdminSection>

      {value?.mode === "restricted" && (
        <AdminSection id="domains" title="Allowed domains" description={`An address counts when what follows its @ is exactly one of these. The launch list is ${data?.default_domains.map((domain) => `@${domain}`).join(" and ") ?? "the default"}.`}>
          <Field label="Domains" error={invalid ? "Add at least one domain, or choose open to everyone." : undefined}>
            {(control) => (
              <TagInput
                {...control}
                value={value.domains}
                onChange={(domains) => setDraft({ mode: "restricted", domains: domains.map(clean) })}
                normalize={clean}
                validate={(tag) => (DOMAIN.test(clean(tag)) ? null : `${tag} is not a domain. Write it like ias.edu.`)}
                placeholder="Add a domain and press Enter"
                invalid={invalid}
                max={200}
              />
            )}
          </Field>
          {changed && data && (
            <p className="muted m-0 type-small">
              {(() => {
                const added = value.domains.filter((domain) => !data.domains.includes(domain));
                const removed = data.domains.filter((domain) => !value.domains.includes(domain));
                return [added.length ? `Adds ${added.map((domain) => `@${domain}`).join(", ")}.` : "", removed.length ? `Removes ${removed.map((domain) => `@${domain}`).join(", ")}; people there can no longer sign in.` : ""].filter(Boolean).join(" ") || "No change to the list.";
              })()}
            </p>
          )}
        </AdminSection>
      )}

      <AdminAdminsSection />

      <Alert tone="neutral" title="Your own address always gets in">
        {data?.admin_email ? <>{data.admin_email} is the administrator (ADMIN_EMAIL) and can sign up and sign in whatever this page says, so no setting here can lock the panel out.</> : "The administrator's address (ADMIN_EMAIL) can sign up and sign in whatever this page says."}
      </Alert>
    </AdminPage>
  );
}
