"use client";

import { useState, type ReactNode } from "react";
import { Check, CircleHelp } from "@razzui/ui/icons";
import { Scale } from "@/components/AxyaIcons";
import type { MarkdownFenceRenderer } from "@razzui/ui/content/Markdown";
import { MathText } from "@razzui/ui/content/Math";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { HoverCard } from "@razzui/ui/overlays/HoverCard";
import { Popover } from "@razzui/ui/overlays/Popover";
import { PendingArtifact } from "@/components/products/axya/artifacts/Frame";
import { LaneDot, draftsOf, useFusionView } from "@/components/products/axya/fusion/FusionParts";
import { SUPPORT_PATTERN, listWords, readDisagreement, readSupport, type DraftLabel } from "@/lib/axya/fusion/FusionFormat";
import { cn } from "@razzui/ui/lib/utils";

/* What a fused answer draws inline: a support mark after each claim (each drafting model's logo, full for the models that said it, dimmed for those that did not; hovering or focusing it previews which models said it and their own words, pressing it pins that card) and the disagreement block, where the drafts parted and which side the answer took. Both read their models from the reply's FusionContext. */

const pill =
  "mx-1 inline-flex h-5 items-center gap-1 px-1.5 align-[-0.15em] rounded-full border border-line bg-surface text-muted-foreground cursor-pointer [font-family:inherit] transition-[background-color,border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_18%)] data-[state=open]:bg-surface-hover data-[kind=own]:border-dashed data-[kind=unverified]:border-dotted data-[kind=unverified]:border-[color-mix(in_oklch,var(--warning)_55%,var(--line))]";

type Draft = ReturnType<typeof draftsOf>[number];

/* The card behind a mark: who said it, in their own words, and who did not. */
function SupportCard({ mark, drafts, interactive }: { mark: string; drafts: Draft[]; interactive: boolean }) {
  const support = readSupport(mark);
  const took = drafts.filter((draft) => draft.took);
  if (support.kind !== "refs")
    return (
      <div className={cn("flex flex-col gap-1.5", !interactive && "p-3")}>
        <p className="m-0 inline-flex items-center gap-1.5 type-tiny font-medium text-foreground">
          {support.kind === "own" ? "Added when fusing" : (
            <>
              <CircleHelp className="size-3.5 text-warning" aria-hidden="true" />
              Could not be checked
            </>
          )}
        </p>
        <p className="muted m-0 type-small">{support.kind === "own" ? "No draft states this. The model writing the answer added it, so no other model backs it." : "This mark named claims that are not in the drafts, so the server dropped them. Read it as one model’s word."}</p>
      </div>
    );
  const said = support.refs.map((ref) => ({ ref, draft: drafts.find((draft) => draft.label === ref.label) })).filter((entry): entry is { ref: { label: DraftLabel; n: number }; draft: Draft } => Boolean(entry.draft));
  const saidLabels = new Set(said.map((entry) => entry.ref.label));
  const silent = took.filter((draft) => !saidLabels.has(draft.label));
  return (
    <div className={cn("flex min-w-0 flex-col gap-2.5", !interactive && "p-3")}>
      <p className="m-0 type-tiny font-medium text-foreground">{saidLabels.size === took.length && took.length > 1 ? `Said by all ${took.length} models` : `Said by ${saidLabels.size} of ${took.length} ${took.length === 1 ? "model" : "models"}`}</p>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {said.map(({ ref, draft }) => (
          <li key={`${ref.label}${ref.n}`} className="flex min-w-0 gap-2">
            <LaneDot label={ref.label} className="mt-px" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex min-w-0 items-baseline gap-1.5 type-tiny">
                <Clamp className="min-w-0 font-medium text-foreground">{draft.name}</Clamp>
                <span className="muted shrink-0 tabular-nums">claim {ref.n}</span>
              </span>
              <Clamp as="span" lines={4} className="type-small text-foreground">
                <MathText text={draft.claims[ref.n - 1] ?? "Its words were not kept."} />
              </Clamp>
            </span>
          </li>
        ))}
      </ul>
      {silent.length > 0 && (
        /* The line runs the card's whole width: out through its padding (12px in the hover card, the popover's card padding when pinned). */
        <p className={cn("m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-t-line pt-2 type-tiny text-muted-foreground", interactive ? "-mx-(--pad-card) px-(--pad-card)" : "-mx-3 px-3")}>
          {silent.map((draft) => (
            <LaneDot key={draft.label} label={draft.label} hollow />
          ))}
          <span>Not stated by {listWords(silent.map((draft) => draft.name))}</span>
        </p>
      )}
    </div>
  );
}

/* A support mark in running text. */
export function SupportMark({ mark }: { mark: string }) {
  const view = useFusionView();
  const [preview, setPreview] = useState(false);
  const [pinned, setPinned] = useState(false);
  const drafts = draftsOf(view);
  if (!view || drafts.length === 0) return null;
  const support = readSupport(mark);
  const took = drafts.filter((draft) => draft.took);
  const saying = support.kind === "refs" ? new Set(support.refs.map((ref) => ref.label)) : new Set<DraftLabel>();
  const names = took.filter((draft) => saying.has(draft.label)).map((draft) => draft.name);
  const name =
    support.kind === "own" ? "Added when fusing, no draft states it" : support.kind === "unverified" ? "Support could not be checked" : `Said by ${listWords(names)}, ${names.length} of ${took.length} models`;
  return (
    <Popover
      open={pinned}
      onOpenChange={(next) => {
        setPinned(next);
        if (next) setPreview(false);
      }}
      label={name}
      size="md"
      trigger={
        <HoverCard
          open={preview && !pinned}
          onOpenChange={setPreview}
          openDelay={250}
          closeDelay={120}
          size="md"
          className="p-0"
          trigger={
            <button type="button" className={pill} data-kind={support.kind} aria-label={name}>
              {support.kind === "refs" ? (
                took.map((draft) => <LaneDot key={draft.label} label={draft.label} hollow={!saying.has(draft.label)} className="size-3" />)
              ) : support.kind === "own" ? (
                <span className="type-micro leading-none">added</span>
              ) : (
                <CircleHelp className="size-3 text-warning" aria-hidden="true" />
              )}
            </button>
          }
        >
          <SupportCard mark={mark} drafts={drafts} interactive={false} />
        </HoverCard>
      }
    >
      <SupportCard mark={mark} drafts={drafts} interactive />
    </Popover>
  );
}

/* Where the drafts parted: what about, each side with the models that took it and their words, the side the answer follows, and why. */
export function DisagreementBlock({ code }: { code: string }) {
  const view = useFusionView();
  const drafts = draftsOf(view);
  const read = readDisagreement(code);
  const nameOf = (label: DraftLabel) => drafts.find((draft) => draft.label === label)?.name ?? `Draft ${label}`;
  return (
    <section className="overflow-hidden rounded-(--radius-card) border border-line bg-card" aria-label={read.on ? `The models disagree on ${read.on}` : "The models disagree"}>
      {/* One phrase, as it would be said: what they disagree on follows the words, with no mark and no label over it. */}
      <header className="border-b border-b-line bg-surface px-3.5 py-2.5 type-small font-medium text-foreground">
        The models disagree
        {read.on && (
          <>
            {" on "}
            <MathText text={read.on.charAt(0).toLowerCase() + read.on.slice(1)} />
          </>
        )}
      </header>
      <ul className="m-0 flex list-none flex-col p-0">
        {read.sides.map((side, index) => (
          <li key={index} className="flex min-w-0 flex-col gap-1 border-t border-t-line px-3.5 py-2.5 first:border-t-0 data-chosen:bg-[color-mix(in_oklch,var(--success)_6%,transparent)]" data-chosen={side.chosen || undefined}>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 type-tiny">
              {side.labels.length ? (
                <span className="inline-flex items-center gap-1">
                  {side.labels.map((label) => (
                    <LaneDot key={label} label={label} />
                  ))}
                </span>
              ) : (
                <CircleHelp className="size-3 text-warning" aria-hidden="true" />
              )}
              <span className="font-medium text-foreground">{side.labels.length ? listWords(side.labels.map(nameOf)) : "Not traceable to a draft"}</span>
              {side.refs.length > 0 && <span className="muted tabular-nums">{side.refs.join(", ")}</span>}
              {side.chosen && (
                <span className="ms-auto inline-flex items-center gap-1 text-success light:text-[color-mix(in_oklch,var(--success)_78%,var(--foreground))]">
                  <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                  The answer follows this
                </span>
              )}
            </span>
            <p className="m-0 type-small text-foreground">
              <MathText text={side.text} />
            </p>
          </li>
        ))}
      </ul>
      {(read.why || read.sided === "neither") && (
        <p className="m-0 border-t border-t-line bg-surface px-3.5 py-2.5 type-small text-foreground">
          {read.sided === "neither" && <span className="font-medium">The answer does not take a side. </span>}
          {read.why && (
            <>
              <span className="text-muted-foreground">Why: </span>
              <MathText text={read.why} />
            </>
          )}
        </p>
      )}
    </section>
  );
}

/* Markdown's renderers for a fused reply's own fences: the disagreement block (a quiet pending line while it is still being written), and the stored record, which is never drawn as text. */
export const fusionFences: Record<string, MarkdownFenceRenderer> = {
  disagreement: (fence) =>
    fence.complete ? <DisagreementBlock key={`fence-${fence.index}`} code={fence.code} /> : <PendingArtifact key={`fence-${fence.index}`} label="Disagreement" glyph={<Scale />} lines={fence.code.split("\n").filter((line) => line.trim()).length} />,
  fusion: () => null,
};

/* MessageMarkdown's inline marks for a reply: each "[Support: …]" becomes its SupportMark. */
export const fusionMarks = {
  pattern: SUPPORT_PATTERN,
  render: (part: string, key: string): ReactNode => <SupportMark key={key} mark={part} />,
};
