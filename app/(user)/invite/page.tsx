"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, LogIn, Mail, RotateCw, TriangleAlert, UserPlus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Loader } from "@razzui/ui/feedback/Loader";
import { AxyaGlyph } from "@/components/brand/AxyaLoader";
import { SpecialPage } from "@razzui/ui/special/SpecialPage";
import { emptyStateTile } from "@/components/feedback/EmptyState";
import { useAccount } from "@/lib/account/useAccount";
import { signInHref } from "@/lib/account/redirect";
import { acceptInvitation, type AcceptedInvitation } from "@/lib/api/invitations";
import { errorMessage } from "@/lib/api/http";
import { entryHref } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";

/* The page an invitation email links to (/invite?token=...). Signed in, it accepts the invitation (a chat's, else a project's) and opens what it was for. Signed out, it asks to sign in or create an account, and either brings the visitor back here to finish. A link without a token, or one the server refuses (used, expired, or for another address), says so with the server's own sentence. */

type State = { kind: "accepting" } | { kind: "accepted"; invite: AcceptedInvitation } | { kind: "failed"; message: string; unreachable: boolean } | { kind: "signed-out" } | { kind: "no-token" };

function Panel({ icon, tone = "neutral", title, children, actions }: { icon: ReactNode; tone?: "neutral" | "success" | "failure"; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 text-center" role={tone === "failure" ? "alert" : "status"}>
      <span className={cn("flex items-center justify-center p-4 [&>svg]:size-6 data-[tone=success]:text-success data-[tone=failure]:text-danger", emptyStateTile)} data-tone={tone} aria-hidden="true">
        {icon}
      </span>
      <h1 id="invite-title" className="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-balance">
        {title}
      </h1>
      <p className="muted type-base text-pretty">{children}</p>
      {actions && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}

function Invite() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const { user, loading, error } = useAccount();
  const [state, setState] = useState<State>({ kind: "accepting" });
  const [attempt, setAttempt] = useState(0);
  const started = useRef<string | null>(null);
  const here = token ? `/invite?token=${encodeURIComponent(token)}` : "/invite";
  const signedOut = !loading && !user && (!error || error.status === 401);

  useEffect(() => {
    if (!token || !user) return;
    const key = `${token}:${attempt}`;
    if (started.current === key) return;
    started.current = key;
    acceptInvitation(token).then(
      (invite) => {
        setState({ kind: "accepted", invite });
        window.setTimeout(() => router.replace(invite.resource_type === "project" ? entryHref("axya-project", invite.resource_id) : entryHref("axya-chat", invite.resource_id)), 1600);
      },
      (reason: unknown) => setState({ kind: "failed", message: errorMessage(reason, "The invitation could not be accepted."), unreachable: (reason as { status?: number })?.status === 0 }),
    );
  }, [token, user, attempt, router]);

  const shown: State = !token ? { kind: "no-token" } : signedOut ? { kind: "signed-out" } : !user && error ? { kind: "failed", message: error.message, unreachable: error.status === 0 } : state;
  const retry = () => {
    setState({ kind: "accepting" });
    setAttempt((count) => count + 1);
  };

  return (
    <SpecialPage homeHref={entryHref("axya-home")} labelledBy="invite-title" className="h-svh overflow-y-auto">
      {shown.kind === "accepting" && (
        <div className="flex flex-col items-center gap-4 text-center" role="status">
          <Loader glyph={<AxyaGlyph />} size="lg" label="Accepting the invitation" />
          <h1 id="invite-title" className="text-[22px] font-semibold tracking-[-0.02em]">
            Accepting the invitation
          </h1>
        </div>
      )}
      {shown.kind === "accepted" && (
        <Panel icon={<Check />} tone="success" title={shown.invite.resource_type === "project" ? "You joined the project" : "You joined the chat"}>
          Opening it now.
        </Panel>
      )}
      {shown.kind === "signed-out" && (
        <Panel
          icon={<Mail />}
          title="Sign in to accept the invitation"
          actions={
            <>
              <Link href={signInHref(here)} className="contents">
                <Button variant="primary" tabIndex={-1}>
                  <LogIn />
                  Sign in
                </Button>
              </Link>
              <Link href={signInHref(here, "/signup")} className="contents">
                <Button tabIndex={-1}>
                  <UserPlus />
                  Create an account
                </Button>
              </Link>
            </>
          }
        >
          Use the address the invitation was sent to. You come back here afterwards and the invitation is accepted.
        </Panel>
      )}
      {shown.kind === "no-token" && (
        <Panel
          icon={<TriangleAlert />}
          tone="failure"
          title="This invitation link is incomplete"
          actions={
            <Link href={entryHref("axya-new")} className="contents">
              <Button tabIndex={-1}>Go to Axya</Button>
            </Link>
          }
        >
          Open the link from the invitation email again, or ask for a new invitation.
        </Panel>
      )}
      {shown.kind === "failed" && (
        <Panel
          icon={<TriangleAlert />}
          tone="failure"
          title={shown.unreachable ? "Axya could not be reached" : "The invitation could not be accepted"}
          actions={
            <>
              {shown.unreachable && (
                <Button variant="primary" onClick={retry}>
                  <RotateCw />
                  Try again
                </Button>
              )}
              <Link href={entryHref("axya-new")} className="contents">
                <Button tabIndex={-1}>Go to Axya</Button>
              </Link>
            </>
          }
        >
          {shown.message}
        </Panel>
      )}
    </SpecialPage>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={null}>
      <Invite />
    </Suspense>
  );
}
