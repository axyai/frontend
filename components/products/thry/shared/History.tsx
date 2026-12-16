"use client";

import { useEffect, useRef, useState } from "react";
import { CircleHelp } from "@razzui/ui/icons";
import { CodeDiff } from "@razzui/ui/content/CodeDiff";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Avatar } from "@razzui/ui/people/Avatar";
import { Modal } from "@razzui/ui/overlays/Modal";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { SEED_NOW } from "@/lib/sample/people";
import { cn } from "@razzui/ui/lib/utils";

/* The history timeline's rail, an item, its dot (current, first), and a commit's hash chip, which Axya's version history and the frontmatter's history draw too. */
export const timelineItem = "group/timeline-item";
export const timelineRail = "relative flex w-4 shrink-0 justify-center before:content-[''] before:absolute before:top-3.5 before:-bottom-3.5 before:left-1/2 before:w-px before:bg-line before:[transform:translateX(-50%)] group-last/timeline-item:before:hidden";
export const timelineDot = "mt-1.5 size-2.5 shrink-0 relative rounded-full border-[length:1.5px] border-[color-mix(in_oklch,var(--line),var(--foreground)_35%)] bg-panel";
export const timelineDotCurrent = "border-accent bg-accent shadow-[0_0_0_3px_color-mix(in_oklch,var(--accent)_22%,transparent)]";
export const timelineDotFirst = "border-dashed";
export const hashChipCommit = "text-accent";

/* The sample histories count back from the seed's clock, so they read the same on the server, in the first client render, and on any later day. */
export const SAMPLE_NOW = SEED_NOW.getTime();
/* A moment so many days before the seed's clock, as ISO. */
export const daysBeforeSeed = (days: number) => new Date(SAMPLE_NOW - days * 86_400_000).toISOString();

/* History of one block, read only. Every theorem, lemma, definition, statement, or proof carries a fixed block id, a hash that identifies it across edits; each edit to it is a commit with its own hash. The dialog shows the block id in its header, like a repository shows a file, and the commits down a timeline, like a log: newest first, the current version marked, each with its short hash, summary, author, time, and the change it made. The question mark goes to the docs page that explains the model; nothing here restores, that belongs to edit mode. */

export type HistoryEntry = {
  hash: string;
  summary: string;
  author: string;
  /* When the commit was made, ISO with an offset; sample entries count back from the seed's clock and are shown against it. */
  at: string;
  /* What kind of change, shown as a small tag. */
  kind?: "created" | "statement" | "name" | "proof" | "moved";
  /* The line before and after, for the inline diff. */
  diff?: { before?: string; after?: string };
};

/* Deterministic 7-hex-character hash of a string, so ids are stable across renders and readable at a glance. */
export function shortHash(input: string) {
  let h = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    h ^= input.charCodeAt(index);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0").slice(0, 7);
}

const kindLabel: Record<NonNullable<HistoryEntry["kind"]>, string> = {
  created: "Created",
  statement: "Statement",
  name: "Name",
  proof: "Proof",
  moved: "Moved",
};

export function HashChip({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /* The chip shows the hash; its Tooltip says what the hash is, and Copied once the clipboard has it. */
  return (
    <Tooltip content={copied ? "Copied" : `${label}: ${value}`}>
      <button
        type="button"
        data-part="hash-chip"
        className={cn("inline-flex h-6 items-center gap-1 px-1 group/hash-chip border-0 rounded-(--radius-inset) bg-transparent text-muted-foreground [font-family:ui-monospace,monospace] type-tiny tracking-[0.02em] transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground focus-visible:bg-surface-hover focus-visible:text-foreground", className)}
        aria-label={copied ? "Copied" : `${label} ${value}, copy`}
        onClick={(event) => {
          event.stopPropagation();
          /* Copied only once the clipboard has taken the hash. */
          void navigator.clipboard
            ?.writeText(value)
            .then(() => {
              setCopied(true);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setCopied(false), 1400);
            })
            .catch(() => {});
        }}
      >
        <span className="opacity-[0.55]" aria-hidden="true">
          #
        </span>
        <span className="hash-chip-text">{value}</span>
        {/* One glyph that turns into a check: hidden until hover or focus, and shown while it reads Copied. */}
        <AnimatedIcon name="copy" active={copied} className={cn("size-3", !copied && "text-muted-foreground opacity-0 transition-[opacity] duration-(--motion-control-duration) ease-[ease] group-hover/hash-chip:opacity-100 group-focus-visible/hash-chip:opacity-100")} />
      </button>
    </Tooltip>
  );
}

export function HistoryDialog({
  open,
  onClose,
  label,
  blockId,
  entries,
}: {
  open: boolean;
  onClose: () => void;
  /* "Theorem 3.1", "Proof", "Definition 1.2". */
  label: string;
  blockId: string;
  /* Newest first. */
  entries: HistoryEntry[];
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`History of ${label}`}
      size="md"
      headerExtra={
        <span className="flex items-center gap-1">
          <HashChip value={blockId} label="Block id" />
          <Tooltip content="What is block history?" labels>
            <a href="#docs" className="inline-flex size-7 items-center justify-center rounded-(--radius) text-muted-foreground transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground">
              <CircleHelp className="size-4" aria-hidden="true" />
            </a>
          </Tooltip>
        </span>
      }
    >
      <ScrollFade className="min-h-0 flex-1">
        <div className="px-5 pt-4 pb-5">
          <ol className="relative" aria-label="Commits">
            {entries.map((entry, index) => {
              const current = index === 0;
              const first = index === entries.length - 1;
              return (
                <li
                  key={entry.hash}
                  className={cn(
                    "group relative flex gap-4", timelineItem,
                  )}
                >
                  <span
                    className={timelineRail}
                    aria-hidden="true"
                  >
                    <span
                      data-part="timeline-dot"
                      data-current={current || undefined}
                      data-first={first || undefined}
                      className={cn(timelineDot,
                        current && timelineDotCurrent,
                        first && timelineDotFirst,
                      )}
                    />
                  </span>
                  <div className="min-w-0 flex-1 pb-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <HashChip
                        value={entry.hash}
                        label="Commit"
                        className={hashChipCommit}
                      />
                      {current && (
                        <span className="px-1.5 type-micro rounded-full leading-[18px] bg-[color-mix(in_oklch,var(--accent)_16%,transparent)] text-accent font-semibold">
                          Current
                        </span>
                      )}
                      {entry.kind && (
                        <span className="px-1.5 type-micro rounded-full bg-surface text-muted-foreground leading-[18px]">
                          {kindLabel[entry.kind]}
                        </span>
                      )}
                      <span className="flex-1" />
                    </div>
                    <p className="mt-1.5 type-base font-medium leading-snug">
                      {entry.summary}
                    </p>
                    <p className="muted mt-1 flex items-center gap-1.5 type-tiny">
                      <Avatar
                        name={entry.author}
                        size="xs"
                        aria-hidden="true"
                        role={undefined}
                      />
                      {entry.author}
                      <span aria-hidden="true">{"\u00b7"}</span>
                      <RelativeTime value={entry.at} now={SAMPLE_NOW} />
                    </p>
                    {entry.diff && (entry.diff.before || entry.diff.after) && (
                      /* content/CodeDiff, cut down for one line of prose: no numbers, layout pills, or copy, wrapped; a creation has only an after, so it reads as all added. */
                      <CodeDiff
                        className="mt-2.5"
                        before={entry.diff.before ?? ""}
                        after={entry.diff.after ?? ""}
                        title="Change"
                        lineNumbers={false}
                        viewToggle={false}
                        copy={false}
                        collapse={false}
                        wrap
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </ScrollFade>
    </Modal>
  );
}
