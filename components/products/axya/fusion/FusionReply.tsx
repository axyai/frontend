"use client";

import { useMemo, type ReactNode } from "react";
import { GitMerge } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import type { ChatMessage, ChatReplyRequest } from "@/components/products/axya/ChatPanel";
import { FusionLanes } from "@/components/products/axya/fusion/FusionLanes";
import { FusionContext } from "@/components/products/axya/fusion/FusionParts";
import { FusionSummary } from "@/components/products/axya/fusion/FusionSummary";
import { fusionRequest } from "@/lib/axya/fusion/FusionChoice";
import { readFusion, type FusionRecord } from "@/lib/axya/fusion/FusionFormat";
import { ownRun, remoteRun, useFusionRun } from "@/lib/axya/fusion/FusionRuns";
import type { FusionLineup } from "@/lib/api/fusion";

/* A reply that is a fusion, in the thread: its lanes while it is written (this page's own question from the stream, someone else's from the live connection), then the stored row over the answer, and the context its support marks and disagreement blocks read. A reply that is not a fusion passes through untouched. Also the reply's "Answer again" choice, with the same models or as one model, and the body the next request carries. */

export function FusionReplyFrame({ chatId, message, live, children }: { chatId: string; message: ChatMessage; live: boolean; children: ReactNode }) {
  const record = useMemo(() => (message.role === "assistant" ? readFusion(message.text) : null), [message.role, message.text]);
  const key = record || !live || message.role !== "assistant" ? null : message.answering ? (message.parentRowId ? remoteRun(message.parentRowId) : null) : ownRun(chatId);
  const run = useFusionRun(key);
  const view = useMemo(() => ({ record, run }), [record, run]);
  if (!record && !run) return <>{children}</>;
  return (
    <FusionContext.Provider value={view}>
      <div className="flex min-w-0 flex-col gap-5">
        {record ? <FusionSummary record={record} answer={message.text} /> : run ? <FusionLanes run={run} /> : null}
        {/* While the models draft there is no answer yet, so its empty body (and its caret) waits below the lanes. */}
        {run && !record && run.phase === "drafting" ? null : children}
      </div>
    </FusionContext.Provider>
  );
}

/* The provider a stored fusion's model is asked through again: the person's own key's provider, or Axya's keys, or the local test model. */
const askedAs = (record: FusionRecord, provider: string) => (record.source === "platform" ? "platform" : record.source === "local" ? "local" : provider);

/* The lineup a stored fusion ran with. */
export function lineupOfRecord(record: FusionRecord): FusionLineup {
  return { drafters: record.drafts.map((draft) => ({ provider: askedAs(record, draft.provider), model: draft.model })), writer: { provider: askedAs(record, record.writer.provider), model: record.writer.model } };
}

/* How the next "Answer again" of a reply is asked, set by its menu just before the thread runs it. */
let again: { rowId: string; body: { fusion: FusionLineup } | { provider: string; model: string } } | null = null;

/* What a request asks with beyond its text: an "Answer again" choice for this reply, else Fusion when it is on, else nothing (the chosen single model then goes). */
export function fusionBody(request: ChatReplyRequest): { fusion: FusionLineup } | { provider: string; model: string } | null {
  if (request.kind === "regenerate" && again?.rowId === request.replyRowId) {
    const body = again.body;
    again = null;
    return body;
  }
  const lineup = fusionRequest();
  return lineup ? { fusion: lineup } : null;
}

/* "Answer again" beside a stored fused reply: the same models fused again, or the model that wrote it alone. `onAgain` asks the thread to answer this reply again. */
export function FusionAgain({ message, onAgain }: { message: ChatMessage; onAgain: (rowId: string) => void }) {
  const record = useMemo(() => readFusion(message.text), [message.text]);
  if (!record || !message.rowId || record.mode === "none") return null;
  const rowId = message.rowId;
  const lineup = lineupOfRecord(record);
  const run = (body: NonNullable<typeof again>["body"]) => {
    again = { rowId, body };
    onAgain(rowId);
  };
  /* The kit's quiet icon button at the reply actions' size, under the tooltip that names it, opening the menu. */
  return (
    <Tooltip content="Answer again" labels>
      <Menu
        label="Answer again"
        align="start"
        side="top"
        className="menu-content flex flex-col gap-0.5 z-100 w-72 p-(--pad-popover)"
        sections={[
          {
            id: "again",
            items: [
              { id: "same", label: "With the same models", description: `${record.drafts.length} drafts, then ${record.writer.name} writes`, icon: <GitMerge />, onSelect: () => run({ fusion: lineup }) },
              { id: "single", label: "As a single model", description: `${record.writer.name} alone`, onSelect: () => run(lineup.writer) },
            ],
          },
        ]}
        trigger={
          <Button variant="quiet" icon className="reply-action size-7 min-h-7 p-0 [&>svg]:size-3.5" aria-label="Answer again">
            <GitMerge />
          </Button>
        }
      />
    </Tooltip>
  );
}
