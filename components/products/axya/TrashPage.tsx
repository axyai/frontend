"use client";

import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import { useMemo, useState } from "react";
import { CheckSquare, Search, Trash2, TriangleAlert } from "@razzui/ui/icons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { SelectButton, TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { Button } from "@razzui/ui/buttons/Button";
import { Alert } from "@razzui/ui/feedback/Alert";
import { BusyOverlay } from "@razzui/ui/feedback/BusyOverlay";
import { EmptyState } from "@/components/feedback/EmptyState";
import { toast } from "@razzui/ui/feedback/Toast";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { FilterBar } from "@/components/navigation/FilterBar";
import {
  SelectMark,
  SelectionBar,
  SelectionSwap,
  useSelection,
} from "@razzui/ui/lists/Selection";
import {
  projectRow,
  projectRowSelected,
} from "@/components/lists/ResourceList";
import { DeleteForeverDialog } from "@razzui/ui/overlays/Confirm";
import { ContextMenu } from "@razzui/ui/overlays/ContextMenu";
import type { MenuSection } from "@razzui/ui/overlays/Menu";
import { Avatar } from "@razzui/ui/people/Avatar";
import {
  AxyaReadFailure,
  AxyaRowsSkeleton,
  AxyaShell,
} from "@/components/products/axya/Shell";
import { KindGlyph as PanelKindGlyph } from "@/components/products/axya/panels/PanelParts";
import { lengthLabel } from "@/lib/axya/media/Transcript";
import type { PanelKind } from "@/lib/api/panels";
import type { TrashKind, TrashRow } from "@/lib/api/trash";
import { useAxyaMe } from "@/lib/axya/Me";
import { formatBytes } from "@/lib/axya/ProjectData";
import {
  TRASH_NOUN,
  deleteTrashItems,
  emptyTrash,
  restoreTrashItems,
  retryTrash,
  useTrash,
} from "@/lib/axya/Trash";
import { openEntry } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";
import type { ShellVariant } from "@razzui/ui/lib/workspace";

/* Axya's Trash (GET /trash): everything the reader moved to the trash, and everything moved there from what they own, for 30 days. It is read as one list and shown by kind (projects first, since their chats come back with them), each row saying where the thing was and where it goes back to, who moved it and when, and how many days remain, with Restore and Delete forever on the row, on a right-click, and for a selection. Delete forever and Empty trash go through DeleteForeverDialog (a project asks for its own name; emptying asks for "empty trash"); what the reader may restore but not delete for good says so on its row. Restoring is optimistic and its toast opens the thing again, or says where it went when it could not go back where it was. Every state is drawn: the first read, a failed read with Retry, an empty trash, nothing matching, and a refresh. */

export type AxyaTrashPageProps = {
  variant?: ShellVariant;
};

type KindFilter = "all" | TrashKind;
type Sort = "recent" | "leaving";

const ORDER: TrashKind[] = ["project", "chat", "panel", "paper", "recording"];
const HEADINGS: Record<TrashKind, string> = {
  project: "Projects",
  chat: "Chats",
  panel: "Panels",
  paper: "Papers",
  recording: "Recordings",
};
const keyOf = (item: Pick<TrashRow, "kind" | "id">) =>
  `${item.kind}:${item.id}`;
const refOf = (key: string) => {
  const [kind, id] = key.split(":") as [TrashKind, string];
  return { kind, id };
};
const plural = (count: number, kind: TrashKind) =>
  `${count} ${count === 1 ? TRASH_NOUN[kind].one : TRASH_NOUN[kind].other}`;
const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

export function AxyaTrashPage({ variant = DEFAULT_SHELL_VARIANT }: AxyaTrashPageProps) {
  return (
    <AxyaShell active="trash" variant={variant}>
      <TrashContent />
    </AxyaShell>
  );
}

/* What goes with an item when it is deleted for good, for the dialog. */
function detailOf(item: TrashRow): string {
  const { detail } = item;
  switch (item.kind) {
    case "project":
      return detail.chats
        ? `Its ${plural(detail.chats, "chat")}, with their messages, papers, and panels, go with it.`
        : "Its instructions and library go with it.";
    case "chat": {
      const parts = [`${detail.messages ?? 0} ${detail.messages === 1 ? "message" : "messages"}`, ...(detail.papers ? [plural(detail.papers, "paper")] : []), ...(detail.panels ? [plural(detail.panels, "panel")] : []), ...(detail.recordings ? [plural(detail.recordings, "recording")] : [])];
      const list = parts.length < 3 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
      return `Its ${list} ${parts.length === 1 && detail.messages === 1 ? "goes" : "go"} with it, and the files it stored.`;
    }
    case "panel":
      return "Its versions go with it.";
    case "paper":
      return "Its highlights and comments go with it, and its file.";
    case "recording":
      return "Its transcript goes with it, and its file.";
  }
}

function KindGlyph({ item }: { item: TrashRow }) {
  return <PanelKindGlyph kind={(item.detail.panel_kind ?? "note") as PanelKind} />;
}

/* Where it was, and whether it goes back there: a chat whose project is in the trash, out of reach, or gone says now where it will land. */
function Place({ item }: { item: TrashRow }) {
  const { place } = item;
  /* A project and a chat of the reader's own say nothing here: the heading names the kind, and nothing else places them. */
  if (item.kind === "project") return null;
  if (place.kind === "chat") return <span className="min-w-0 truncate">In {place.title ?? "a chat"}</span>;
  if (place.kind !== "project") return null;
  if (place.available) return <span className="min-w-0 truncate">From {place.title ?? "a project"}</span>;
  const why = place.state === "in_trash" ? `From ${place.title ?? "a project"}, which is in the trash` : place.state === "gone" ? "From a project that was deleted" : `From ${place.title ?? "a project you can no longer add to"}`;
  return (
    <span className="min-w-0 truncate text-warning">
      {why}: comes back as a personal chat
    </span>
  );
}

function Days({ left }: { left: number }) {
  return (
    <span
      className="type-tiny tabular-nums text-muted-foreground data-[level=warm]:text-warning data-[level=high]:text-danger"
      data-level={left <= 3 ? "high" : left <= 7 ? "warm" : undefined}
    >
      {left <= 0
        ? "Leaves today"
        : `${left} ${left === 1 ? "day" : "days"} left`}
    </span>
  );
}

function TrashContent() {
  const trash = useTrash();
  const me = useAxyaMe().user;
  const selection = useSelection();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  /* What Delete forever asks about: one item, a selection, or the whole trash. */
  const [asking, setAsking] = useState<{
    keys: string[];
    mode: "one" | "many" | "empty";
  } | null>(null);

  const all = trash.items;
  const counts = useMemo(
    () =>
      Object.fromEntries(
        ORDER.map((entry) => [
          entry,
          all.filter((item) => item.kind === entry).length,
        ]),
      ) as Record<TrashKind, number>,
    [all],
  );
  const term = query.trim().toLowerCase();
  const visible = all
    .filter(
      (item) =>
        (kind === "all" || item.kind === kind) &&
        (!term ||
          item.title.toLowerCase().includes(term) ||
          (item.place.title ?? "").toLowerCase().includes(term)),
    )
    .sort((a, b) =>
      sort === "recent"
        ? b.deleted_at.localeCompare(a.deleted_at)
        : a.purge_at.localeCompare(b.purge_at),
    );
  const byKey = new Map(all.map((item) => [keyOf(item), item]));
  const leaving = all.filter((item) => item.days_left <= 3);
  const deletable = all.filter((item) => item.can_delete_forever);
  const chosen = selection.ids
    .map((key) => byKey.get(key))
    .filter((item): item is TrashRow => Boolean(item));
  const chosenDeletable = chosen.filter((item) => item.can_delete_forever);
  const allPicked =
    visible.length > 0 && visible.every((item) => selection.has(keyOf(item)));

  const restore = (keys: string[]) => {
    if (keys.length === 0) return;
    const titles = new Map(keys.map((key) => [key, byKey.get(key)]));
    selection.prune((key) => !keys.includes(key));
    void restoreTrashItems(keys.map(refOf)).then((results) => {
      if (results.length === 0) return;
      const moved = results.filter((result) => result.moved);
      const first = results[0];
      const open = () => {
        const target = titles.get(`${first.kind}:${first.id}`);
        if (first.kind === "chat") openEntry("axya-chat", first.id);
        else if (first.kind === "project") openEntry("axya-project", first.id);
        else if (target?.place.id) openEntry("axya-chat", target.place.id);
      };
      if (moved.length > 0)
        toast({
          title:
            moved.length === 1
              ? "Restored as a personal chat"
              : `Restored ${items(results.length)}, ${moved.length} as personal chats`,
          description: moved[0].message ?? undefined,
          tone: "warning",
          duration: 9000,
          action:
            results.length === 1 ? { label: "Open", onClick: open } : undefined,
        });
      else
        toast({
          title:
            results.length === 1
              ? `Restored “${first.title}”`
              : `Restored ${items(results.length)}`,
          description:
            results.length === 1
              ? "It is back where it was, with everything in it."
              : "They are back where they were.",
          tone: "success",
          action:
            results.length === 1 ? { label: "Open", onClick: open } : undefined,
        });
    });
  };

  const confirmDelete = () => {
    if (!asking) return;
    if (asking.mode === "empty") {
      void emptyTrash().then((result) => {
        selection.done();
        if (result)
          toast({
            title: "Trash emptied",
            description: result.kept
              ? `${items(result.kept)} only their owners can delete stayed.`
              : undefined,
            tone: "success",
          });
      });
      return;
    }
    const keys = asking.keys.filter(
      (key) => byKey.get(key)?.can_delete_forever,
    );
    selection.prune((key) => !keys.includes(key));
    void deleteTrashItems(keys.map(refOf)).then((count) => {
      if (count > 0)
        toast({
          title:
            count === 1
              ? "Deleted for good"
              : `Deleted ${items(count)} for good`,
          tone: "success",
        });
    });
  };

  const menuFor = (item: TrashRow): MenuSection[] => [
    {
      id: "actions",
      items: [
        {
          id: "restore",
          label: "Restore",
          icon: <AnimatedIcon name="undo" />,
          onSelect: () => restore([keyOf(item)]),
        },
        ...(item.can_delete_forever
          ? [
              {
                id: "forever",
                label: "Delete forever",
                icon: <AnimatedIcon name="trash" />,
                destructive: true,
                onSelect: () => setAsking({ keys: [keyOf(item)], mode: "one" }),
              },
            ]
          : []),
      ],
    },
    {
      id: "select",
      items: [
        {
          id: "select",
          label: selection.has(keyOf(item)) ? "Deselect" : "Select",
          icon: <CheckSquare />,
          onSelect: () =>
            selection.selecting
              ? selection.toggle(keyOf(item))
              : selection.start(keyOf(item)),
        },
      ],
    },
  ];

  const row = (item: TrashRow) => {
    const key = keyOf(item);
    const checked = selection.has(key);
    const selecting = selection.selecting;
    const byMe = item.deleted_by && me && item.deleted_by.id === me.id;
    const deleter = item.deleted_by?.full_name || item.deleted_by?.username;
    return (
      <ContextMenu
        key={key}
        asChild
        label={`${plainMath(item.title)} actions`}
        sections={menuFor(item)}
      >
        <li
          className={cn(
            "trash-row flex flex-wrap items-center gap-x-3 gap-y-2 ps-4 pe-2 py-2.5 @min-[620px]/trash:flex-nowrap",
            projectRow,
            checked && projectRowSelected,
          )}
          data-selected={checked || undefined}
          data-selecting={selecting || undefined}
          data-trash-kind={item.kind}
          onClick={selecting ? () => selection.toggle(key) : undefined}
        >
          {selecting ? (
            <SelectMark checked={checked} label={`Select ${plainMath(item.title)}`} />
          ) : (
            /* Under a heading that names the kind, only a panel's glyph says something more: which kind of panel. */
            item.kind === "panel" && <KindGlyph item={item} />
          )}
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
            <Clamp className="type-base font-medium">
              <MathText text={item.title.trim() || "Untitled"} />
            </Clamp>
            <span className="muted flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5 type-tiny">
              <Place item={item} />
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                {item.deleted_by && !byMe && (
                  <Avatar
                    size="xs"
                    name={deleter ?? "Someone"}
                    src={item.deleted_by.avatar_url ?? undefined}
                  />
                )}
                {item.deleted_by && !byMe ? `${deleter} deleted it` : "Deleted"}{" "}
                <RelativeTime
                  value={item.deleted_at}
                  absoluteAfterDays={30}
                  details={false}
                />
              </span>
              {item.kind === "paper" && item.detail.file_size ? <span className="tabular-nums">{formatBytes(item.detail.file_size)}</span> : null}
              {item.kind === "recording" && item.detail.duration_ms ? <span className="tabular-nums">{lengthLabel(item.detail.duration_ms)}</span> : null}
              {item.kind === "chat" && (item.detail.messages ?? 0) > 0 && (
                <span className="tabular-nums">
                  {item.detail.messages} {item.detail.messages === 1 ? "message" : "messages"}
                </span>
              )}
              {item.kind === "project" && (item.detail.chats ?? 0) > 0 && <span className="tabular-nums">{plural(item.detail.chats ?? 0, "chat")} inside</span>}
            </span>
            {!item.can_delete_forever && (
              <span className="muted type-tiny">
                {item.delete_refusal} You can restore it.
              </span>
            )}
          </div>
          {/* Days left and the actions: their own line under the title in a narrow column, the row's end in a wide one. */}
          <span className="flex w-full items-center justify-between gap-2 @min-[620px]/trash:w-auto @min-[620px]/trash:justify-end">
            <span className="@min-[620px]/trash:w-24 @min-[620px]/trash:text-end">
              <Days left={item.days_left} />
            </span>
            {!selecting && (
              <span
                className="flex shrink-0 items-center gap-1"
                onClick={(event) => event.stopPropagation()}
              >
                <Button
                  variant="quiet"
                  tone="success"
                  className="h-8 min-h-8 px-2.5"
                  aria-label={`Restore ${plainMath(item.title)}`}
                  onClick={() => restore([key])}
                >
                  Restore
                </Button>
                {item.can_delete_forever ? (
                  <TrashButton
                    size="sm"
                    label={`Delete ${plainMath(item.title).trim() || "this item"} forever`}
                    onClick={() => setAsking({ keys: [key], mode: "one" })}
                  />
                ) : (
                  <span className="size-7 shrink-0" aria-hidden="true" />
                )}
              </span>
            )}
          </span>
        </li>
      </ContextMenu>
    );
  };

  const groups = ORDER.map((entry) => ({
    kind: entry,
    rows: visible.filter((item) => item.kind === entry),
  })).filter((group) => group.rows.length > 0);
  const one = asking?.mode === "one" ? byKey.get(asking.keys[0]) : undefined;
  const manyCount =
    asking?.mode === "many"
      ? asking.keys.filter((key) => byKey.get(key)?.can_delete_forever).length
      : 0;
  const manyKept = asking?.mode === "many" ? asking.keys.length - manyCount : 0;

  const body =
    trash.status === "loading" ? (
      <AxyaRowsSkeleton className="mt-8" rows={5} label="Loading the trash" />
    ) : trash.status === "error" ? (
      <AxyaReadFailure
        fill
        className="mt-8"
        title="Could not read the trash"
        message={trash.error ?? ""}
        onRetry={() => void retryTrash()}
      />
    ) : all.length === 0 ? (
      <EmptyState size="page"
        className="mt-8"
        icon={<AnimatedIcon name="trash" size={22} />}
        title="The trash is empty"
        description="Deleted things wait here for 30 days."
      />
    ) : (
      <>
        {leaving.length > 0 && !selection.selecting && (
          <Alert
            tone="warning"
            icon={<TriangleAlert />}
            className="mt-6 @min-[620px]/trash:[&_.alert]:items-center"
            title={`${items(leaving.length)} ${leaving.length === 1 ? "is" : "are"} deleted for good within 3 days`}
            actions={
              sort !== "leaving" ? (
                <Button variant="quiet" onClick={() => setSort("leaving")}>
                  Show those first
                </Button>
              ) : undefined
            }
          />
        )}
        <div className="mt-6 flex flex-col gap-3">
          <SelectionSwap
            selecting={selection.selecting}
            bar={
              <SelectionBar
                count={selection.ids.length}
                noun="items"
                onDone={selection.done}
              >
                <Button
                  variant="quiet"
                  onClick={() =>
                    selection.setIds(allPicked ? [] : visible.map(keyOf))
                  }
                >
                  {allPicked ? "Deselect all" : "Select all"}
                </Button>
                <Button
                  variant="quiet"
                  tone="success"
                  disabled={chosen.length === 0}
                  onClick={() => restore(selection.ids)}
                >
                  Restore
                </Button>
                <TrashButton
                  label="Delete forever"
                  disabled={chosenDeletable.length === 0}
                  onClick={() => setAsking({ keys: selection.ids, mode: "many" })}
                >
                  Delete forever
                </TrashButton>
              </SelectionBar>
            }
          >
            {/* The kit's one filter bar, as on Chats, Projects, and Papers: the search, then Show (one kind; each kind's heading below says how many) and Sort as their own controls on a wide page, one Filters button on a narrow one; Empty trash and Select right after them. */}
            <FilterBar
              label="Search and filter the trash"
              search={{ value: query, onChange: setQuery, label: "Search the trash", placeholder: "Search the trash" }}
              filters={
                ORDER.filter((entry) => counts[entry] > 0).length > 1
                  ? [{ id: "show", label: "Show", any: "all", value: kind, options: [{ value: "all", label: "Everything" }, ...ORDER.filter((entry) => counts[entry] > 0).map((entry) => ({ value: entry, label: HEADINGS[entry] }))], onChange: (value: string) => setKind(value as KindFilter) }]
                  : []
              }
              sort={{ label: "Sort", value: sort, options: [{ value: "recent", label: "Deleted most recently" }, { value: "leaving", label: "Fewest days left" }], onChange: (value) => setSort(value as Sort) }}
              results={visible.length}
              onClear={() => {
                setQuery("");
                setKind("all");
              }}
              actions={
                <>
                  <Button variant="quiet" tone="failure" disabled={deletable.length === 0} onClick={() => setAsking({ keys: deletable.map(keyOf), mode: "empty" })}>
                    <Trash2 aria-hidden="true" />
                    Empty trash
                  </Button>
                  <SelectButton onClick={() => selection.start()}>
                    <span className="hidden @min-[560px]/trash:inline">Select</span>
                  </SelectButton>
                </>
              }
            />
          </SelectionSwap>
          <p className="muted min-h-[1lh] type-tiny tabular-nums" aria-live="polite">
            {kind === "all" && !term ? items(all.length) : `${visible.length} of ${items(all.length)}`}
          </p>
        </div>
        <BusyOverlay
          busy={trash.refreshing}
          label="Refreshing"
          placement="top"
          className="mt-6"
        >
          {visible.length === 0 ? (
            <EmptyState size="page"
              icon={<Search />}
              title={
                term
                  ? `Nothing in the trash matches “${query.trim()}”`
                  : "Nothing of this kind"
              }
              action={
                <Button
                  variant="quiet"
                  onClick={() => {
                    setQuery("");
                    setKind("all");
                  }}
                >
                  Show everything
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-8">
              {groups.map((group) => (
                <section
                  key={group.kind}
                  aria-labelledby={`trash-${group.kind}`}
                >
                  <h2
                    id={`trash-${group.kind}`}
                    className="flex items-baseline gap-2 type-small font-semibold"
                  >
                    {HEADINGS[group.kind]}
                    <span className="muted font-normal tabular-nums">
                      {group.rows.length}
                    </span>
                  </h2>
                  <ul
                    className="mt-3 flex flex-col gap-1"
                    aria-label={HEADINGS[group.kind]}
                  >
                    {group.rows.map(row)}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </BusyOverlay>
      </>
    );

  return (
    <ScrollFade className="h-full" surface="background">
      <div className={cn(listPageFrame, "@container/trash")} aria-busy={trash.refreshing || undefined}>
        <ListPageHeader title="Trash" description={`Kept for ${trash.retention} days, then deleted for good.`} />
        {body}
        {trash.status === "ready" && all.length > 0 && <p className="muted mt-10 type-tiny">Restoring does not give plan counts back.</p>}
      </div>
      <DeleteForeverDialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        onConfirm={confirmDelete}
        title={
          asking?.mode === "empty"
            ? "Empty trash?"
            : asking?.mode === "many"
              ? `Delete ${items(manyCount)} forever?`
              : undefined
        }
        subject={
          asking?.mode === "empty"
            ? `${items(deletable.length)} in the trash`
            : asking?.mode === "many"
              ? items(manyCount)
              : one?.title.trim() || "This item"
        }
        phrase={
          asking?.mode === "empty"
            ? "empty trash"
            : one?.kind === "project"
              ? one.title
              : "delete"
        }
        confirmLabel={
          asking?.mode === "empty" ? "Empty trash" : "Delete forever"
        }
        detail={
          asking?.mode === "one" && one
            ? detailOf(one)
            : asking?.mode === "empty"
              ? all.length > deletable.length
                ? `${items(all.length - deletable.length)} only their owners can delete stay.`
                : "Everything in them goes with them, and the files they stored."
              : manyKept > 0
                ? `${items(manyKept)} only their owners can delete stay.`
                : "Everything in them goes with them, and the files they stored."
        }
      />
    </ScrollFade>
  );
}
