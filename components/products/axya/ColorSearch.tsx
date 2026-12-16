"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Highlighter, MessageSquare } from "@razzui/ui/icons";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ColorDot, swatchProps } from "@razzui/ui/pickers/ColorSelect";
import { Modal } from "@razzui/ui/overlays/Modal";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Shortcut } from "@razzui/ui/foundations/Shortcut";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { highlightColors, type PdfHighlight } from "@/lib/axya/PdfAnnotations";

/* Ported from Axya's panels/ColorSearchModal: every highlight and comment on the open document in reading order (page, then height on the page), filtered by color, each row a color rule, its page, whether it is a comment, and its text. Picking a row closes the dialog and takes the document there. Arrow keys walk the rows (and step down from the filter into them), Enter opens one. The product's color pills with count bubbles are a TabStrip here, one tab per color in use with its count; colors with nothing in them are left out rather than shown disabled. Custom colors appear under All. */
export function ColorSearchModal({
  open,
  onClose,
  highlights,
  topOf,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  highlights: PdfHighlight[];
  /* Where a highlight starts on its page, in percent, for the reading order. */
  topOf?: (highlight: PdfHighlight) => number;
  onSelect: (highlight: PdfHighlight) => void;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [wasOpen, setWasOpen] = useState(open);
  const list = useRef<HTMLUListElement>(null);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setFilter("all");
  }
  const counted = highlightColors.map((color) => ({ ...color, count: highlights.filter((entry) => entry.tone === color.id).length })).filter((color) => color.count > 0);
  const active = counted.some((color) => color.id === filter) ? filter : "all";
  const rows = [...(active === "all" ? highlights : highlights.filter((entry) => entry.tone === active))].sort((a, b) => a.pageNumber - b.pageNumber || (topOf?.(a) ?? 0) - (topOf?.(b) ?? 0));

  const focusRow = (index: number) => {
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>("[data-row]");
    if (!buttons?.length) return;
    buttons[Math.max(0, Math.min(buttons.length - 1, index))]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const target = event.target as HTMLElement;
    const index = Number(target.closest<HTMLElement>("[data-row]")?.dataset.row ?? -1);
    if (index < 0 && event.key === "ArrowUp") return;
    event.preventDefault();
    focusRow(event.key === "ArrowDown" ? index + 1 : index - 1);
  };

  return (
    <Modal open={open} onClose={onClose} title="Highlights and comments" headerExtra={<span className="muted type-tiny tabular-nums">{highlights.length}</span>}>
      <div className="flex min-h-0 flex-col" onKeyDown={onKeyDown}>
        <div className="px-4 py-2.5 border-b border-b-line">
          <ScrollFade axis="horizontal" innerClassName="flex items-center">
            <TabStrip
              label="Filter by color"
              size="sm"
              value={active}
              onChange={setFilter}
              items={[
                { id: "all", label: "All" },
                ...counted.map((color) => ({
                  id: color.id,
                  name: `${color.name}, ${color.count}`,
                  title: `${color.name} (${color.count})`,
                  label: (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <ColorDot color={color.id} colors={highlightColors} className="size-3" />
                      {color.count}
                    </span>
                  ),
                })),
              ]}
            />
          </ScrollFade>
        </div>
        <ScrollFade className="max-h-90 min-h-0">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-12 align-center">
              <Highlighter className="muted size-8" aria-hidden="true" />
              <p className="muted m-0 type-small">{active === "all" ? "No highlights found" : "No highlights with this color"}</p>
            </div>
          ) : (
            <ul ref={list} className="m-0 flex list-none flex-col gap-0.5 p-1.5" aria-label="Highlights">
              {rows.map((highlight, index) => (
                <li key={highlight.id}>
                  <button
                    type="button"
                    data-row={index}
                    className="group flex w-full items-center gap-3 py-2.5 pe-3 align-left group/color-search-row [--swatch:var(--muted-foreground)] border-0 rounded-(--radius-item) bg-transparent text-foreground cursor-pointer transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
                    style={swatchProps(highlight.tone, highlightColors).style}
                    onClick={() => {
                      onSelect(highlight);
                      onClose();
                    }}
                  >
                    <span className="ms-1.5 w-0.75 shrink-0 self-stretch rounded-full bg-(--swatch)" aria-hidden="true" />
                    <span className="muted w-8 shrink-0 tabular-nums type-tiny">p.{highlight.pageNumber}</span>
                    {highlight.isComment ? <MessageSquare className="muted size-3.5 shrink-0" aria-hidden="true" /> : <Highlighter className="muted size-3.5 shrink-0" aria-hidden="true" />}
                    <span className="sr-only">{highlight.isComment ? "Comment:" : "Highlight:"}</span>
                    <Clamp className="min-w-0 flex-1 type-small" title={highlight.note}>
                      {highlight.text}
                    </Clamp>
                    {/* A hint for the focused row, not part of its name. */}
                    <span className="contents" aria-hidden="true">
                      <Shortcut keys="Enter" className="muted type-tiny opacity-0 transition-[opacity] duration-(--motion-control-duration) ease-(--motion-ease) group-hover/color-search-row:opacity-100 group-focus-visible/color-search-row:opacity-100" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollFade>
      </div>
    </Modal>
  );
}
