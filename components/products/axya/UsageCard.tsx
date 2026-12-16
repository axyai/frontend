"use client";

import { LogIn } from "@razzui/ui/icons";
import { LinearGauge } from "@razzui/ui/charts/LinearGauge";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { Skeleton } from "@/components/feedback/EmptyState";
import { usePlanUsage } from "@/lib/axya/PlanUsage";

/* The website demo's figures, for its signed-out sample session only (on the Max plan's 2,000 messages); a signed-in person always sees their own month. */
export const axyaSampleUsage = {
  plan: "Max",
  used: 312,
  limit: 2000,
  resetsIn: "9 days",
};

/* This month's messages for the signed-in person, from GET /usage/me (lib/axya/PlanUsage.ts), shared by every card and dialog that shows it. The month is the calendar month in UTC the server counts, so it resets on the first. */
export type AxyaMonthUsage =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; plan: string; used: number; limit: number | null; resetsIn: string; resetsAt?: string };

/* The moment the month resets, in the reader's own time, as the kit's relative times spell it on hover. */
const resetFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function daysUntil(iso: string, now = Date.now()) {
  const days = Math.max(1, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));
  return `${days} ${days === 1 ? "day" : "days"}`;
}

/* The month's usage; `enabled` is whether anything here shows it (signed in), so a signed-out page never asks. */
export function useAxyaMonthUsage(enabled = true): AxyaMonthUsage {
  const state = usePlanUsage(enabled);
  if (state.status !== "ready") return state;
  const messages = state.usage.measures.messages;
  return { status: "ready", plan: state.usage.plan_name, used: messages.used, limit: messages.limit, resetsIn: daysUntil(state.usage.period.resets_at), resetsAt: state.usage.period.resets_at };
}

/* Axya's sidebar card, the counterpart of TeXeR's plan usage and Thry's progress. Signed in: the plan and how many messages the month has used, read from GET /usage/me unless the host passes its own figures; while they arrive the figures are a placeholder. The website demo's sample session always shows the sample figures. Signed out: what an account adds (saved chats, projects, and the graph), and the whole card signs in. */
export function AxyaUsageCard({
  signedIn,
  plan,
  used,
  limit,
  resetsIn,
  onSignIn,
  onManage,
  sample = false,
}: {
  signedIn: boolean;
  /* The website demo's sample session: it shows the sample figures and never asks the server, so a visitor's own month never appears in a demo. Never set in the app. */
  sample?: boolean;
  plan?: string;
  used?: number;
  limit?: number;
  resetsIn?: string;
  onSignIn?: () => void;
  onManage?: () => void;
}) {
  const fetched = useAxyaMonthUsage(signedIn && used === undefined && !sample);
  if (!signedIn)
    return (
      <button
        type="button"
        className="dock-card dock-card-button flex w-full items-center gap-3 px-3 py-2.5 align-left"
        aria-label="Sign in to keep your chats"
        onClick={onSignIn}
      >
        <span className="dock-glyph flex size-9 shrink-0 items-center justify-center">
          <LogIn className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <Clamp className="type-small font-medium">Keep your chats</Clamp>
          <Clamp className="muted type-tiny">Sign in to save history</Clamp>
        </span>
      </button>
    );
  const own = used !== undefined;
  const source = own
    ? { plan: plan ?? axyaSampleUsage.plan, used, limit: limit ?? axyaSampleUsage.limit, resetsIn: resetsIn ?? axyaSampleUsage.resetsIn }
    : sample
      ? axyaSampleUsage
      : fetched.status === "ready"
        ? fetched
        : null;
  const failed = !own && fetched.status === "error" && !sample;
  const shownLimit = source?.limit ?? null;
  const ratio = source && shownLimit ? Math.min(1, source.used / shownLimit) : 0;
  return (
    <button
      type="button"
      className="dock-card dock-card-button flex w-full flex-col gap-2 px-3 py-2.5 align-left"
      aria-label="Manage plan"
      aria-busy={source || failed ? undefined : true}
      onClick={onManage}
    >
      <span className="flex w-full items-center gap-2">
        {source ? (
          <Clamp className="min-w-0 type-small font-medium">{source.plan} plan</Clamp>
        ) : failed ? (
          <Clamp className="min-w-0 type-small font-medium">Your plan</Clamp>
        ) : (
          <Skeleton className="h-3.5 w-20" />
        )}
        <span className="flex-1" />
        {source && (
          <span className="muted shrink-0 whitespace-nowrap type-tiny">
            {/* As TeXeR's card has it: the relative wording, and on hover the date and time the month resets. */}
            {"resetsAt" in source && source.resetsAt ? (
              <>
                Resets{" "}
                <Tooltip content={resetFormat.format(new Date(source.resetsAt))}>
                  <time dateTime={source.resetsAt} className="cursor-default">
                    in {source.resetsIn}
                  </time>
                </Tooltip>
              </>
            ) : (
              <>Resets in {source.resetsIn}</>
            )}
          </span>
        )}
      </span>
      {/* An unlimited plan has no allowance to measure against, so it stays a count. While the figures arrive the gauge is in its loading state, which holds the card's height. */}
      {failed ? (
        <span className="muted w-full type-tiny">Usage could not be read.</span>
      ) : source && shownLimit === null ? (
        <span className="flex w-full items-baseline justify-between gap-2 type-small">
          <span className="muted">Messages</span>
          <span className="tabular-nums">{source.used} sent</span>
        </span>
      ) : (
        <LinearGauge
          layout="inline"
          label="Messages"
          value={source ? source.used : null}
          state={source ? "ready" : "loading"}
          max={shownLimit ?? axyaSampleUsage.limit}
          showPercent={false}
          /* The card is drawn again on every page, so its figure and bar stand still rather than replaying their count. */
          still
          tone={ratio >= 0.9 ? "danger" : ratio >= 0.7 ? "warning" : "accent"}
        />
      )}
    </button>
  );
}
