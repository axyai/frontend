"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { X } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { ColorDot } from "@razzui/ui/pickers/ColorSelect";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import type { ContextItem } from "@/lib/axya/ContextItems";
import { clock } from "@/lib/axya/media/Transcript";
import { fileNameOf } from "@/lib/axya/connections/ChatSources";
import { defaultHighlightColor, highlightColors } from "@/lib/axya/PdfAnnotations";
import { cn } from "@razzui/ui/lib/utils";
import { attachmentChip, attachmentRemove, attachmentList } from "@razzui/ui/chat/Attachments";

/* Port of Axya's chat/ContextChip: something the next message carries besides its text (a PDF highlight, a panel, a whole PDF), as a chip above the composer's field. It is gap-1's attachment chip (the same plate, name and meta lines, and Remove) without a tile or a colored edge: a highlight shows its color only as a small dot before its name, the ColorDot the Highlights dialog uses, the default yellow until the PDF panel passes one. Delete or Backspace on a focused chip removes it, and focus moves to the next chip or back to the field. The items live in lib/axya/ContextItems.ts. */

/* "Highlight (p.4)", a panel's title, or "PDF: name", as the product labels them. */
export function contextLabel(item: ContextItem): string {
  if (item.kind === "highlight") return `Highlight (p.${item.page ?? "?"})`;
  if (item.kind === "panel") return item.panel ?? "Panel";
  if (item.kind === "transcript") return `${item.fileName || "Recording"}, ${clock(item.startMs ?? 0)}`;
  if (item.kind === "file") return `${fileNameOf(item.fileName ?? "File")}, ${item.lineStart && item.lineEnd && item.lineEnd > item.lineStart ? `lines ${item.lineStart} to ${item.lineEnd}` : item.lineStart ? `line ${item.lineStart}` : `p.${item.page ?? 1}`}`;
  return `PDF: ${item.fileName ?? "Parsed"}`;
}

export function ContextChip({
  item,
  onRemove,
  onOpen,
  leaving = false,
  onLeft,
  onKeyRemove,
  className,
}: {
  item: ContextItem;
  onRemove?: () => void;
  /* Opens what the item points at (the PDF at its page). */
  onOpen?: () => void;
  /* Animating out before it is removed. */
  leaving?: boolean;
  onLeft?: () => void;
  /* Delete or Backspace on the focused chip. */
  onKeyRemove?: () => void;
  className?: string;
}) {
  const label = contextLabel(item);
  const preview = item.preview ?? item.text;
  const keyRemove = (event: KeyboardEvent) => {
    if (!onKeyRemove || (event.key !== "Delete" && event.key !== "Backspace")) return;
    event.preventDefault();
    onKeyRemove();
  };
  const body = (
    <>
      <span className="flex min-w-0 flex-col gap-0.5 align-left">
        <span className="flex min-w-0 items-center gap-1.5">
          {item.kind === "highlight" && <ColorDot color={item.color ?? defaultHighlightColor} colors={highlightColors} className="size-2.5" />}
          <Clamp className="min-w-0 type-small font-medium">{label}</Clamp>
        </span>
        <Clamp className="type-tiny text-muted-foreground">
          {/* A quoted passage's formulas are typeset, as they are where it was quoted from. */}
          <MathText text={preview} />
        </Clamp>
      </span>
    </>
  );
  return (
    <li
      className={cn("flex min-w-0 max-w-64 items-center gap-1 p-1", attachmentChip, className)}
      data-kind={item.kind}
      data-leaving={leaving || undefined}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onLeft?.();
      }}
    >
      {onOpen ? (
        <button type="button" className="flex min-w-0 flex-1 items-center px-2 py-1 border-0 rounded-(--radius-item) bg-transparent text-inherit [font-style:inherit] [font-variant:inherit] [font-weight:inherit] [font-stretch:inherit] [font-size:inherit] [font-family:inherit] leading-[inherit] cursor-pointer" aria-label={`Open ${label}: ${plainMath(preview)}`} aria-keyshortcuts={onKeyRemove ? "Delete" : undefined} data-context-focus="" onClick={onOpen} onKeyDown={keyRemove}>
          {body}
        </button>
      ) : (
        <span className="flex min-w-0 flex-1 items-center px-2 py-1 border-0 rounded-(--radius-item) bg-transparent text-inherit [font-style:inherit] [font-variant:inherit] [font-weight:inherit] [font-stretch:inherit] [font-size:inherit] [font-family:inherit] leading-[inherit] [button&]:cursor-pointer">
          {body}
        </span>
      )}
      {onRemove && (
        <Button variant="quiet" icon className={attachmentRemove} aria-label={`Remove ${label}`} data-context-focus={onOpen ? undefined : ""} onClick={onRemove} onKeyDown={keyRemove}>
          <X />
        </Button>
      )}
    </li>
  );
}

/* The chips over the composer's field, "Context for this message", with a polite line saying what was added or removed. Removing the last chip hands focus back to the field through `onEmptied`. */
export function ContextChipList({
  items,
  onRemove,
  onOpen,
  onEmptied,
  label = "Context for this message",
  className,
}: {
  items: readonly ContextItem[];
  onRemove?: (id: string) => void;
  onOpen?: (item: ContextItem) => void;
  onEmptied?: () => void;
  label?: string;
  className?: string;
}) {
  const { motion } = useAppearance();
  const list = useRef<HTMLUListElement>(null);
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(() => new Set());
  /* The chip that should take focus once a removal has rendered, and whether each leaving chip had focus in the list. */
  const pendingFocus = useRef<number | null>(null);
  const refocusAfter = useRef(new Map<string, boolean>());
  const [seen, setSeen] = useState(() => items.map((item) => item.id));
  const [announcement, setAnnouncement] = useState("");
  const ids = items.map((item) => item.id);
  if (ids.join("\n") !== seen.join("\n")) {
    const added = items.filter((item) => !seen.includes(item.id));
    const removed = seen.length - (ids.length - added.length);
    setSeen(ids);
    setAnnouncement(added.length > 0 ? `Added ${added.map(contextLabel).join(", ")}` : removed > 0 ? `Removed ${removed === 1 ? "1 item" : `${removed} items`} from the context` : "");
  }
  useLayoutEffect(() => {
    const index = pendingFocus.current;
    if (index === null) return;
    pendingFocus.current = null;
    const targets = list.current?.querySelectorAll<HTMLElement>("[data-context-focus]");
    const target = targets?.[Math.min(index, targets.length - 1)];
    if (target) target.focus({ preventScroll: true });
  }, [items.length]);
  const finish = (item: ContextItem, index: number, refocus: boolean) => {
    setLeaving((current) => {
      const next = new Set(current);
      next.delete(item.id);
      return next;
    });
    if (refocus) {
      if (items.length <= 1) onEmptied?.();
      else pendingFocus.current = index;
    }
    onRemove?.(item.id);
  };
  const remove = (item: ContextItem, index: number, refocus: boolean) => {
    /* Under Off there is no exit animation to wait for. */
    if (motion === "off") finish(item, index, refocus);
    else {
      if (refocus) pendingFocus.current = null;
      setLeaving((current) => new Set(current).add(item.id));
      refocusAfter.current.set(item.id, refocus);
    }
  };
  if (items.length === 0) return null;
  return (
    <>
      <ul ref={list} className={cn(attachmentList, className)} aria-label={label}>
        {items.map((item, index) => (
          <ContextChip
            key={item.id}
            item={item}
            leaving={leaving.has(item.id)}
            onOpen={onOpen ? () => onOpen(item) : undefined}
            onRemove={onRemove ? () => remove(item, index, list.current?.contains(document.activeElement) ?? false) : undefined}
            onKeyRemove={onRemove ? () => remove(item, index, true) : undefined}
            onLeft={() => {
              const refocus = refocusAfter.current.get(item.id) ?? false;
              refocusAfter.current.delete(item.id);
              finish(item, index, refocus);
            }}
          />
        ))}
      </ul>
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </>
  );
}
