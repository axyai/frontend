"use client";

import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import type { PlanLimitRefusal } from "@/lib/api/usage";
import { countedProvider, messagesLeftIfFew, openPlans, resetDay, usePlanUsage } from "@/lib/axya/PlanUsage";
import { useChatModels } from "@/lib/axya/ChatModels";

/* What the composer says about the plan: a quiet line when few of the month's messages are left, and the notice when the server refused a message for the plan (the message itself stays in the composer). The server keeps the limit; these only say where it stands and lead to the plans. */

const TITLES: Record<string, string> = {
  messages: "This month’s messages are used",
  audio_recordings: "This month’s audio recordings are used",
  video_seconds: "This month’s video analysis is used",
  upload_bytes: "This file is larger than your plan uploads",
  files_per_upload: "More files than your plan uploads at once",
  premium_models: "Premium models are not on your plan",
  fusion_models: "Fusion is not on your plan",
};

/* The notice over the composer after a refusal: what happened in the server's words, when it resets, and the way to the plans. */
export function PlanLimitNotice({ refusal, onDismiss }: { refusal: PlanLimitRefusal; onDismiss: () => void }) {
  return (
    <Alert
      tone="warning"
      title={TITLES[refusal.measure] ?? "Not on your plan"}
      onDismiss={onDismiss}
      actions={
        <>
          <Button variant={refusal.upgrade ? "primary" : "raised"} onClick={openPlans}>
            {refusal.upgrade ? "See plans" : "Plans and usage"}
          </Button>
        </>
      }
      className="pb-2"
    >
      <p>{refusal.message}</p>
    </Alert>
  );
}

/* A quiet line over the composer while few messages are left this month. */
export function MessagesLeftLine({ left, plan, resetsAt }: { left: number; plan: string; resetsAt: string }) {
  return (
    <p className="muted m-0 flex flex-wrap items-baseline gap-x-1.5 px-1 pb-2 type-tiny" role="status">
      <span className="tabular-nums">
        {left === 0 ? `No messages left on ${plan}` : `${left} ${left === 1 ? "message" : "messages"} left on ${plan}`} until {resetDay(resetsAt)}.
      </span>
      <button type="button" className="link type-tiny" onClick={openPlans}>
        See plans
      </button>
    </p>
  );
}

/* What sits over the composer for the plan: the refusal's notice when there is one, else the quiet line while few messages are left and the chosen model counts against the month (a person's own key does not). Nothing while the month is unknown. */
export function PlanComposerNotice({ refusal, onDismiss }: { refusal?: PlanLimitRefusal | null; onDismiss?: () => void }) {
  const usage = usePlanUsage();
  const { choice } = useChatModels();
  if (refusal) return <PlanLimitNotice refusal={refusal} onDismiss={onDismiss ?? (() => undefined)} />;
  if (usage.status !== "ready" || !countedProvider(choice?.provider)) return null;
  const left = messagesLeftIfFew(usage.usage);
  if (left === null) return null;
  return <MessagesLeftLine left={left} plan={usage.usage.plan_name} resetsAt={usage.usage.period.resets_at} />;
}
