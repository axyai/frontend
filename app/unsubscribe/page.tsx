"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Check, Mail, RotateCw, TriangleAlert } from "@thry/ui/icons";
import { BusyButton } from "@thry/ui/buttons/BusyButton";
import { Button } from "@thry/ui/buttons/Button";
import { Loader } from "@thry/ui/feedback/Loader";
import { SpecialPage } from "@thry/ui/special/SpecialPage";
import { emptyStateTile } from "@/components/feedback/EmptyState";
import { ApiError, errorMessage } from "@/lib/api/http";
import { describeUnsubscribe, unsubscribe } from "@/lib/api/notifications";
import { entryHref } from "@/lib/navigation";
import { cn } from "@thry/ui/lib/utils";

/* The page a notification mail's "Stop mail about …" link opens (/unsubscribe?token=...). It needs no sign-in: the link is signed for one person and one kind of mail. It says what the link turns off, and one press does it. A link that is not valid, has run out, or was used already says so, and points to notification settings. */

type State =
  | { kind: "reading" }
  | { kind: "ready"; label: string }
  | { kind: "done"; label: string; already: boolean }
  | { kind: "failed"; title: string; message: string; retry: boolean }
  | { kind: "no-token" };

function Panel({ icon, tone = "neutral", title, children, actions }: { icon: ReactNode; tone?: "neutral" | "success" | "failure"; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4 text-center" role={tone === "failure" ? "alert" : "status"}>
      <span className={cn("flex items-center justify-center p-4 [&>svg]:size-6 data-[tone=success]:text-success data-[tone=failure]:text-danger", emptyStateTile)} data-tone={tone} aria-hidden="true">
        {icon}
      </span>
      <h1 id="unsubscribe-title" className="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-balance">
        {title}
      </h1>
      <p className="muted type-base text-pretty">{children}</p>
      {actions && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}

const failureOf = (reason: unknown): State => {
  const status = reason instanceof ApiError ? reason.status : 0;
  if (status === 410) return { kind: "failed", title: "This link has run out", message: errorMessage(reason), retry: false };
  if (status === 409) return { kind: "failed", title: "This link was used already", message: errorMessage(reason), retry: false };
  if (status === 400 || status === 404) return { kind: "failed", title: "This link does not work", message: errorMessage(reason), retry: false };
  return { kind: "failed", title: "That did not go through", message: errorMessage(reason), retry: true };
};

function Unsubscribe() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<State>(token ? { kind: "reading" } : { kind: "no-token" });
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!token) return;
    describeUnsubscribe(token).then(
      (described) => setState({ kind: "ready", label: described.label.toLowerCase() }),
      (reason) => setState(failureOf(reason)),
    );
  }, [token, attempt]);
  const press = () => {
    if (!token) return;
    setBusy(true);
    unsubscribe(token)
      .then(
        (answer) => setState({ kind: "done", label: answer.label.toLowerCase(), already: answer.already }),
        (reason) => setState(failureOf(reason)),
      )
      .finally(() => setBusy(false));
  };
  const settings = (
    <Link className="link type-small" href={entryHref("axya-settings", "notifications")}>
      Notification settings
    </Link>
  );
  return (
    <SpecialPage product="axya" homeHref={entryHref("axya-home")} labelledBy="unsubscribe-title" className="h-svh overflow-y-auto">
      {state.kind === "reading" ? (
        <Panel icon={<Loader size="sm" label="Reading the link" />} title="Reading the link">
          One moment.
        </Panel>
      ) : state.kind === "ready" ? (
        <Panel
          icon={<Mail />}
          title={`Stop mail about ${state.label}?`}
          actions={
            <>
              <BusyButton variant="raised" state={busy ? "busy" : "idle"} busyLabel="Stopping" onClick={press}>
                Stop this mail
              </BusyButton>
              {settings}
            </>
          }
        >
          Axya will stop mailing you about {state.label}. You still see them in the app, and security notices always come by mail.
        </Panel>
      ) : state.kind === "done" ? (
        <Panel icon={<Check />} tone="success" title={state.already ? "This mail was already off" : `Mail about ${state.label} is off`} actions={settings}>
          You can turn it on again, or choose other kinds and how often mail comes, in notification settings.
        </Panel>
      ) : state.kind === "no-token" ? (
        <Panel icon={<TriangleAlert />} tone="failure" title="This link is not complete" actions={settings}>
          Open the link from the mail again, or change your mail in notification settings.
        </Panel>
      ) : (
        <Panel
          icon={<TriangleAlert />}
          tone="failure"
          title={state.title}
          actions={
            <>
              {state.retry && (
                <Button onClick={() => setAttempt((count) => count + 1)}>
                  <RotateCw />
                  Retry
                </Button>
              )}
              {settings}
            </>
          }
        >
          {state.message}
        </Panel>
      )}
    </SpecialPage>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={null}>
      <Unsubscribe />
    </Suspense>
  );
}
