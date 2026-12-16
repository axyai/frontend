"use client";

import { type DragEvent, type KeyboardEvent } from "react";
import { MoreHorizontal } from "@razzui/ui/icons";
import { StarButton } from "@razzui/ui/buttons/ActionButtons";
import { Button } from "@razzui/ui/buttons/Button";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton } from "@/components/feedback/EmptyState";
import { Loader } from "@razzui/ui/feedback/Loader";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { LabelChips, type Label } from "@razzui/ui/lists/Labels";
import { projectRow, projectRowSelected } from "@/components/lists/ResourceList";
import { SelectMark } from "@razzui/ui/lists/Selection";
import { ContextMenu } from "@razzui/ui/overlays/ContextMenu";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { StatusCycle } from "@razzui/ui/inputs/StatusCycle";
import type { LibraryItem, ReadStatus } from "@/lib/api/library";
import { authorsShort, LIBRARY_DRAG_TYPE, placeLine, READ_STATES } from "@/lib/axya/Library";
import { cn } from "@razzui/ui/lib/utils";

/* One saved paper in the library's list, drawn as a list row like every other list's: the star, the title with its mathematics typeset, the people, where it appeared, and a quiet line of what the person keeps about it (tags in their hues, the arXiv category, a PDF in a chat, an import still being matched), with the reading state and the row's menu at the end. The title is the row's one tab stop; the arrows walk the rows, and the star and the reading state are pointer shortcuts for what the row's menu (and its right-click menu) also does. While selecting, the row is the target and the star gives way to the check. A row can be dragged onto a folder or a tag in the sidebar. */


export function LibraryRow({
  item,
  labels,
  active,
  selecting,
  checked,
  canEdit,
  draggedIds,
  sections,
  onOpen,
  onToggleCheck,
  onStar,
  onReadStatus,
}: {
  item: LibraryItem;
  labels: Label[];
  /* Its detail is open beside the list. */
  active: boolean;
  selecting: boolean;
  checked: boolean;
  canEdit: boolean;
  /* What a drag of this row carries. */
  draggedIds: () => string[];
  sections: MenuSection[];
  onOpen: () => void;
  onToggleCheck: () => void;
  onStar: (starred: boolean) => void;
  onReadStatus: (status: ReadStatus) => void;
}) {
  const paper = item.paper;
  const title = plainMath(paper.title);
  const place = placeLine(paper);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const rows = Array.from(event.currentTarget.closest("[data-library-list]")?.querySelectorAll<HTMLButtonElement>("[data-row-main]") ?? []);
    const index = rows.indexOf(event.currentTarget);
    const to = event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : null;
    if (to === null || !rows[to]) return;
    event.preventDefault();
    rows[to].focus();
  };

  const onDragStart = (event: DragEvent<HTMLLIElement>) => {
    const ids = draggedIds();
    event.dataTransfer.setData(LIBRARY_DRAG_TYPE, JSON.stringify(ids));
    event.dataTransfer.setData("text/plain", ids.length === 1 ? title : `${ids.length} papers`);
    event.dataTransfer.effectAllowed = "copy";
  };

  return (
    <ContextMenu asChild label={`Actions for ${title}`} sections={sections}>
      <li
        className={cn("group/row relative flex items-start gap-2 ps-3 pe-2 py-3 @min-[560px]/library-list:gap-2.5", projectRow, (selecting ? checked : active) && projectRowSelected)}
        data-selecting={selecting || undefined}
        data-item-id={item.id}
        data-active={active || undefined}
        draggable={canEdit && !selecting}
        onDragStart={onDragStart}
        onClick={(event) => {
          if (!selecting) return;
          if ((event.target as HTMLElement).closest("[data-row-trailing]")) return;
          event.preventDefault();
          onToggleCheck();
        }}
      >
        {/* The checkbox stands before the title only while choosing; the row's star and reading state live with its other controls, at the end. */}
        {selecting && (
          <span className="flex w-7 shrink-0 justify-center pt-px">
            <SelectMark checked={checked} label={`Select ${title}`} />
          </span>
        )}
        <button
          type="button"
          data-row-main=""
          className="min-w-0 flex-1 rounded-(--radius-inset) text-start outline-none"
          aria-current={active || undefined}
          aria-pressed={selecting ? checked : undefined}
          onKeyDown={onKeyDown}
          onClick={(event) => {
            if (selecting) {
              event.stopPropagation();
              onToggleCheck();
            } else onOpen();
          }}
        >
          <span className="block type-base font-medium leading-snug text-foreground text-pretty [[data-row-main]:hover_group-hover/row:[&>span]:underline group-hover/row:[&>span]:underline-offset-3>span]:underline [[data-row-main]:hover_group-hover/row:[&>span]:underline group-hover/row:[&>span]:underline-offset-3>span]:underline-offset-3 [&_.katex]:text-[1.02em]!">
            <span className="line-clamp-2">
              <MathText text={paper.title} />
            </span>
          </span>
          <span className="mt-0.5 block type-tiny text-muted-foreground">
            <Clamp>
              {authorsShort(paper.authors)}
              {place && <>, {place}</>}
            </Clamp>
          </span>
          {(item.tag_ids.length > 0 || paper.arxiv_category || item.pdf || paper.matching) && (
            <span className="mt-1.5 flex min-w-0 items-center gap-1.5">
              {item.pdf && (
                <Badge tone="neutral">PDF in a chat</Badge>
              )}
              {paper.matching && (
                <Badge tone="neutral" className="gap-1.5">
                  <Loader size={12} tone="muted" label="Matching" />
                  Matching with the indexes
                </Badge>
              )}
              {paper.arxiv_category && <Badge mono>{paper.arxiv_category}</Badge>}
              <LabelChips ids={item.tag_ids} labels={labels} reserve={0} />
            </span>
          )}
        </button>
        <span className="flex shrink-0 items-center gap-0.5 self-start" data-row-trailing="">
          <StatusCycle label={`Reading state of ${title}`} states={READ_STATES} value={item.read_status} onChange={onReadStatus} disabled={!canEdit} />
          <span onClick={(event) => event.stopPropagation()} className="flex">
            <StarButton size="sm" pressed={item.starred} onPressedChange={onStar} label={item.starred ? `Unstar ${title}` : `Star ${title}`} disabled={!canEdit} />
          </span>
          <Menu
            label={`Actions for ${title}`}
            align="end"
            sections={sections}
            trigger={
              <Button variant="quiet" className="size-7 min-h-7 px-0 text-muted-foreground" aria-label={`Actions for ${title}`}>
                <MoreHorizontal />
              </Button>
            }
          />
        </span>
      </li>
    </ContextMenu>
  );
}

/* The list's rows while it is read: a title, a line of people, and a line of chips. */
export function LibraryRowsSkeleton({ rows = 6, label = "Loading your papers" }: { rows?: number; label?: string }) {
  /* Each placeholder is a paper row's own shape (LibraryRow): the row's card, padding, and corner, the title and the byline in the row's own type, so their heights are the row's, then the reading state, the star, and the menu. The list's own gap, so nothing moves when the papers arrive. */
  return (
    <ul className="flex flex-col gap-1" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className={cn("flex items-start gap-2 ps-3 pe-2 py-3", projectRow)}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex items-center type-base leading-snug">
              {"\u200b"}
              <Skeleton className={cn("h-3", index % 3 === 0 ? "w-3/5" : index % 3 === 1 ? "w-2/5" : "w-1/2")} />
            </span>
            <span className="mt-0.5 flex items-center type-tiny">
              {"\u200b"}
              <Skeleton className={cn("h-2.5", index % 2 ? "w-1/3" : "w-2/5")} />
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-0.5">
            {[0, 1, 2].map((slot) => (
              <span key={slot} className="grid size-7 place-items-center">
                <Skeleton className="size-4 rounded-full" />
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
