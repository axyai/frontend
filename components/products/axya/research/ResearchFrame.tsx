"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CornerDownRight, TriangleAlert, X } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { clock } from "@/lib/axya/media/Transcript";
import { BusyButton, type BusyState } from "@razzui/ui/buttons/BusyButton";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Badge, type BadgeTone } from "@razzui/ui/feedback/Badge";
import { Alert } from "@razzui/ui/feedback/Alert";
import { SegmentedProgress } from "@razzui/ui/feedback/Progress";
import { toast } from "@razzui/ui/feedback/Toast";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { TextShimmer } from "@razzui/ui/motion/TextShimmer";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { MessageMarkdown, StatusMark, useChanged, type ProcessMark } from "@razzui/ui/chat/Conversation";
import { MathText } from "@razzui/ui/content/Math";
import { ResearchReport, type ReportSection } from "@razzui/ui/chat/ResearchReport";
import type { ReferenceSource } from "@razzui/ui/content/References";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import { replyFences, replyMarks } from "@/components/products/axya/ReplyArtifacts";
import { foundReference, dayWords } from "@/components/products/axya/research/FoundSources";
import { useAxyaMe } from "@/lib/axya/Me";
import { failureSentence } from "@razzui/ui/lib/failure";
import { approveResearch, cancelResearch, readResearchRun, stopResearch, useSearchState } from "@/lib/axya/research/ResearchApi";
import { seedResearchText, useResearchText } from "@/lib/axya/research/ResearchText";
import { ENDED, WHERE, readGrounding, readResearch, reportSections, withoutStoredBlocks, type ResearchRecord, type ResearchSource, type ResearchStep, type StepState, type Where } from "@/lib/axya/research/StoredBlocks";
import { cn } from "@razzui/ui/lib/utils";

/* A reply that searched or researched, in the thread. A grounded answer shows its search while it runs (what was searched, then what went wrong, if anything) over the ordinary answer, whose chips and "Used n sources" row carry the web pages and papers. A research run is drawn whole from the block stored with it (lib/axya/research/StoredBlocks.ts), so a reload, a second person, and a restarted server all see the same run: the plan waiting for approval (editable by the person who asked), the run in progress (each step's state, the sources as they are read, a way to stop), the finished report (the kit's ResearchReport, with what remains uncertain and what was read and skipped), or how it ended early. Anything else passes through untouched. */

const WHERE_LABEL: Record<Where, string> = { papers: "Papers", web: "Web", chat: "This chat", library: "Library" };
const WHERE_TONE: Record<Where, BadgeTone> = { papers: "indigo", web: "teal", chat: "neutral", library: "amber" };

const STEP_MARK: Record<StepState, ProcessMark> = { pending: "idle", searching: "running", reading: "running", noting: "running", done: "success", failed: "failure", skipped: "idle" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function whereWords(where: readonly Where[]) {
  const words = where.map((w) => (w === "papers" ? "papers" : w === "web" ? "the web" : w === "chat" ? "this chat’s papers" : "your library"));
  return words.length <= 2 ? words.join(" and ") : `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

function stepWords(step: ResearchStep): string {
  if (step.state === "searching") return `Searching ${whereWords(step.where)}`;
  if (step.state === "reading") return step.read ? `Reading, ${plural(step.read, "source")} so far` : "Reading what was found";
  if (step.state === "noting") return "Taking notes";
  if (step.state === "pending") return "Not started";
  return step.note ?? (step.state === "done" ? "Done" : step.state === "failed" ? "Failed" : "Skipped");
}

/* Which copy of a run is newer: the one a server wrote last, an ended one over a running one written at the same moment. */
function newer(a: ResearchRecord | null, b: ResearchRecord | null) {
  if (!a) return b;
  if (!b) return a;
  if (a.beat_at !== b.beat_at) return a.beat_at > b.beat_at ? a : b;
  return ENDED.has(b.phase) && !ENDED.has(a.phase) ? b : a;
}

export function ResearchReplyFrame({ chatId, message, live, onOpenSource, children }: { chatId: string; message: ChatMessage; live: boolean; onOpenSource?: (source: ReferenceSource) => void; children: ReactNode }) {
  const isResearch = message.role === "assistant" && message.text.includes("```research\n");
  if (isResearch && message.rowId) return <ResearchRun chatId={chatId} rowId={message.rowId} text={message.text} sources={message.sources} onOpenSource={onOpenSource} fallback={children} />;
  if (message.role !== "assistant") return <>{children}</>;
  return (
    <GroundedFrame chatId={chatId} message={message} live={live}>
      {children}
    </GroundedFrame>
  );
}

/* ---------- Grounded answers ---------- */

function GroundedFrame({ chatId, message, live, children }: { chatId: string; message: ChatMessage; live: boolean; children: ReactNode }) {
  const search = useSearchState(live && !message.answering ? chatId : null);
  const record = useMemo(() => (message.text.includes("```grounding\n") ? readGrounding(message.text) : null), [message.text]);
  const searching = search?.state === "searching" ? search : null;
  const notices = record?.notices ?? (search?.state === "done" ? search.notices : []);
  if (!searching && !record && !notices.length) return <>{children}</>;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {searching && (
        <div className="flex min-w-0 items-center gap-2 type-small text-muted-foreground" role="status">
          <TextShimmer text={searching.mode === "both" ? "Searching papers and the web" : searching.mode === "papers" ? "Searching the scholarly indexes" : "Searching the web"} />
          {(searching.queries.web ?? searching.queries.papers) && <Clamp className="min-w-0 type-tiny text-muted-foreground">for “{searching.queries.web ?? searching.queries.papers}”</Clamp>}
        </div>
      )}
      {/* While it searches there is no answer yet, so its empty body (and its caret) waits. */}
      {!searching && children}
      {(notices.length > 0 || record?.development) && !searching && (
        <div className="flex flex-col gap-1">
          {notices.map((notice) => (
            <p key={notice} className="m-0 truncate type-tiny text-muted-foreground">
              {notice}
            </p>
          ))}
          {record?.development && record.queries.web && <p className="m-0 type-tiny text-muted-foreground">Development search source</p>}
        </div>
      )}
    </div>
  );
}

/* ---------- Research runs ---------- */

function ResearchRun({ chatId, rowId, text, sources, onOpenSource, fallback }: { chatId: string; rowId: string; text: string; sources?: ReferenceSource[]; onOpenSource?: (source: ReferenceSource) => void; fallback: ReactNode }) {
  /* The thread's copy, and a fresher one this frame read itself (after an action, or while the live connection was away); the newer wins. */
  const [fetched, setFetched] = useState<string | null>(null);
  const storedRecord = useMemo(() => readResearch(text), [text]);
  const fetchedRecord = useMemo(() => (fetched ? readResearch(fetched) : null), [fetched]);
  const record = newer(storedRecord, fetchedRecord);
  const content = record === fetchedRecord && fetched ? fetched : text;
  const body = useMemo(() => withoutStoredBlocks(content), [content]);
  const me = useAxyaMe().user;
  const asker = !!me && record?.asked_by.id === me.id;
  const phase = record?.phase;

  /* While it runs, a copy older than half a minute is read again from the server, which also notices a run no server is writing any more. */
  const beatAt = record?.beat_at ?? "";
  const lastBeat = useRef(beatAt);
  useEffect(() => {
    lastBeat.current = beatAt;
  }, [beatAt]);
  const running = phase === "running" || phase === "writing";
  useEffect(() => {
    if (!running) return;
    const controller = new AbortController();
    const check = () => {
      const beat = Date.parse(lastBeat.current);
      if (Number.isFinite(beat) && Date.now() - beat < 30_000) return;
      readResearchRun(chatId, rowId, controller.signal).then(
        (row) => setFetched(row.content),
        () => undefined,
      );
    };
    check();
    const timer = window.setInterval(check, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [running, chatId, rowId]);

  if (!record) return <>{fallback}</>;
  const act = (row: { content: string }) => setFetched(row.content);
  return (
    <div className="flex min-w-0 flex-col gap-3" data-research={record.phase}>
      {record.phase === "proposed" ? (
        <PlanCard chatId={chatId} rowId={rowId} record={record} asker={asker} onChanged={act} />
      ) : record.phase === "cancelled" ? (
        <CancelledCard record={record} />
      ) : record.phase === "running" || record.phase === "writing" ? (
        <RunCard chatId={chatId} rowId={rowId} record={record} report={body} asker={asker} sources={sources} onOpenSource={onOpenSource} onChanged={act} />
      ) : record.phase === "complete" ? (
        <ReportCard record={record} report={body} sources={sources} onOpenSource={onOpenSource} />
      ) : (
        <EndedCard record={record} body={body.trim() ? fallback : null} said={Boolean(record.note && body.includes(record.note))} />
      )}
    </div>
  );
}

function Shell({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return (
    <section aria-label={label} className={cn("@container/research flex min-w-0 flex-col border border-line rounded-(--radius-card) bg-panel shadow-(--lit-drop)", className)}>
      {children}
    </section>
  );
}

function Head({ record, status, actions }: { record: ResearchRecord; status: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3.5 pb-3">
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
        <h3 className="m-0 truncate type-base font-semibold leading-[1.4]">{record.title}</h3>
        {status && (
          <div className="m-0 truncate type-small text-muted-foreground" role="status">
            {status}
          </div>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

function WhereBadges({ where }: { where: readonly Where[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {WHERE.filter((w) => where.includes(w)).map((w) => (
        <Badge key={w} tone={WHERE_TONE[w]}>
          {WHERE_LABEL[w]}
        </Badge>
      ))}
    </span>
  );
}

/* What a run may spend, in one line: its ceilings before it runs, its use against them while it runs. */
function Ceilings({ record, used }: { record: ResearchRecord; used?: boolean }) {
  const c = record.ceilings;
  const u = record.used;
  const messages = record.steps.filter((step) => step.round === 0).length + c.follow_ups;
  const text = used ? `${u.sources} of ${c.sources} sources, ${u.model_calls} of ${c.model_calls} model calls` : `Up to ${c.sources} sources, ${plural(c.model_calls, "model call")}, ${c.minutes} minutes, and ${plural(messages, "message")}`;
  return <p className="m-0 truncate type-tiny text-muted-foreground tabular-nums">{text}</p>;
}

type EditStep = { key: number; question: string; where: Where[] };

function PlanCard({ chatId, rowId, record, asker, onChanged }: { chatId: string; rowId: string; record: ResearchRecord; asker: boolean; onChanged: (row: { content: string }) => void }) {
  const steps = record.steps.filter((s) => s.round === 0);
  const [editing, setEditing] = useState<EditStep[] | null>(null);
  const [state, setState] = useState<{ approve: BusyState; cancel: BusyState }>({ approve: "idle", cancel: "idle" });
  const [error, setError] = useState<string | null>(null);
  const keys = useRef(steps.length);
  const max = record.ceilings.sub_questions;
  const list = editing ?? steps.map((s, i) => ({ key: i, question: s.question, where: s.where }));
  const invalid = editing?.some((s) => s.question.trim().length < 3 || s.question.trim().length > 300 || !s.where.length) ?? false;
  const messages = list.length + record.ceilings.follow_ups;
  const approve = async () => {
    setState((s) => ({ ...s, approve: "busy" }));
    setError(null);
    try {
      const row = await approveResearch(chatId, rowId, editing ? editing.map((s) => ({ question: s.question.trim(), where: s.where })) : undefined);
      onChanged(row);
    } catch (reason) {
      setError(failureSentence(reason, "The plan could not be approved."));
      setState((s) => ({ ...s, approve: "idle" }));
    }
  };
  const cancel = async () => {
    setState((s) => ({ ...s, cancel: "busy" }));
    try {
      onChanged(await cancelResearch(chatId, rowId));
    } catch (reason) {
      toast({ title: "The plan was not cancelled", description: failureSentence(reason), tone: "failure" });
      setState((s) => ({ ...s, cancel: "idle" }));
    }
  };
  return (
    <Shell label="Research plan">
      <Head
        record={record}
        status={asker ? null : `Waiting for ${record.asked_by.name}`}
      />
      <ol className="m-0 flex list-none flex-col border-t border-t-line p-0">
        {list.map((step, index) => (
          <li key={step.key} className="flex min-w-0 gap-3 px-4 py-3 [&+&]:border-t [&+&]:border-t-[color-mix(in_oklch,var(--line)_60%,transparent)]">
            <span className="w-5 shrink-0 pt-0.5 type-small font-medium tabular-nums text-muted-foreground">{index + 1}</span>
            {editing ? (
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Textarea aria-label={`Sub-question ${index + 1}`} minRows={1} maxRows={4} maxLength={300} value={step.question} invalid={step.question.trim().length > 0 && step.question.trim().length < 3} onChange={(event) => setEditing(list.map((s) => (s.key === step.key ? { ...s, question: event.target.value } : s)))} />
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Where sub-question ${index + 1} looks`}>
                  {WHERE.filter((w) => record.available.includes(w)).map((w) => {
                    const on = step.where.includes(w);
                    return (
                      <button key={w} type="button" aria-pressed={on} className="inline-flex h-7 items-center gap-1.5 px-2 type-tiny border border-line rounded-(--radius) bg-transparent text-muted-foreground transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground aria-pressed:border-[color-mix(in_oklch,var(--accent)_35%,transparent)] aria-pressed:bg-[color-mix(in_oklch,var(--accent)_12%,transparent)] aria-pressed:text-foreground" onClick={() => setEditing(list.map((s) => (s.key === step.key ? { ...s, where: on ? s.where.filter((x) => x !== w) : [...s.where, w] } : s)))}>
                        {WHERE_LABEL[w]}
                      </button>
                    );
                  })}
                  <span className="flex-1" />
                  {list.length > 1 && (
                    <Button variant="quiet" icon className="size-7 min-h-7 [&>svg]:size-3.5" aria-label={`Remove sub-question ${index + 1}`} onClick={() => setEditing(list.filter((s) => s.key !== step.key))}>
                      <X />
                    </Button>
                  )}
                </div>
                {!step.where.length && <p className="m-0 type-tiny text-(--failure)">Choose at least one place to look.</p>}
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 @min-[560px]/research:flex-row @min-[560px]/research:items-start @min-[560px]/research:gap-4">
                <p className="m-0 min-w-0 flex-1 type-base leading-[1.5] text-pretty">{step.question}</p>
                <WhereBadges where={step.where} />
              </div>
            )}
          </li>
        ))}
        {editing && list.length < max && (
          <li className="border-t border-t-[color-mix(in_oklch,var(--line)_60%,transparent)] px-4 py-2 ps-12">
            <Button
              variant="quiet"
              className="h-8 min-h-8 px-2 type-small"
              onClick={() => {
                keys.current += 1;
                setEditing([...list, { key: keys.current, question: "", where: record.available.filter((w) => w === "papers" || w === "web") }]);
              }}
            >
              Add a sub-question
            </Button>
            <span className="ms-2 type-tiny text-muted-foreground tabular-nums">
              {list.length} of {max}
            </span>
          </li>
        )}
      </ol>
      <footer className="flex flex-col gap-3 border-t border-t-line px-4 py-3">
        {record.note && (
          <Alert tone="warning">
            {record.note}
          </Alert>
        )}
        <Ceilings record={{ ...record, steps: list.map((step, index) => ({ id: `q${index + 1}`, question: step.question, where: step.where, state: "pending", round: 0, parent: null, note: null, read: 0 })) }} />
        {error && (
          <Alert tone="failure">
            {error}
          </Alert>
        )}
        {asker && (
          <div className="flex flex-nowrap items-center gap-2">
            <BusyButton variant="primary" state={state.approve} busyLabel="Starting" disabled={invalid || state.cancel === "busy"} onClick={approve}>
              Approve and run
            </BusyButton>
            {editing ? (
              <Button variant="quiet" onClick={() => setEditing(null)} disabled={state.approve === "busy"}>
                Discard
              </Button>
            ) : (
              <Button onClick={() => setEditing(list)} disabled={state.approve === "busy"}>
                Edit
              </Button>
            )}
            <span className="flex-1" />
            <BusyButton variant="quiet" state={state.cancel} busyLabel="Cancelling" disabled={state.approve === "busy"} onClick={cancel}>
              Cancel
            </BusyButton>
          </div>
        )}
      </footer>
    </Shell>
  );
}

function CancelledCard({ record }: { record: ResearchRecord }) {
  return (
    <Shell label="Cancelled research plan" className="bg-transparent shadow-none">
      <Head record={record} status="Cancelled" />
      <ol className="m-0 flex list-none flex-col gap-1 border-t border-t-line px-4 py-3 ps-16">
        {record.steps.map((step) => (
          <li key={step.id} className="list-decimal type-small text-muted-foreground line-through decoration-[color-mix(in_oklch,var(--muted-foreground)_50%,transparent)]">
            {step.question}
          </li>
        ))}
      </ol>
    </Shell>
  );
}

/* One step of a run: its mark, its question, where it looks, what it is doing, and the sources read for it, which appear as they are read. */
function StepRow({ step, sources, onOpenSource }: { step: ResearchStep; sources: ResearchSource[]; onOpenSource?: (source: ReferenceSource) => void }) {
  const changed = useChanged(step.state);
  const active = step.state === "searching" || step.state === "reading" || step.state === "noting";
  return (
    <li className={cn("flex min-w-0 gap-3 px-4 py-3 [&+&]:border-t [&+&]:border-t-[color-mix(in_oklch,var(--line)_60%,transparent)]", step.round > 0 && "ps-9")} data-state={step.state}>
      <span className="pt-0.5">{step.round > 0 ? <CornerDownRight className="size-4 text-muted-foreground" aria-hidden="true" /> : <StatusMark mark={STEP_MARK[step.state]} changed={changed} />}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1">
          <p className={cn("m-0 min-w-0 flex-1 basis-56 type-small font-medium leading-[1.5] text-pretty", step.state === "pending" && "text-muted-foreground", step.state === "skipped" && "text-muted-foreground")}>
            {step.round > 0 && (
              <Badge tone="purple" className="me-1.5 align-[1px]">
                Follow-up
              </Badge>
            )}
            <MathText text={step.question} />
          </p>
          <WhereBadges where={step.where} />
        </div>
        {step.state !== "pending" && (
          <p className={cn("m-0 flex min-w-0 items-center gap-1.5 truncate type-tiny text-muted-foreground", step.state === "failed" && "text-(--failure)")}>
            {step.round > 0 && <StatusMark mark={STEP_MARK[step.state]} changed={changed} />}
            {active ? <TextShimmer text={stepWords(step)} /> : stepWords(step)}
          </p>
        )}
        {sources.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0 pt-0.5" aria-label="Read for this step">
            {sources.map((source) => (
              <SourceLine key={source.label} source={source} onOpenSource={onOpenSource} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

const KIND_TAG: Record<ResearchSource["kind"], { tag: string; tone: BadgeTone }> = { web: { tag: "Web", tone: "teal" }, paper: { tag: "Paper", tone: "indigo" }, library: { tag: "Library", tone: "amber" }, pdf: { tag: "PDF", tone: "neutral" }, recording: { tag: "Recording", tone: "pink" } };

/* A source read by the run: its label, kind, title, and where it is from; pressing it opens it (the reader for a PDF passage, a new tab for an address). */
function SourceLine({ source, onOpenSource }: { source: ResearchSource; onOpenSource?: (source: ReferenceSource) => void }) {
  const tag = KIND_TAG[source.kind];
  const where = source.kind === "pdf" ? (source.page ? `page ${source.page}` : null) : source.kind === "recording" ? clock(source.start_ms ?? 0) : [source.kind === "web" ? source.site : (source.paper?.venue ?? source.site), dayWords(source.date)].filter(Boolean).join(", ");
  const open = onOpenSource && (source.url || source.pdf_id || source.recording_id) ? () => onOpenSource(foundReference(source, "run")) : undefined;
  const content = (
    <>
      <span className="w-16 shrink-0 type-tiny font-semibold tabular-nums text-accent">{source.label}</span>
      <Badge tone={tag.tone}>{tag.tag}</Badge>
      <Clamp className="min-w-0 shrink-[2] type-small">
        <MathText text={source.title} />
      </Clamp>
      {where && <span className="hidden min-w-0 max-w-[45%] shrink truncate type-tiny text-muted-foreground @min-[520px]/research:inline">{where}</span>}
      {source.flagged && (
        <Tooltip content={source.flagged}>
          <TriangleAlert className="size-3.5 shrink-0 text-(--warning)" aria-label="Flagged" />
        </Tooltip>
      )}
    </>
  );
  return (
    <li className="[animation:message-fade-in_var(--motion-fade-duration)_var(--motion-ease)_both] motion-off:[animation:none]">
      {open ? (
        <button type="button" className="flex w-full min-w-0 items-center gap-2 rounded-(--radius) px-1.5 py-1 text-start border-0 bg-transparent transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover" onClick={open}>
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 items-center gap-2 px-1.5 py-1">{content}</div>
      )}
    </li>
  );
}

function RunCard({ chatId, rowId, record, report, asker, sources, onOpenSource, onChanged }: { chatId: string; rowId: string; record: ResearchRecord; report: string; asker: boolean; sources?: ReferenceSource[]; onOpenSource?: (source: ReferenceSource) => void; onChanged: (row: { content: string }) => void }) {
  const writing = record.phase === "writing";
  const [state, setState] = useState<{ write: BusyState; stop: BusyState }>({ write: "idle", stop: "idle" });
  const liveText = useResearchText(writing ? rowId : null);
  useEffect(() => {
    if (writing) seedResearchText(rowId, report);
  }, [writing, rowId, report]);
  const text = writing ? (liveText && liveText.length >= report.length ? liveText : report) : "";
  const planned = record.steps.filter((s) => s.round === 0);
  const done = record.steps.filter((s) => s.state === "done" || s.state === "failed" || s.state === "skipped").length;
  const current = record.steps.find((s) => s.state === "searching" || s.state === "reading" || s.state === "noting");
  const status = writing ? <TextShimmer text="Writing the report" /> : <TextShimmer text={`Researching ${current ? record.steps.indexOf(current) + 1 : done} of ${record.steps.length}`} />;
  const stop = async (write: boolean) => {
    setState((s) => ({ ...s, [write ? "write" : "stop"]: "busy" }));
    try {
      onChanged(await stopResearch(chatId, rowId, write));
    } catch (reason) {
      toast({ title: write ? "The report was not started" : "The run was not stopped", description: failureSentence(reason), tone: "failure" });
      setState({ write: "idle", stop: "idle" });
    }
  };
  return (
    <Shell label="Research run">
      <Head
        record={record}
        status={status}
        actions={
          asker ? (
            <>
              {!writing && (
                <BusyButton variant="quiet" state={state.write} busyLabel="Asking for the report" disabled={state.stop === "busy"} onClick={() => stop(true)}>
                  Write the report now
                </BusyButton>
              )}
              <BusyButton state={state.stop} busyLabel="Stopping" disabled={state.write === "busy"} onClick={() => stop(false)}>
                Stop
              </BusyButton>
            </>
          ) : (
            <span className="type-tiny text-muted-foreground">Started by {record.asked_by.name}</span>
          )
        }
      />
      <div className="flex flex-col gap-2 px-4 pb-3">
        <SegmentedProgress value={done + (writing ? 1 : 0)} segments={record.steps.length + 1} aria-label="Research progress" valueText={(value, total) => `${value} of ${total} parts done`} />
        <Ceilings record={record} used />
      </div>
      <ol className="m-0 flex list-none flex-col border-t border-t-line p-0" aria-label={`Steps, ${planned.length} planned${record.used.follow_ups ? ` and ${plural(record.used.follow_ups, "follow-up")}` : ""}`}>
        {record.steps.map((step) => (
          <StepRow key={step.id} step={step} sources={record.sources.filter((s) => s.step === step.id)} onOpenSource={onOpenSource} />
        ))}
      </ol>
      {writing && text && (
        <div className="flex min-w-0 flex-col gap-2 border-t border-t-line px-4 py-4" aria-live="off">
          <MessageMarkdown text={text} streaming sources={sources} onOpenSource={onOpenSource} fences={replyFences} marks={replyMarks} idPrefix={`research-${rowId}`} />
        </div>
      )}
    </Shell>
  );
}

/* The labels a piece of the report cites, as its sources. */
function citedIn(body: string, sources: ReferenceSource[] | undefined): ReferenceSource[] {
  const labels = new Set([...body.matchAll(/Source \d+/g)].map((m) => m[0]));
  return (sources ?? []).filter((s) => labels.has(s.label));
}

function ReportCard({ record, report, sources, onOpenSource }: { record: ResearchRecord; report: string; sources?: ReferenceSource[]; onOpenSource?: (source: ReferenceSource) => void }) {
  const parsed = useMemo(() => reportSections(report), [report]);
  const sections: ReportSection[] = parsed.sections.map((section) => ({ id: section.id, heading: section.heading, state: "done", body: section.body, sources: citedIn(section.body, sources) }));
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {record.note && (
        <Alert tone="neutral">
          {record.note}
        </Alert>
      )}
      {parsed.summary && <MessageMarkdown text={parsed.summary} sources={sources} onOpenSource={onOpenSource} idPrefix={`research-summary-${record.created_at}`} />}
      {sections.length > 0 && <ResearchReport title={record.title} sections={sections} sourcesRead={record.used.sources} onOpenSource={onOpenSource} />}
      {parsed.uncertain && (
        <section aria-label="What remains uncertain" className="flex min-w-0 flex-col gap-2 border-s-2 border-s-[color-mix(in_oklch,var(--hue-amber)_60%,transparent)] ps-4">
          <h4 className="m-0 type-small font-semibold">What remains uncertain</h4>
          <MessageMarkdown text={parsed.uncertain} sources={sources} onOpenSource={onOpenSource} idPrefix={`research-uncertain-${record.created_at}`} />
        </section>
      )}
      <RunDetails record={record} onOpenSource={onOpenSource} />
    </div>
  );
}

/* `said`: the reply's own text already carries the note, so the alert would say it a second time. `body` is null for a run that kept nothing: the alert says how it ended and the steps say what each did. */
function EndedCard({ record, body, said }: { record: ResearchRecord; body: ReactNode; said: boolean }) {
  const tone = record.phase === "failed" ? "failure" : "warning";
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!said && <Alert tone={tone} title={record.note ?? (record.phase === "failed" ? "The run failed." : "The run stopped.")} />}
      {body}
      <RunDetails record={record} open />
    </div>
  );
}

/* How a finished run went: its steps, what it read, and what it skipped and why, folded under one line that says the totals. */
function RunDetails({ record, open: startOpen = false, onOpenSource }: { record: ResearchRecord; open?: boolean; onOpenSource?: (source: ReferenceSource) => void }) {
  const [open, setOpen] = useState(startOpen);
  const id = `run-${record.created_at}`;
  const counted = record.counted ? record.counted.amount - record.counted.returned : 0;
  return (
    <section className="min-w-0 border border-line rounded-(--radius-card)" aria-label="How this run went">
      <button type="button" className="flex w-full min-w-0 items-center gap-2 border-0 bg-transparent px-4 py-3 text-start rounded-(--radius-card) transition-[background-color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1 truncate type-small">
          <span className="font-medium">How it ran</span>
          <span className="text-muted-foreground">
            , {plural(record.steps.length, "step")}, {record.skipped.length} skipped, {plural(record.used.model_calls, "model call")}
          </span>
        </span>
        <AnimatedIcon name="chevron-down" active={open} size={14} />
      </button>
      <DisclosureBody open={open} id={id}>
        <div className="flex min-w-0 flex-col border-t border-t-line @container/research">
          <ol className="m-0 flex list-none flex-col p-0">
            {record.steps.map((step) => (
              <StepRow key={step.id} step={step} sources={record.sources.filter((s) => s.step === step.id)} onOpenSource={onOpenSource} />
            ))}
          </ol>
          {record.skipped.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-t-line px-4 py-3">
              <h4 className="m-0 type-small font-semibold">Skipped</h4>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {record.skipped.map((entry, index) => (
                  <li key={`${entry.title}-${index}`} className="flex min-w-0 flex-col gap-0.5 @min-[560px]/research:flex-row @min-[560px]/research:gap-3">
                    <span className="min-w-0 flex-1 truncate type-small">
                      {entry.url ? (
                        <a className="link" href={entry.url} target="_blank" rel="noreferrer noopener">
                          {entry.title}
                        </a>
                      ) : (
                        entry.title
                      )}
                    </span>
                    <span className="truncate type-tiny text-muted-foreground @min-[560px]/research:w-80 @min-[560px]/research:shrink-0">{entry.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="m-0 truncate border-t border-t-line px-4 py-3 type-tiny text-muted-foreground">
            {[record.model.name, record.development ? "development search" : null, record.counted ? `${plural(counted, "message")} counted, ${record.counted.returned} returned` : null].filter(Boolean).join(", ")}
          </p>
        </div>
      </DisclosureBody>
    </section>
  );
}
