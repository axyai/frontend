"use client";

import { useId, useMemo, useState, type CSSProperties } from "react";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { AgentLanes, type AgentLane } from "@razzui/ui/chat/AgentLanes";
import { MessageMarkdown, StatusMark, type ProcessMark } from "@razzui/ui/chat/Conversation";
import { MathText } from "@razzui/ui/content/Math";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { LaneDot, LaneStack, shortNames } from "@/components/products/axya/fusion/FusionParts";
import { disagreementCount, listWords, readDisagreement, readSupport, type DraftLabel, type DraftStatus, type FusionRecord, type StoredDraft } from "@/lib/axya/fusion/FusionFormat";
import { cn } from "@razzui/ui/lib/utils";

/* A fused reply once it is stored: one quiet row above the answer ("Fused from 3 models", who they were, how many disagreements), collapsed by default, that opens the comparison: each draft side by side in its hue with its numbered claims, the claims the answer leans on marked, the whole draft a press away, how the support marks checked out on the server, and the run's timeline (chat/AgentLanes). Everything is read from the block stored in the message, so it is the same after a reload and for everyone in the chat. */

const statusMark: Record<DraftStatus, ProcessMark> = { complete: "success", failed: "failure", timeout: "failure", empty: "failure", stopped: "idle", left_out: "idle" };
const statusWords: Record<DraftStatus, string> = { complete: "Drafted", failed: "Failed", timeout: "Too slow", empty: "Empty", stopped: "Stopped", left_out: "Left out" };

/* Every claim the answer's marks and disagreement sides lean on, as "A2". */
function citedClaims(answer: string): Set<string> {
  const cited = new Set<string>();
  for (const match of answer.matchAll(/\[Support:\s*[^\][\n]*\]/g)) {
    const support = readSupport(match[0]);
    if (support.kind === "refs") for (const ref of support.refs) cited.add(`${ref.label}${ref.n}`);
  }
  for (const match of answer.matchAll(/```disagreement\n((?:[^`]|`(?!``))*?)\n```/g)) for (const side of readDisagreement(match[1]).sides) for (const ref of side.refs) cited.add(ref);
  return cited;
}

const thousands = (n: number) => n.toLocaleString("en-US");

/* One draft in the comparison: who wrote it, how it ended, its claims numbered as the final model read them (those the answer leans on marked in its hue), and the whole draft on request. */
function DraftColumn({ draft, cited }: { draft: StoredDraft; cited: Set<string> }) {
  const id = useId();
  const [whole, setWhole] = useState(false);
  const bad = draft.status === "failed" || draft.status === "timeout" || draft.status === "empty";
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-(--radius-card) border border-line bg-card" aria-label={`${draft.name}, ${statusWords[draft.status].toLowerCase()}`}>
      <header className="flex min-w-0 items-center gap-2 px-3 pt-2.5 pb-2">
        <LaneDot label={draft.label} provider={draft.provider} />
        <span className="flex min-w-0 flex-1 flex-col">
          <Clamp className="type-small font-medium text-foreground">{draft.name}</Clamp>
          <Clamp className="type-micro text-muted-foreground">
            {draft.provider_name}, {statusWords[draft.status]}
          </Clamp>
        </span>
        <StatusMark mark={statusMark[draft.status]} changed={false} />
      </header>
      {draft.note && <p className={cn("m-0 px-3 pb-2 type-tiny", bad ? "text-(--failure) light:text-[color-mix(in_oklch,var(--failure),var(--foreground)_20%)]" : "text-muted-foreground")}>{draft.note}</p>}
      {draft.claims.length > 0 ? (
        <ol className="m-0 flex list-none flex-col gap-2 border-t border-t-line px-3 py-2.5" aria-label={`${draft.name}’s claims`}>
          {draft.claims.map((claim, index) => {
            const ref = `${draft.label}${index + 1}`;
            const used = cited.has(ref);
            const given = index < draft.offered;
            return (
              <li key={ref} className="flex min-w-0 gap-2 type-small" data-used={used || undefined}>
                <span className={cn("w-6 shrink-0 pt-px text-end type-tiny tabular-nums", used ? "font-semibold text-foreground" : "text-muted-foreground")} aria-label={`Claim ${index + 1}${used ? ", used in the answer" : ""}${given ? "" : ", not given to the final model"}`}>
                  {ref}
                </span>
                <span className={cn("min-w-0 flex-1", used ? "text-foreground" : "text-muted-foreground", !given && "opacity-60")}>
                  <MathText text={claim} />
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="muted m-0 border-t border-t-line px-3 py-2.5 type-small">{!draft.text ? "Nothing arrived from this model." : draft.status === "complete" ? "No numbered claims were found in this draft." : "It did not finish, so its claims were not compared."}</p>
      )}
      {draft.text && (
        <div className="mt-auto border-t border-t-line">
          <button type="button" className="flex w-full items-center gap-1.5 border-0 bg-transparent px-3 py-2 type-tiny text-muted-foreground [font:inherit] transition-[color,background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground" aria-expanded={whole} aria-controls={id} onClick={() => setWhole(!whole)}>
            {whole ? (draft.status === "complete" ? "Hide the whole draft" : "Hide what arrived") : draft.status === "complete" ? "Show the whole draft" : "Show what arrived"}
            <AnimatedIcon name="chevron-down" active={whole} size={12} />
          </button>
          <DisclosureBody open={whole} id={id}>
            <div className="max-h-96 overflow-auto px-3 pb-3">
              {whole && <MessageMarkdown text={draft.text} className="text-[13px] leading-[1.6]" idPrefix={`draft-${draft.label}`} />}
              {draft.cut && <p className="muted m-0 pt-2 type-tiny">The stored draft was shortened to keep the reply small.</p>}
            </div>
          </DisclosureBody>
        </div>
      )}
    </article>
  );
}

/* The drafts side by side on a wide pane, one at a time behind a tab per model on a narrow one. */
function DraftGrid({ record, cited }: { record: FusionRecord; cited: Set<string> }) {
  const id = useId();
  const [chosen, setChosen] = useState<DraftLabel>(record.drafts[0]?.label ?? "A");
  const current = record.drafts.find((draft) => draft.label === chosen) ?? record.drafts[0];
  const short = shortNames(record.drafts.map((draft) => draft.name));
  return (
    <div className="@container/drafts min-w-0">
      <div className="hidden items-start gap-2.5 @min-[600px]/drafts:grid @min-[600px]/drafts:grid-cols-[repeat(var(--drafts),minmax(0,1fr))]" style={{ "--drafts": record.drafts.length } as CSSProperties}>
        {record.drafts.map((draft) => (
          <DraftColumn key={draft.label} draft={draft} cited={cited} />
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-2 @min-[600px]/drafts:hidden">
        <TabStrip
          label="Drafts"
          size="sm"
          fill
          controls={`${id}-draft`}
          value={current?.label ?? "A"}
          onChange={setChosen}
          items={record.drafts.map((draft, index) => ({ id: draft.label, label: short[index], title: draft.name }))}
        />
        {current && (
          <div id={`${id}-draft`} role="tabpanel" aria-label={current.name}>
            <DraftColumn draft={current} cited={cited} />
          </div>
        )}
      </div>
    </div>
  );
}

/* The run on chat/AgentLanes: the final model as the lead, waiting while the drafts run and then writing; each draft a lane with its one step, failed or slow ones marked as failed with the reason. */
function lanesOf(record: FusionRecord): AgentLane[] {
  const s = (ms: number) => Math.max(0, ms) / 1000;
  const first = Math.min(...record.drafts.filter((draft) => draft.status !== "left_out").map((draft) => draft.start_ms), record.final_start_ms ?? Infinity);
  const lead: AgentLane = {
    id: "writer",
    name: record.writer.name,
    steps: [
      { id: "ask", tool: "think", name: "ask_models", label: `Asks ${record.drafts.filter((draft) => draft.status !== "left_out").length} models`, start: 0, end: Math.max(0.05, s(first === Infinity ? 0 : first)) },
      ...(record.final_start_ms !== null && record.final_end_ms !== null ? [{ id: "fuse", tool: "write" as const, name: "fuse_drafts", label: "Writes the fused answer", start: s(record.final_start_ms), end: Math.max(s(record.final_start_ms) + 0.05, s(record.final_end_ms)), output: { support_marks: record.support.marks, references_checked: record.support.checked, dropped: record.support.dropped } }] : []),
    ],
  };
  const drafts: AgentLane[] = record.drafts.map((draft) => ({
    id: draft.label,
    name: draft.name,
    summary: draft.status === "complete" ? `${draft.claims.length} numbered claims` : undefined,
    steps: [
      {
        id: `draft-${draft.label}`,
        tool: "write",
        name: "draft",
        label: draft.status === "left_out" ? "Left out before it started" : `Drafts an answer`,
        start: s(draft.start_ms),
        end: Math.max(s(draft.start_ms) + 0.05, s(draft.end_ms)),
        output: draft.status === "complete" ? { claims: draft.claims.length, tokens_in: draft.input_tokens, tokens_out: draft.output_tokens } : undefined,
        errorText: draft.status === "complete" ? undefined : (draft.note ?? statusWords[draft.status]),
      },
    ],
  }));
  return [lead, ...drafts];
}

/* The row and, open, the comparison. */
export function FusionSummary({ record, answer }: { record: FusionRecord; answer: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"drafts" | "timeline">("drafts");
  const cited = useMemo(() => citedClaims(answer), [answer]);
  const took = record.drafts.filter((draft) => draft.status === "complete");
  const disagreements = disagreementCount(answer);
  const title =
    record.mode === "fused" ? `Fused from ${took.length} models` : record.mode === "single" ? "Answered by one model" : record.drafts.some((draft) => draft.status === "stopped") ? "Stopped while drafting" : "Not fused";
  const who = record.mode === "fused" ? listWords(took.map((draft) => draft.name)) : record.mode === "single" ? record.writer.name : `${took.length} of ${record.drafts.length} drafts finished`;
  const { support } = record;
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Fusion">
      <button type="button" className="group/fusion-row inline-flex min-w-0 max-w-full items-center gap-2.5 self-start border-0 bg-transparent p-0 type-small text-muted-foreground [font:inherit] rounded-(--radius) transition-[color] duration-(--motion-control-duration) ease-[ease] hover:text-foreground" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <LaneStack labels={(record.mode === "none" ? record.drafts : took).map((draft) => draft.label)} providers={(record.mode === "none" ? record.drafts : took).map((draft) => draft.provider)} />
        <span className="shrink-0 font-medium text-foreground">{title}</span>
        <Clamp className="min-w-0">{who}</Clamp>
        {disagreements > 0 && <span className="shrink-0 tabular-nums">{disagreements === 1 ? "1 disagreement" : `${disagreements} disagreements`}</span>}
        <AnimatedIcon name="chevron-down" active={open} size={14} className="shrink-0" />
      </button>
      {record.mode === "single" && record.note && (
        <p className="muted m-0 type-small">{record.note}</p>
      )}
      <DisclosureBody open={open} id={id}>
        <div className="flex min-w-0 flex-col gap-3 pt-2 pb-1">
          {record.mode === "fused" && (
            <TabStrip
              label="Compare by"
              size="sm"
              value={view}
              onChange={setView}
              items={tabItems([
                { value: "drafts", label: "Drafts side by side" },
                { value: "timeline", label: "Timeline" },
              ] as const)}
              className="self-start"
            />
          )}
          {view === "timeline" && record.mode === "fused" ? <AgentLanes task={`${took.length} drafts, then ${record.writer.name} wrote the answer`} lanes={lanesOf(record)} autoplay={false} /> : <DraftGrid record={record} cited={cited} />}
          <p className="muted m-0 type-tiny">
            {/* Short enough for one line: how the answer's claim references checked out against the drafts, then what the run cost. */}
            {record.mode === "fused"
              ? support.checked === 0
                ? "The answer names no draft claims"
                : support.dropped === 0 && support.unverifiable === 0
                  ? `All ${thousands(support.checked)} claim references are in the drafts`
                  : `${thousands(support.checked)} claim references checked, ${thousands(support.dropped)} dropped for naming no claim${support.unverifiable ? `, ${thousands(support.unverifiable)} with nothing to check` : ""}`
              : record.mode === "single"
                ? "One draft, so nothing to compare"
                : "No answer was written"}
            {", "}
            {record.calls} model {record.calls === 1 ? "call" : "calls"}
            {record.input_tokens + record.output_tokens > 0 ? `, ${thousands(record.input_tokens)} tokens in, ${thousands(record.output_tokens)} out` : ""}
          </p>
        </div>
      </DisclosureBody>
    </section>
  );
}
