"use client";

import { useId, useState, type CSSProperties } from "react";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { MessageMarkdown, StatusMark, useChanged, type ProcessMark } from "@razzui/ui/chat/Conversation";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { TextShimmer } from "@razzui/ui/motion/TextShimmer";
import { TailText } from "@razzui/ui/motion/TailText";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { LaneDot, LaneStack, shortNames } from "@/components/products/axya/fusion/FusionParts";
import { listWords, type DraftLabel } from "@/lib/axya/fusion/FusionFormat";
import type { FusionRun, Lane, LaneStatus } from "@/lib/axya/fusion/FusionRuns";
import { cn } from "@razzui/ui/lib/utils";

/* A fusion while it is written: one lane per drafting model in its own hue, side by side on a wide pane and one at a time behind a switcher on a narrow one, each showing the last lines of its draft as they arrive (TailText, so nothing below moves), its status, and how it ended. Once the drafts are in, the lanes fold into one quiet row that says who is writing the answer, and open again from it. */

const marks: Record<LaneStatus, ProcessMark> = { running: "running", complete: "success", failed: "failure", timeout: "failure", empty: "failure", stopped: "idle", left_out: "idle" };

const endWords = (lane: Lane) => {
  if (lane.status === "running") return null;
  if (lane.status === "complete") return `${lane.claims} ${lane.claims === 1 ? "claim" : "claims"}`;
  if (lane.status === "stopped") return "Stopped";
  return lane.note ?? (lane.status === "timeout" ? "Too slow, left out" : "Failed, left out");
};

/* One lane: the model, its status mark, the last lines of its draft, and how it ended. */
export function LaneCard({ lane, className }: { lane: Lane; className?: string }) {
  const mark = marks[lane.status];
  const changed = useChanged(mark);
  const ended = endWords(lane);
  const bad = lane.status === "failed" || lane.status === "timeout" || lane.status === "empty";
  return (
    <article className={cn("flex min-w-0 flex-col overflow-hidden rounded-(--radius-card) border border-line bg-card data-quiet:opacity-75", className)} data-quiet={lane.status === "left_out" || undefined} aria-label={`${lane.name}, ${lane.status === "running" ? "drafting" : (ended ?? "").toLowerCase()}`}>
      <header className="flex min-w-0 items-center gap-2 px-3 pt-2.5 pb-1.5">
        <LaneDot label={lane.label} provider={lane.provider} />
        <span className="flex min-w-0 flex-1 flex-col">
          <Clamp className="type-small font-medium text-foreground">{lane.name}</Clamp>
          <Clamp className="type-micro text-muted-foreground">{lane.providerName}</Clamp>
        </span>
        <StatusMark mark={mark} changed={changed} />
      </header>
      <div className="min-w-0 flex-1 px-3">
        {lane.text ? (
          <TailText lines={8} reserve className="type-small leading-[1.6] text-muted-foreground">
            <MessageMarkdown text={lane.text} streaming={lane.status === "running"} className="text-[13px] leading-[1.6] text-muted-foreground" idPrefix={`lane-${lane.label}`} />
          </TailText>
        ) : (
          <p className="muted m-0 type-small leading-[1.6]">{lane.status === "running" ? <TextShimmer text="Starting its draft" /> : lane.status === "left_out" ? "Not asked." : "Nothing arrived."}</p>
        )}
      </div>
      <p className={cn("m-0 min-h-8 border-t border-t-line px-3 py-1.5 type-tiny", bad ? "text-(--failure) light:text-[color-mix(in_oklch,var(--failure),var(--foreground)_20%)]" : "text-muted-foreground")}>
        {lane.status === "running" ? "Drafting" : ended}
      </p>
    </article>
  );
}

/* The lanes: a grid of cards on a wide pane, a tab per model and one card on a narrow one. */
export function LaneGrid({ lanes }: { lanes: Lane[] }) {
  const id = useId();
  const [chosen, setChosen] = useState<DraftLabel>(lanes[0]?.label ?? "A");
  const current = lanes.find((lane) => lane.label === chosen) ?? lanes[0];
  const short = shortNames(lanes.map((lane) => lane.name));
  return (
    <div className="@container/lanes min-w-0">
      <div className="hidden gap-2.5 @min-[600px]/lanes:grid @min-[600px]/lanes:grid-cols-[repeat(var(--lanes),minmax(0,1fr))]" style={{ "--lanes": lanes.length } as CSSProperties}>
        {lanes.map((lane) => (
          <LaneCard key={lane.label} lane={lane} />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-2 @min-[600px]/lanes:hidden">
        <TabStrip
          label="Drafting models"
          size="sm"
          fill
          controls={`${id}-lane`}
          value={current?.label ?? "A"}
          onChange={setChosen}
          items={lanes.map((lane, index) => ({ id: lane.label, label: short[index], title: lane.name }))}
        />
        {current && (
          <div id={`${id}-lane`} role="tabpanel" aria-label={current.name}>
            <LaneCard lane={current} />
          </div>
        )}
      </div>
    </div>
  );
}

/* The run as a whole: what is happening in one line over the lanes, the lanes while they draft, and the folded row once the final model writes. */
export function FusionLanes({ run }: { run: FusionRun }) {
  const id = useId();
  const [opened, setOpened] = useState<boolean | null>(null);
  const drafting = run.phase === "drafting";
  const open = opened ?? drafting;
  const asked = run.lanes.filter((lane) => lane.status !== "left_out");
  const done = asked.filter((lane) => lane.status === "complete");
  const head =
    run.phase === "drafting"
      ? `Drafting with ${asked.length} models`
      : run.phase === "writing"
        ? run.mode === "single"
          ? "Answering with the one draft that finished"
          : `Fusing ${done.length} drafts`
        : run.mode === null
          ? "Stopped while the models were drafting"
          : "The fusion did not finish";
  const detail =
    run.phase === "drafting"
      ? `then ${run.writer.name} writes the answer`
      : run.phase === "writing" && run.mode === "fused"
        ? `${run.writer.name} is writing the answer${run.trimmed ? ", from drafts shortened evenly to fit" : ""}`
        : null;
  return (
    <section className="flex min-w-0 flex-col gap-2" aria-label="Fusion">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <button type="button" className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 border-0 bg-transparent p-0 type-small text-muted-foreground [font:inherit] text-start rounded-(--radius) transition-[color] duration-(--motion-control-duration) ease-[ease] hover:text-foreground" aria-expanded={open} aria-controls={id} onClick={() => setOpened(!open)}>
          <LaneStack labels={asked.map((lane) => lane.label)} providers={asked.map((lane) => lane.provider)} />
          <span className="font-medium text-foreground">{run.phase === "ended" ? head : <TextShimmer text={head} />}</span>
          {detail && <span className="min-w-0">{detail}</span>}
          <AnimatedIcon name="chevron-down" active={open} size={14} />
        </button>
      </div>
      {run.mode === "single" && run.message && <p className="muted m-0 type-small">{run.message}</p>}
      <DisclosureBody open={open} id={id}>
        <div className="pt-1">
          <LaneGrid lanes={run.lanes} />
        </div>
      </DisclosureBody>
      <p className="sr-only" aria-live="polite">
        {run.phase === "writing" ? (run.mode === "single" ? (run.message ?? "") : `${listWords(done.map((lane) => lane.name))} finished. ${run.writer.name} is writing the answer.`) : ""}
      </p>
    </section>
  );
}
