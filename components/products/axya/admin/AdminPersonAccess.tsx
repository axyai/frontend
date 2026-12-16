"use client";

import { useState } from "react";
import { ShieldCheck, ShieldX } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { DescriptionList } from "@razzui/ui/data-display/DescriptionList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Alert } from "@razzui/ui/feedback/Alert";
import { toast } from "@razzui/ui/feedback/Toast";
import { Checkbox } from "@razzui/ui/inputs/Checkbox";
import { Field } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Modal } from "@razzui/ui/overlays/Modal";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { PaneFooter } from "@razzui/ui/workspace/Pane";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Select } from "@razzui/ui/pickers/Select";
import { adminApi, type AdminPerson as Person, type PlanOverrideInput } from "@/lib/api/admin";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { AdminSection, reasonOf } from "@/components/products/axya/admin/AdminParts";

/* Two parts of a person's page: suspending the account (it cannot sign in, every session and live connection ends at once, and what it shared stays with the others), and its plan override (limits and entitlements set by hand, with a note and an end). Both need the panel's fresh confirmation and are written to the audit log by the server. */

export const LIMITS: { id: string; label: string; unit: string }[] = [
  { id: "messages", label: "Messages a month on Axya's keys", unit: "messages" },
  { id: "files_per_upload", label: "Files in one upload", unit: "files" },
  { id: "upload_bytes", label: "Largest file", unit: "bytes" },
  { id: "upload_pages", label: "Pages read from one PDF", unit: "pages" },
  { id: "audio_recordings", label: "Audio recordings a month", unit: "recordings" },
  { id: "video_seconds", label: "Video a month", unit: "seconds" },
];

export const ENTITLEMENTS: { id: string; label: string }[] = [
  { id: "tools", label: "Graph, boards, and Manim" },
  { id: "texer", label: "TeXeR" },
  { id: "connections", label: "GitHub, cloud drives, and Zotero" },
  { id: "team_members", label: "Adding people to projects" },
  { id: "collaboration", label: "Sharing chats and editing together" },
  { id: "premium_models", label: "Premium models" },
  { id: "fusion_models", label: "Fusion" },
];

export function SuspensionSection({ data, label, onChanged }: { data: Person; label: string; onChanged: () => void }) {
  const admin = useAdmin();
  const [asking, setAsking] = useState(false);
  const [lifting, setLifting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const suspension = data.suspension ?? null;
  const locked = data.person.root_admin || data.person.id === admin.me.id || (Boolean(data.person.admin_granted_at) && admin.me.role !== "root");
  const suspend = async () => {
    setBusy(true);
    try {
      const done = await admin.sensitive("Suspending an account", () => adminApi.suspend(data.person.id, reason.trim()));
      if (done) {
        setAsking(false);
        setReason("");
        toast({ title: `${label} is suspended`, description: `${done.sessions_ended === 1 ? "One session" : `${done.sessions_ended} sessions`} ended. They are told at sign-in that the account is suspended and where to write.`, tone: "success" });
        onChanged();
      }
    } catch (failure) {
      toast({ title: "Could not suspend the account", description: reasonOf(failure), tone: "failure" });
    } finally {
      setBusy(false);
    }
  };
  const lift = async () => {
    try {
      const done = await admin.sensitive("Lifting a suspension", () => adminApi.liftSuspension(data.person.id));
      if (done) {
        toast({ title: "Suspension lifted", description: `${label} can sign in again.`, tone: "success" });
        onChanged();
      }
    } catch (failure) {
      toast({ title: "Could not lift the suspension", description: reasonOf(failure), tone: "failure" });
    }
  };
  return (
    <AdminSection
      id="suspension"
      title="Suspension"
      description={suspension ? undefined : locked ? "An administrator's account is changed only by the root administrator, and nobody's own account from the panel." : "A suspended account cannot sign in and every session ends at once. What it shared stays available to the people it shared with."}
      aside={
        locked ? undefined : suspension ? (
          <Button variant="raised" onClick={() => setLifting(true)}>
            <ShieldCheck />
            Lift suspension
          </Button>
        ) : (
          <Button variant="raised" tone="failure" onClick={() => setAsking(true)}>
            <ShieldX />
            Suspend
          </Button>
        )
      }
    >
      {suspension && (
        <Alert tone="failure" variant="rule" icon={<ShieldX />} title={<>Suspended <RelativeTime value={suspension.at} absoluteAfterDays={7} />{suspension.by ? ` by ${suspension.by}` : ""}</>}>
          {suspension.reason ? `Reason: ${suspension.reason}` : "No reason was recorded."} They are told at sign-in that the account is suspended and where to write; the reason stays here.
        </Alert>
      )}
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Suspend ${label}?`}
        description="They are signed out everywhere at once and cannot sign in until the suspension is lifted. You will be asked for your authenticator code."
        layout="plain"
        footer={
          <>
            <Button variant="quiet" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button variant="raised" tone="failure" disabled={busy || reason.trim().length < 3} onClick={() => void suspend()}>
              Suspend account
            </Button>
          </>
        }
      >
        <Field label="Reason" description="For the audit log and the operators. The person is not shown it.">
          {(control) => <Textarea {...control} value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />}
        </Field>
      </Modal>
      <ConfirmDialog open={lifting} onClose={() => setLifting(false)} onConfirm={() => void lift()} title={`Lift the suspension of ${label}?`} description="They can sign in again with an emailed code. You will be asked for your authenticator code." confirmLabel="Lift suspension" />
    </AdminSection>
  );
}

type Draft = { limits: Record<string, string>; unlimited: Record<string, boolean>; entitlements: Record<string, "plan" | "on" | "off">; note: string; expires: string };

const draftOf = (override: Person["override"]): Draft => ({
  limits: Object.fromEntries(LIMITS.map((limit) => [limit.id, typeof override?.limits?.[limit.id] === "number" ? String(override.limits[limit.id]) : ""])),
  unlimited: Object.fromEntries(LIMITS.map((limit) => [limit.id, Boolean(override && limit.id in override.limits && override.limits[limit.id] === null)])),
  entitlements: Object.fromEntries(ENTITLEMENTS.map((entry) => [entry.id, override?.entitlements?.[entry.id] === true ? "on" : override?.entitlements?.[entry.id] === false ? "off" : "plan"])),
  note: override?.note ?? "",
  expires: override?.expires_at ? override.expires_at.slice(0, 10) : "",
});

function inputOf(draft: Draft): PlanOverrideInput {
  const limits: Record<string, number | null> = {};
  for (const limit of LIMITS) {
    if (draft.unlimited[limit.id]) limits[limit.id] = null;
    else if (draft.limits[limit.id].trim() !== "") limits[limit.id] = Number(draft.limits[limit.id]);
  }
  const entitlements: Record<string, boolean> = {};
  for (const entry of ENTITLEMENTS) if (draft.entitlements[entry.id] !== "plan") entitlements[entry.id] = draft.entitlements[entry.id] === "on";
  return { limits, entitlements, note: draft.note.trim() || null, expires_at: draft.expires ? new Date(`${draft.expires}T23:59:59Z`).toISOString() : null };
}

export function OverrideSection({ data, onChanged }: { data: Person; onChanged: () => void }) {
  const admin = useAdmin();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);
  const override = data.override;
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const done = await admin.sensitive("Changing a plan override", () => adminApi.setOverride(data.person.id, inputOf(draft)));
      if (done) {
        setDraft(null);
        toast({ title: "Plan override saved", tone: "success" });
        onChanged();
      }
    } catch (failure) {
      toast({ title: "Could not save the override", description: reasonOf(failure), tone: "failure", duration: 9000 });
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    try {
      const done = await admin.sensitive("Clearing a plan override", () => adminApi.clearOverride(data.person.id));
      if (done) {
        toast({ title: "Plan override cleared", description: "The plan's own limits apply again.", tone: "success" });
        onChanged();
      }
    } catch (failure) {
      toast({ title: "Could not clear the override", description: reasonOf(failure), tone: "failure" });
    }
  };
  const limitRows = override ? LIMITS.filter((limit) => limit.id in override.limits) : [];
  const entitlementRows = override ? ENTITLEMENTS.filter((entry) => entry.id in override.entitlements) : [];
  return (
    <AdminSection
      id="override"
      title="Plan override"
      description={override ? undefined : "None. The plan's own limits and features apply. An override changes only what it names, for Enterprise or by support."}
      aside={
        <div className="flex items-center gap-2">
          {override && (
            <Button variant="quiet" tone="failure" onClick={() => setClearing(true)}>
              Clear
            </Button>
          )}
          <Button variant="raised" onClick={() => setDraft(draftOf(override))}>
            {override ? "Change" : "Set an override"}
          </Button>
        </div>
      }
    >
      {override && (
        <DescriptionList
          columns={2}
          items={[
            ...limitRows.map((limit) => ({ term: limit.label, description: override.limits[limit.id] === null ? "Unlimited" : `${Number(override.limits[limit.id]).toLocaleString("en-US")} ${limit.unit}` })),
            ...entitlementRows.map((entry) => ({ term: entry.label, description: override.entitlements[entry.id] ? "On" : "Off" })),
            { term: "Note", description: override.note },
            { term: "Ends", description: override.expires_at ? <RelativeTime value={override.expires_at} absoluteAfterDays={0} /> : "Never" },
          ]}
        />
      )}
      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={override ? "Change the plan override" : "Set a plan override"}
        description="Only what you fill in changes; everything else follows the plan. You will be asked for your authenticator code."
        size="md"
      >
        {draft && (
          <ScrollFade className="min-h-0 flex-1" innerClassName="flex flex-col gap-6 px-5 py-4">
            <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
              <legend className="mb-2 type-small font-semibold">Limits</legend>
              {LIMITS.map((limit) => (
                <div key={limit.id} className="grid grid-cols-[minmax(0,1fr)_9rem_auto] items-center gap-3">
                  <span className="type-small">{limit.label}</span>
                  <Input
                    aria-label={limit.label}
                    inputMode="numeric"
                    placeholder="Plan's own"
                    disabled={draft.unlimited[limit.id]}
                    value={draft.limits[limit.id]}
                    onChange={(event) => setDraft({ ...draft, limits: { ...draft.limits, [limit.id]: event.target.value.replace(/[^\d]/g, "") } })}
                  />
                  <Checkbox label="Unlimited" checked={draft.unlimited[limit.id]} onCheckedChange={(on) => setDraft({ ...draft, unlimited: { ...draft.unlimited, [limit.id]: on === true } })} />
                </div>
              ))}
            </fieldset>
            <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
              <legend className="mb-2 type-small font-semibold">Features</legend>
              {ENTITLEMENTS.map((entry) => (
                <div key={entry.id} className="grid grid-cols-[minmax(0,1fr)_11rem] items-center gap-3">
                  <span className="type-small">{entry.label}</span>
                  <Select
                    aria-label={entry.label}
                    value={draft.entitlements[entry.id]}
                    onValueChange={(value) => setDraft({ ...draft, entitlements: { ...draft.entitlements, [entry.id]: value as "plan" | "on" | "off" } })}
                    options={[
                      { value: "plan", label: "As the plan says" },
                      { value: "on", label: "On" },
                      { value: "off", label: "Off" },
                    ]}
                  />
                </div>
              ))}
            </fieldset>
            <Field label="Note" description="Why, for the next operator.">
              {(control) => <Input {...control} value={draft.note} maxLength={500} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />}
            </Field>
            <Field label="Ends on" description="Leave it empty for no end. It ends at the end of that day, UTC.">
              {(control) => <Input {...control} type="date" value={draft.expires} onChange={(event) => setDraft({ ...draft, expires: event.target.value })} />}
            </Field>
          </ScrollFade>
        )}
        <PaneFooter className="justify-end gap-2">
          <Button variant="quiet" onClick={() => setDraft(null)}>
            Cancel
          </Button>
          <Button variant="raised" disabled={busy} onClick={() => void save()}>
            Save override
          </Button>
        </PaneFooter>
      </Modal>
      <ConfirmDialog open={clearing} onClose={() => setClearing(false)} onConfirm={() => void clear()} title="Clear the plan override?" description="The plan's own limits and features apply again at once. You will be asked for your authenticator code." confirmLabel="Clear override" destructive />
    </AdminSection>
  );
}
