"use client";

import { useState, type ReactNode } from "react";
import { EyeOff, FolderOpen, LogOut, MessageSquare, Monitor, Smartphone } from "@razzui/ui/icons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { LinearGauge } from "@razzui/ui/charts/LinearGauge";
import { DescriptionList } from "@razzui/ui/data-display/DescriptionList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton, emptyState } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Breadcrumbs } from "@razzui/ui/navigation/Breadcrumbs";
import { ConfirmDialog, DeleteForeverDialog } from "@razzui/ui/overlays/Confirm";
import { Avatar } from "@razzui/ui/people/Avatar";
import { adminApi, type AdminPerson as Person, type AdminSession } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/http";
import { cn } from "@razzui/ui/lib/utils";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";
import { OverrideSection, SuspensionSection } from "@/components/products/axya/admin/AdminPersonAccess";
import { AdminPage, AdminSection, FigureGrid, formatBytes, formatCompact, formatCount, formatMoney, planHue, planName, reasonOf, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const MEASURES: Record<string, { label: string; unit?: string }> = {
  messages: { label: "Messages on Axya's keys" },
  messages_own_key: { label: "Messages on their own keys" },
  files_uploaded: { label: "Files uploaded" },
  audio_recordings: { label: "Audio recordings" },
  video_seconds: { label: "Video", unit: "s" },
};

function deviceIcon(session: AdminSession) {
  const os = (session.os ?? "").toLowerCase();
  if (os === "ios" || os === "android") return <Smartphone />;
  return <Monitor />;
}

/* A short list of titled rows on the page ground, divided by hairlines: sessions, chats, projects, invoices. */
function Rows({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-col overflow-hidden rounded-(--radius-surface) border border-line p-0 [&>li+li]:border-t [&>li+li]:border-t-line">
      {children}
    </ul>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={cn("muted m-0 px-4 py-5 type-small", emptyState)}>{children}</p>;
}

/* One person's account as an operator may see it: who they are, their plan and billing (read only: plans change through Stripe), their sessions with End, two-factor with Reset, this month's usage, and their chats and projects as titles and counts. The panel never shows what anyone wrote: no message, paper, file, or note. */
export function AdminPerson({ id }: { id: string }) {
  const admin = useAdmin();
  const read = useAdminRead((signal) => adminApi.person(id, signal), id);
  const [ending, setEnding] = useState<Set<string>>(new Set());
  const [ended, setEnded] = useState<Set<string>>(new Set());
  const [endAll, setEndAll] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const data: Person | null = read.data;
  const crumbs = <Breadcrumbs items={[{ label: "People", href: admin.href("/people"), onSelect: () => admin.go("/people") }, { label: data?.person.full_name ?? "Person" }]} />;

  if (read.state === "error" && !data) {
    const missing = read.error instanceof ApiError && (read.error.status === 404 || read.error.status === 400);
    return (
      <AdminPage title={missing ? "No such person" : "Person"} before={crumbs}>
        {missing ? <LoadFailure title="This account does not exist" reason="It may have been deleted. Go back to People to find someone else." action={<Button onClick={() => admin.go("/people")}>Back to people</Button>} /> : <LoadFailure what="this account" reason={read.error} onRetry={read.reload} />}
      </AdminPage>
    );
  }

  if (!data)
    return (
      <AdminPage title={<Skeleton className="h-7 w-56" />} before={crumbs}>
        <div className="flex flex-col gap-6" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <DescriptionList loading items={[{ term: "a" }, { term: "b" }, { term: "c" }, { term: "d" }]} columns={2} />
          <Skeleton className="h-40 w-full" />
        </div>
      </AdminPage>
    );

  const { person, billing, security, usage, counts } = data;
  const sessions = data.sessions.filter((session) => !ended.has(session.id));
  const label = person.full_name || person.username;

  const endSession = async (session: AdminSession) => {
    setEnding((current) => new Set(current).add(session.id));
    setEnded((current) => new Set(current).add(session.id));
    try {
      await adminApi.endSession(person.id, session.id);
      toast({ title: "Session ended", description: `${session.device_name ?? "That device"} is signed out.`, tone: "success" });
    } catch (reason) {
      setEnded((current) => {
        const next = new Set(current);
        next.delete(session.id);
        return next;
      });
      toast({ title: "Could not end the session", description: reasonOf(reason), tone: "failure" });
    } finally {
      setEnding((current) => {
        const next = new Set(current);
        next.delete(session.id);
        return next;
      });
    }
  };
  const endEverySession = async () => {
    const before = ended;
    setEnded(new Set(data.sessions.map((session) => session.id)));
    try {
      const answer = await adminApi.endAllSessions(person.id);
      toast({ title: "Signed out everywhere", description: `${formatCount(answer.ended)} ${answer.ended === 1 ? "session" : "sessions"} ended.`, tone: "success" });
      read.reload();
    } catch (reason) {
      setEnded(before);
      toast({ title: "Could not end the sessions", description: reasonOf(reason), tone: "failure" });
    }
  };
  const resetTwoFactor = async () => {
    setResetting(true);
    try {
      const done = await admin.sensitive("Resetting two-factor sign-in", () => adminApi.resetTwoFactor(person.id));
      if (done) {
        toast({ title: "Two-factor sign-in reset", description: `${label} signs in with an emailed code alone until they set it up again.`, tone: "success" });
        read.reload();
      }
    } catch (reason) {
      toast({ title: "Could not reset two-factor sign-in", description: reasonOf(reason), tone: "failure" });
    } finally {
      setResetting(false);
    }
  };
  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const done = await admin.sensitive("Deleting an account", () => adminApi.deletePerson(person.id, person.email));
      if (done) {
        toast({ title: "Account deleted", description: `${label} and everything they kept are gone.`, tone: "success" });
        admin.go("/people");
      }
    } catch (reason) {
      toast({ title: "Could not delete the account", description: reasonOf(reason), tone: "failure", duration: 9000 });
    } finally {
      setDeleting(false);
    }
  };

  /* A measure with a limit is a meter against it; one without is only a count, kept in the strip below so an unlimited measure never draws as a full bar. */
  const monthMeasures = usage.month ? Object.entries(usage.month.measures).filter(([measure, value]) => MEASURES[measure] && value.limit !== null) : [];
  const unlimited = usage.month ? Object.entries(usage.month.measures).filter(([measure, value]) => MEASURES[measure] && value.limit === null && value.used > 0) : [];

  return (
    <AdminPage
      before={crumbs}
      title={
        <span className="flex min-w-0 items-center gap-3.5">
          <Avatar name={label} src={person.avatar_url ?? undefined} size="lg" aria-hidden="true" role={undefined} />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="flex min-w-0 items-center gap-2">
              <Clamp>{label}</Clamp>
              <Badge tone={planHue(person.plan)}>{planName(person.plan)}</Badge>
            </span>
            <span className="muted type-base font-normal tracking-normal">
              {person.email}, @{person.username}
            </span>
          </span>
        </span>
      }
      actions={
        <Button variant="raised" onClick={() => setEndAll(true)} disabled={sessions.length === 0}>
          <LogOut />
          Sign out everywhere
        </Button>
      }
    >
      <Alert tone="neutral" variant="rule" icon={<EyeOff />} title="Counts and titles only">
        This panel shows what an account holds by number and name. It never shows a message, a reply, a paper, a file, or a note.
      </Alert>

      <AdminSection id="profile" title="Account">
        <DescriptionList
          columns={2}
          items={[
            { term: "Name", description: person.full_name },
            { term: "Username", description: `@${person.username}` },
            { term: "Email", description: person.email, copy: person.email },
            { term: "Account id", description: person.id, copy: person.id, mono: true },
            { term: "Joined", description: <RelativeTime value={person.created_at} absoluteAfterDays={7} /> },
            { term: "Last sign-in", description: <RelativeTime value={person.last_login_at} absoluteAfterDays={7} /> },
            { term: "About", description: person.bio },
          ]}
        />
      </AdminSection>

      <AdminSection id="plan" title="Plan and billing" description="Read only. A plan changes when Stripe tells the server a payment went through, never from this panel.">
        <DescriptionList
          columns={2}
          items={[
            { term: "Plan", description: <Badge tone={planHue(person.plan)}>{planName(person.plan)}</Badge> },
            { term: "Status", description: `${person.status[0]?.toUpperCase() ?? ""}${person.status.slice(1).replace(/_/g, " ")}` },
            { term: "Billed", description: billing?.billing_cycle ? `${billing.billing_cycle[0].toUpperCase()}${billing.billing_cycle.slice(1)}${billing.amount !== null ? `, ${formatMoney(billing.amount, billing.currency)}` : ""}` : null },
            { term: "Next payment", description: billing?.next_billing_date ? <RelativeTime value={billing.next_billing_date} absoluteAfterDays={0} /> : null },
            { term: "Card", description: billing?.payment_method_last4 ? `${billing.payment_method_brand ? billing.payment_method_brand[0].toUpperCase() + billing.payment_method_brand.slice(1) : "Card"} ending ${billing.payment_method_last4}` : null },
            { term: "In Stripe", description: billing ? [billing.has_stripe_customer ? "Customer" : null, billing.has_subscription ? "subscription" : null].filter(Boolean).join(" with a ") || "Not yet" : "Not yet" },
            { term: "Plan override", description: data.override ? `${data.override.note ?? "Set by hand"}${data.override.expires_at ? `, until ${new Date(data.override.expires_at).toLocaleDateString("en-US", { dateStyle: "medium" })}` : ""}` : "None" },
          ]}
        />
        {billing && billing.invoices.length > 0 && (
          <Rows label="Invoices">
            {billing.invoices.map((invoice) => (
              <li key={invoice.invoice_number} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 type-small">
                <span className="min-w-28 font-medium tabular-nums">{invoice.invoice_number}</span>
                <span className="muted min-w-32">{new Date(invoice.invoice_date).toLocaleDateString("en-US", { dateStyle: "medium" })}</span>
                <span className="flex-1 tabular-nums">{formatMoney(invoice.amount, invoice.currency)}</span>
                <Badge tone={invoice.status === "paid" ? "success" : invoice.status === "open" ? "warning" : "neutral"}>{invoice.status[0].toUpperCase() + invoice.status.slice(1)}</Badge>
              </li>
            ))}
          </Rows>
        )}
      </AdminSection>

      <AdminSection
        id="usage"
        title="Usage"
        description={usage.month ? <>This month on {usage.month.plan_name}, which resets <RelativeTime value={usage.month.period.resets_at} />.</> : "This month's counts are not available on this server."}
        source={`From plan_usage for this month, and ai_usage for the last 30 days: ${formatCompact(usage.last_30_days.input_tokens + usage.last_30_days.output_tokens)} tokens in ${formatCount(usage.last_30_days.calls)} answers${usage.own_keys ? `, with ${usage.own_keys} own ${usage.own_keys === 1 ? "key" : "keys"} saved` : ""}.`}
      >
        {monthMeasures.length ? (
          <div className="grid gap-x-10 gap-y-5 @min-[720px]/content:grid-cols-2">
            {monthMeasures.map(([measure, value]) => (
              <LinearGauge
                key={measure}
                label={MEASURES[measure].label}
                value={value.used}
                max={value.limit ?? 1}
                showMax
                unit={MEASURES[measure].unit}
                tone={value.limit !== null && value.used >= value.limit ? "danger" : value.limit !== null && value.used >= value.limit * 0.8 ? "warning" : "blue"}
                detail={`${formatCount(value.remaining ?? 0)} left`}
              />
            ))}
          </div>
        ) : (
          <Empty>Nothing counted this month.</Empty>
        )}
        <FigureGrid
          label="What the account holds"
          size="medium"
          min={170}
          items={[
            ...unlimited.map(([measure, value]) => ({ label: `${MEASURES[measure].label}, no limit`, value: formatCount(value.used) })),
            { label: "Messages sent", value: formatCount(counts.messages) },
            { label: "Memberships", value: formatCount(counts.memberships) },
            { label: "PDFs", value: `${formatCount(counts.pdfs)}, ${formatBytes(counts.pdf_bytes)}` },
            { label: "Other files", value: `${formatCount(counts.files)}, ${formatBytes(counts.file_bytes)}` },
          ]}
        />
      </AdminSection>

      <AdminSection
        id="sessions"
        title="Sessions"
        description={sessions.length ? `Signed in on ${sessions.length === 1 ? "one device" : `${sessions.length} devices`}. Ending a session signs that device out at once.` : "Not signed in anywhere."}
        aside={sessions.length > 1 ? <Button variant="quiet" onClick={() => setEndAll(true)}>End every session</Button> : undefined}
      >
        {sessions.length ? (
          <Rows label="Sessions">
            {sessions.map((session) => (
              <li key={session.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-(--radius) bg-surface text-muted-foreground [&>svg]:size-4" aria-hidden="true">
                  {deviceIcon(session)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Clamp className="type-small font-medium">{session.device_name ?? ([session.os, session.browser].filter(Boolean).join(" - ") || "Unknown device")}</Clamp>
                  <span className="muted type-tiny">
                    {session.ip_address ?? "No address"}, active <RelativeTime value={session.last_active} />, signed in <RelativeTime value={session.created_at} absoluteAfterDays={7} />
                  </span>
                </span>
                <Button variant="quiet" tone="failure" onClick={() => void endSession(session)} disabled={ending.has(session.id)}>
                  End
                </Button>
              </li>
            ))}
          </Rows>
        ) : (
          <Empty>No open sessions. The next sign-in starts one.</Empty>
        )}
      </AdminSection>

      <AdminSection
        id="two-factor"
        title="Two-factor sign-in"
        description={security.two_factor_enabled ? `On, with ${security.backup_codes_remaining} backup ${security.backup_codes_remaining === 1 ? "code" : "codes"} left.` : "Off. They sign in with an emailed code alone."}
        aside={security.two_factor_enabled ? <Button variant="raised" onClick={() => setConfirmReset(true)} disabled={resetting}>Reset two-factor</Button> : undefined}
      >
        {security.two_factor_enabled && <p className="muted m-0 -mt-2 max-w-[640px] type-small">For someone who lost their authenticator and their backup codes. Resetting removes both; they sign in with the emailed code and can set two-factor up again in Settings. It needs your own authenticator code.</p>}
      </AdminSection>

      <OverrideSection data={data} onChanged={read.reload} />

      <SuspensionSection data={data} label={label} onChanged={read.reload} />

      <AdminSection id="chats" title={`Chats (${formatCount(counts.chats)})`} description="Titles and counts. The conversations themselves are not shown.">
        {data.chats.length ? (
          <Rows label="Chats">
            {data.chats.map((chat) => (
              <li key={chat.id} className="flex items-center gap-3 px-4 py-2.5">
                <MessageSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Clamp className="type-small font-medium">{chat.title || "Untitled chat"}</Clamp>
                  <span className="muted type-tiny">
                    {chat.project ? `${chat.project.title}, ` : ""}
                    {formatCount(chat.messages)} {chat.messages === 1 ? "message" : "messages"}, {formatCount(chat.pdfs)} {chat.pdfs === 1 ? "PDF" : "PDFs"}{chat.participants ? `, shared with ${chat.participants}` : ""}, active <RelativeTime value={chat.last_active_at} />
                  </span>
                </span>
                {chat.archived && <Badge>Archived</Badge>}
              </li>
            ))}
          </Rows>
        ) : (
          <Empty>No chats yet.</Empty>
        )}
      </AdminSection>

      <AdminSection id="projects" title={`Projects (${formatCount(counts.projects)})`} description="Projects this person owns.">
        {data.projects.length ? (
          <Rows label="Projects">
            {data.projects.map((project) => (
              <li key={project.id} className="flex items-center gap-3 px-4 py-2.5">
                <FolderOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Clamp className="type-small font-medium">{project.title}</Clamp>
                  <span className="muted type-tiny">
                    {formatCount(project.chats)} {project.chats === 1 ? "chat" : "chats"}, {formatCount(project.members)} {project.members === 1 ? "member" : "members"}, active <RelativeTime value={project.last_activity_at} />
                  </span>
                </span>
                {project.archived && <Badge>Archived</Badge>}
              </li>
            ))}
          </Rows>
        ) : (
          <Empty>Owns no projects.</Empty>
        )}
      </AdminSection>

      <AdminSection id="delete" title="Delete this account" className="border-t border-t-line pt-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="muted m-0 max-w-[600px] type-small">
            Deletes the account and everything it holds, through the same steps as the person’s own Delete account. The server refuses while they own a project (other members’ work lives in it) or hold a Stripe subscription. It needs your authenticator code and their address typed out.
          </p>
          <Button variant="raised" tone="failure" onClick={() => setAskDelete(true)} disabled={deleting}>
            <AnimatedIcon name="trash" />
            Delete account
          </Button>
        </div>
      </AdminSection>

      <ConfirmDialog
        open={endAll}
        onClose={() => setEndAll(false)}
        onConfirm={() => void endEverySession()}
        title={`Sign ${label} out everywhere?`}
        description={`Every session ends at once, on every device. ${label} can sign in again with an emailed code.`}
        confirmLabel="Sign out everywhere"
        destructive
      />
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void resetTwoFactor()}
        title={`Reset two-factor sign-in for ${label}?`}
        description="Their authenticator and backup codes stop working. The next sign-in asks only for the emailed code. You will be asked for your own authenticator code."
        confirmLabel="Reset two-factor"
        destructive
      />
      <DeleteForeverDialog
        open={askDelete}
        onClose={() => setAskDelete(false)}
        onConfirm={() => void deleteAccount()}
        subject={label}
        title={`Delete ${label}'s account?`}
        phrase={person.email}
        detail={`Their ${formatCount(counts.chats)} chats, ${formatCount(counts.pdfs)} PDFs, and ${formatCount(counts.files)} files go with it.`}
        confirmLabel="Delete account"
      />
    </AdminPage>
  );
}
