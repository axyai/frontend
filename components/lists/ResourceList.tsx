"use client";

import { FilterBar } from "@/components/navigation/FilterBar";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { CheckSquare, ExternalLink, LayoutGrid, List, MoreHorizontal, Pencil, RotateCw, Search, Star, Tag, Trash2, WifiOff } from "@razzui/ui/icons";
import { SelectButton, StarButton, TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText } from "@razzui/ui/content/Math";
import { ConfirmDialog, DeleteForeverDialog } from "@razzui/ui/overlays/Confirm";
import { ContextMenu } from "@razzui/ui/overlays/ContextMenu";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import {
  LabelBadges,
  LabelChips,
  type Label,
} from "@razzui/ui/lists/Labels";
import {
  Menu,
  type MenuItem,
  type MenuSection,
} from "@razzui/ui/overlays/Menu";
import {
  SelectMark,
  SelectionBar,
  SelectionSwap,
  useSelection,
} from "@razzui/ui/lists/Selection";
import { Badge } from "@razzui/ui/feedback/Badge";
import { cn } from "@razzui/ui/lib/utils";

/* A resource row's open button and the row (selected), which the products' lists draw with; the view switch and its button, which the data table has too; a row's check, which the selection bar and the data table use; and a file name's field, which Axya's RenameField draws too. */
export const projectOpen = "[.project-row-archived_&]:text-muted-foreground border-0 bg-transparent text-foreground cursor-pointer hover:underline hover:underline-offset-3";
export const projectRowSelected = "project-row-selected border-focus bg-surface";
export const projectRow = "project-row border border-line rounded-(--radius) bg-card transition-[background-color,border-color] duration-(--motion-control-duration) ease-[ease] hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_15%)] data-selecting:cursor-pointer [&.problem-row]:text-foreground [&.problem-row]:no-underline @min-[768px]/problems:[&.problem-row]:rounded-(--radius-surface)";
export const segmented = "flex border border-line rounded-(--radius) bg-surface overflow-hidden";
export const projectCheck = "flex size-7 shrink-0 items-center justify-center project-check hover:[&_.checkbox]:border-[color-mix(in_oklch,var(--line),var(--foreground)_25%)]! [&&]:focus-within:[&_.checkbox]:border-focus!";
export const fileNameField = "border border-(--focus-field) rounded-(--radius-inset) bg-background text-foreground outline-none";
export const segmentedButton = "border-0 bg-transparent text-muted-foreground transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:text-foreground aria-pressed:bg-surface-hover aria-pressed:text-foreground";

export type ResourceItem = { id: string; title: string };
export type ResourceView = "grid" | "list";
export type ResourceFilters = {
  query: string;
  show: string;
  sort: string;
  label: string | null;
};

/* One option of the Filter menu's Show group. The first is the default. */
export type ResourceShow<T> = {
  value: string;
  label: string;
  icon?: ReactNode;
  test?: (item: T) => boolean;
};
/* One option of Sort by. The first is the default; without `compare` the host's order stands. */
export type ResourceSort<T> = {
  value: string;
  label: string;
  compare?: (a: T, b: T) => number;
};
export type ResourceLabels<T> = {
  all: Label[];
  idsOf: (item: T) => readonly string[];
};
export type ResourceEmpty = {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
};
export type ResourceBulkAction<T> = {
  id: string;
  label: string;
  icon?: ReactNode;
  destructive?: boolean;
  onRun: (items: T[]) => void;
};
export type ResourceFavorite<T> = {
  is: (item: T) => boolean;
  set: (items: T[], next: boolean) => void;
  /* Menu, button, and bulk wording: "Add to favorites" and "Remove from favorites", or "Star" and "Unstar". */
  addLabel?: string;
  removeLabel?: string;
  /* The star button's accessible name; "Add to favorites: Title" by default. */
  buttonLabel?: (item: T, on: boolean) => string;
};
/* What a guard is asked about before the list acts on its own: starting a rename, starring, or moving to the trash. */
export type ResourceGuardAction = "rename" | "favorite" | "trash";
export type ResourceCoverRatio = "4/3" | "16/9" | "1/1" | "3/4";

export type ResourceListProps<T extends ResourceItem> = {
  items: T[];
  /* Accessible name of the list, and the plural in its sentences. */
  label: string;
  noun?: { one: string; other: string };
  /* ready, loading (placeholders where the items will be), or error (with Retry through onRetry). */
  state?: "ready" | "loading" | "error";
  onRetry?: () => void;
  errorTitle?: string;
  errorDescription?: ReactNode;

  /* Grid or list; controlled with `view` and `onViewChange`, or left alone to start at `defaultView`. */
  view?: ResourceView;
  defaultView?: ResourceView;
  onViewChange?: (view: ResourceView) => void;
  /* Search text, Show, Sort by, and the label filter, controlled or free. */
  filters?: ResourceFilters;
  defaultFilters?: Partial<ResourceFilters>;
  onFiltersChange?: (filters: ResourceFilters) => void;

  shows?: ResourceShow<T>[];
  sorts?: ResourceSort<T>[];
  labels?: ResourceLabels<T>;
  /* Adds the toolbar's Labels button; the host opens its manager. */
  onManageLabels?: () => void;
  searchText?: (item: T) => string;
  searchLabel?: string;

  /* Render slots. `view` says which layout the item is in. */
  renderCover?: (item: T, view: ResourceView) => ReactNode;
  coverRatio?: ResourceCoverRatio;
  renderIcon?: (item: T) => ReactNode;
  renderMeta?: (item: T, view: ResourceView) => ReactNode;
  renderDescription?: (item: T, view: ResourceView) => ReactNode;
  renderBadges?: (item: T, view: ResourceView) => ReactNode;
  /* A right-aligned muted column in list rows, hidden in a narrow list. */
  renderAside?: (item: T) => ReactNode;
  /* Grid column width: compact 12rem, regular 15rem, wide 22rem. */
  columns?: "compact" | "regular" | "wide";
  /* A card with no cover is all text, so it takes more room inside and a title at the body size. */
  /* How many the toolbar's search and filters leave ("4 of 14"), on one quiet line under the toolbar; the line holds its place while loading, so the list never moves when it arrives. */
  count?: ReactNode;
  roomy?: boolean;
  /* Asked before a rename starts, a star changes, or items go to the trash; return false to stop (a host that needs an account asks the reader to sign in here). Without it everything is allowed. */
  guard?: (action: ResourceGuardAction, items: T[]) => boolean;

  /* Capabilities. Each one the host gives adds its menu line, button, or key. */
  onOpen?: (item: T) => void;
  openLabel?: string;
  onRename?: (item: T, title: string) => void;
  favorite?: ResourceFavorite<T>;
  /* Moves items to the trash; many at once from the selection bar, behind a confirmation. */
  onTrash?: (items: T[]) => void;
  confirmTrash?: "bulk" | "always";
  trashDescription?: ReactNode;
  /* Deletes items for good, for a listing with no trash: a destructive Delete forever line in each item's menu and a red Delete forever TrashButton in the selection bar, both confirmed through DeleteForeverDialog (the reader types delete), and asked of `guard` as "trash". Optional and additive; never label a permanent delete Move to trash. */
  onDeleteForever?: (items: T[]) => void;
  /* A line for the DeleteForeverDialog beyond "there is no way back", such as what goes with the items. */
  deleteForeverDetail?: ReactNode;
  /* The host's own menu sections, between the standard ones and Move to trash. */
  sections?: (item: T) => MenuSection[];
  bulkActions?: ResourceBulkAction<T>[];
  selectable?: boolean;
  /* Opens in selection mode with these chosen. */
  defaultSelected?: string[];
  /* The item whose title is an inline field; controlled so a host can start a rename after creating. */
  renaming?: string | null;
  onRenamingChange?: (id: string | null) => void;
  /* Accessible name of the rename field; "<Noun> title" by default. */
  renameLabel?: string;
  /* The item whose detail the host has open (a side pane): marked like a chosen item while not selecting, and `aria-current` on its title. */
  activeId?: string | null;
  /* Extra classes per card or row, such as a dimmed archived item; `view` says which (Axya's project cards add project-card in the grid only). */
  itemClassName?: (item: T, view: ResourceView) => string | undefined;
  /* Quiet buttons beneath the three-dot menu in a row (the badges then sit beside the menu, centered with it), or under the meta line on a card. */
  renderActions?: (item: T, view: ResourceView) => ReactNode;
  /* Controls of the host's own in the selection bar, after `bulkActions` and before Move to trash, such as a Label menu. */
  renderBulk?: (items: T[]) => ReactNode;
  /* The grid and list toggle; a listing with one layout passes false and sets `defaultView`. */
  viewToggle?: boolean;

  empty?: ResourceEmpty | ((filters: ResourceFilters) => ResourceEmpty);
  /* Extra buttons at the right end of the toolbar, before Select. */
  toolbarEnd?: ReactNode;
  className?: string;
};

const defaultNoun = { one: "item", other: "items" };
const ratioClass: Record<ResourceCoverRatio, string> = {
  "4/3": "aspect-4/3",
  "16/9": "aspect-video",
  "1/1": "aspect-square",
  "3/4": "aspect-3/4",
};

/* Free until the host passes a value, then the host's. `undefined` means free, so a controlled value that can be null (the renaming id) still works. */
function useControllable<V>(
  controlled: V | undefined,
  initial: V,
  onChange?: (value: V) => void,
): [V, (value: V) => void] {
  const [own, setOwn] = useState(initial);
  const value = controlled !== undefined ? controlled : own;
  return [
    value,
    (next) => {
      if (controlled === undefined) setOwn(next);
      onChange?.(next);
    },
  ];
}

/* The title field that replaces a title while renaming. Enter or blur saves, Escape cancels, an emptied title reverts. A menu that has just closed hands focus back to its button, so blurs in the first 300ms pull focus back instead of saving. */
function RenameField({
  value,
  label,
  className,
  onDone,
}: {
  value: string;
  label: string;
  className?: string;
  onDone: (title: string | null, viaKey: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const opened = useRef(0);
  const finished = useRef(false);
  useEffect(() => {
    opened.current = performance.now();
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (title: string | null, viaKey: boolean) => {
    if (finished.current) return;
    finished.current = true;
    onDone(title, viaKey);
  };
  return (
    <input
      ref={input}
      aria-label={label}
      className={cn("h-6 min-w-0 px-1", fileNameField, className)}
      defaultValue={value}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(event.currentTarget.value, true);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(null, true);
        }
      }}
      onBlur={(event) => {
        if (performance.now() - opened.current < 300) {
          requestAnimationFrame(() => input.current?.focus());
          return;
        }
        finish(event.currentTarget.value, false);
      }}
    />
  );
}

/* The item whose card sits nearest in a direction: arrows in a grid walk by rows and columns, in a list by rows. */
function neighbor(
  titles: HTMLElement[],
  current: HTMLElement,
  key: string,
  view: ResourceView,
) {
  const index = titles.indexOf(current);
  if (key === "Home") return titles[0];
  if (key === "End") return titles[titles.length - 1];
  if (view === "list") {
    if (key === "ArrowUp") return titles[index - 1];
    if (key === "ArrowDown") return titles[index + 1];
    return undefined;
  }
  if (key === "ArrowLeft") return titles[index - 1];
  if (key === "ArrowRight") return titles[index + 1];
  const box = (element: HTMLElement) =>
    (element.closest("li") ?? element).getBoundingClientRect();
  const from = box(current);
  const down = key === "ArrowDown";
  const rows = titles.filter((title) => {
    const rect = box(title);
    return down ? rect.top >= from.bottom - 1 : rect.bottom <= from.top + 1;
  });
  if (rows.length === 0) return undefined;
  const edge = down
    ? Math.min(...rows.map((title) => box(title).top))
    : Math.max(...rows.map((title) => box(title).bottom));
  const row = rows.filter((title) => {
    const rect = box(title);
    return Math.abs((down ? rect.top : rect.bottom) - edge) < 2;
  });
  const center = from.left + from.width / 2;
  return row.sort(
    (a, b) =>
      Math.abs(box(a).left + box(a).width / 2 - center) -
      Math.abs(box(b).left + box(b).width / 2 - center),
  )[0];
}

export function ResourceList<T extends ResourceItem>({
  items,
  label,
  noun = defaultNoun,
  state = "ready",
  onRetry,
  errorTitle,
  errorDescription,
  view: viewProp,
  defaultView = "grid",
  onViewChange,
  filters: filtersProp,
  defaultFilters,
  onFiltersChange,
  shows,
  sorts,
  labels,
  onManageLabels,
  searchText,
  searchLabel,
  renderCover,
  coverRatio = "4/3",
  renderIcon,
  renderMeta,
  renderDescription,
  renderBadges,
  renderAside,
  columns = "regular",
  roomy = false,
  count,
  guard,
  onOpen,
  openLabel = "Open",
  onRename,
  favorite,
  onTrash,
  confirmTrash = "bulk",
  trashDescription = "They can be restored from the trash for thirty days.",
  onDeleteForever,
  deleteForeverDetail,
  sections,
  bulkActions,
  selectable = true,
  defaultSelected,
  renaming: renamingProp,
  onRenamingChange,
  renameLabel,
  activeId = null,
  itemClassName,
  renderActions,
  renderBulk,
  viewToggle = true,
  empty,
  toolbarEnd,
  className,
}: ResourceListProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const [view, setView] = useControllable(viewProp, defaultView, onViewChange);
  const [filters, setFilters] = useControllable<ResourceFilters>(
    filtersProp,
    {
      query: "",
      show: shows?.[0]?.value ?? "all",
      sort: sorts?.[0]?.value ?? "",
      label: null,
      ...defaultFilters,
    },
    onFiltersChange,
  );
  const [renaming, setRenaming] = useControllable<string | null>(
    renamingProp,
    null,
    onRenamingChange,
  );
  const selection = useSelection(selectable ? defaultSelected : undefined);
  const [confirm, setConfirm] = useState<{
    items: T[];
    open: boolean;
  } | null>(null);
  /* The permanent delete waiting for its typed confirmation; `bulk` when it came from the selection bar. */
  const [forever, setForever] = useState<{
    items: T[];
    open: boolean;
    bulk: boolean;
  } | null>(null);

  const patch = (next: Partial<ResourceFilters>) =>
    setFilters({ ...filters, ...next });
  const show = shows?.find((entry) => entry.value === filters.show) ?? shows?.[0];
  const sort = sorts?.find((entry) => entry.value === filters.sort) ?? sorts?.[0];
  const term = filters.query.trim().toLowerCase();
  const visible = items
    .filter((item) => (show?.test ? show.test(item) : true))
    .filter((item) =>
      filters.label && labels
        ? labels.idsOf(item).includes(filters.label)
        : true,
    )
    .filter(
      (item) =>
        !term || (searchText?.(item) ?? item.title).toLowerCase().includes(term),
    );
  if (sort?.compare) visible.sort(sort.compare);

  const usedLabels = labels
    ? labels.all.filter((entry) =>
        items.some((item) => labels.idsOf(item).includes(entry.id)),
      )
    : [];
  const clearFilters = () =>
    patch({ query: "", show: shows?.[0]?.value ?? "all", label: null });

  /* Selection can only name items that still exist. */
  const chosen = items.filter((item) => selection.ids.includes(item.id));
  const favoriteAdd = favorite?.addLabel ?? "Add to favorites";
  const favoriteRemove = favorite?.removeLabel ?? "Remove from favorites";

  const allowed = (action: ResourceGuardAction, list: T[]) =>
    guard ? guard(action, list) : true;
  const setFavorite = (list: T[], next: boolean) => {
    if (favorite && allowed("favorite", list)) favorite.set(list, next);
  };
  const startRename = (item: T) => {
    if (allowed("rename", [item])) setRenaming(item.id);
  };
  const trash = (list: T[]) => {
    if (list.length === 0 || !onTrash || !allowed("trash", list)) return;
    if (confirmTrash === "always" || list.length > 1)
      setConfirm({ items: list, open: true });
    else {
      onTrash(list);
      selection.prune((id) => id !== list[0].id);
    }
  };
  const deleteForever = (list: T[], bulk: boolean) => {
    if (list.length === 0 || !onDeleteForever || !allowed("trash", list)) return;
    setForever({ items: list, open: true, bulk });
  };

  /* One sections function feeds the three-dot Menu and the right-click ContextMenu. */
  const menuFor = (item: T): MenuSection[] => {
    const primary: MenuItem[] = [];
    if (onOpen)
      primary.push({
        id: "open",
        label: openLabel,
        icon: <ExternalLink />,
        onSelect: () => onOpen(item),
      });
    if (favorite)
      primary.push({
        id: "favorite",
        label: favorite.is(item) ? favoriteRemove : favoriteAdd,
        icon: <Star />,
        onSelect: () => setFavorite([item], !favorite.is(item)),
      });
    if (selectable)
      primary.push({
        id: "select",
        label: selection.has(item.id) ? "Deselect" : "Select",
        icon: <CheckSquare />,
        onSelect: () =>
          selection.selecting ? selection.toggle(item.id) : selection.start(item.id),
      });
    if (onRename)
      primary.push({
        id: "rename",
        label: "Rename",
        icon: <Pencil />,
        onSelect: () => startRename(item),
      });
    const result: MenuSection[] = [];
    if (primary.length) result.push({ id: "resource", items: primary });
    result.push(...(sections?.(item) ?? []));
    const danger: MenuItem[] = [];
    if (onTrash)
      danger.push({
        id: "trash",
        label: "Move to trash",
        icon: <Trash2 />,
        destructive: true,
        onSelect: () => trash([item]),
      });
    if (onDeleteForever)
      danger.push({
        id: "delete-forever",
        label: "Delete forever",
        icon: <Trash2 />,
        destructive: true,
        onSelect: () => deleteForever([item], false),
      });
    if (danger.length > 0) result.push({ id: "resource-danger", items: danger });
    return result;
  };

  const finishRename = (item: T, title: string | null, viaKey: boolean) => {
    const next = title?.trim();
    if (viaKey) refocus.current = item.id;
    setRenaming(null);
    if (next && next !== item.title) onRename?.(item, next);
  };
  useEffect(() => {
    if (renaming !== null || !refocus.current) return;
    const id = refocus.current;
    refocus.current = null;
    root.current
      ?.querySelector<HTMLElement>(`[data-resource-title="${CSS.escape(id)}"]`)
      ?.focus();
  }, [renaming]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches("[data-resource-title]"))
      return;
    const id = target.dataset.resourceTitle;
    if (event.key === "F2" && onRename && id) {
      event.preventDefault();
      const item = items.find((entry) => entry.id === id);
      if (item) startRename(item);
      return;
    }
    if (
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(
        event.key,
      )
    )
      return;
    const titles = Array.from(
      root.current?.querySelectorAll<HTMLElement>("[data-resource-title]") ?? [],
    );
    const next = neighbor(titles, target, event.key, view);
    if (next) {
      event.preventDefault();
      next.focus();
    } else if (event.key.startsWith("Arrow")) event.preventDefault();
  };

  /* While selecting, the whole card or row toggles; the mark only says which. Menu items portal out of the item but their clicks still bubble through React, so only clicks inside it count. */
  const marked = (item: T) =>
    selection.selecting ? selection.has(item.id) : selection.has(item.id) || activeId === item.id;
  const itemProps = (item: T) => ({
    "data-selecting": selection.selecting || undefined,
    "data-selected": marked(item) || undefined,
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.target as Node)) return;
      if (selection.selecting) selection.toggle(item.id);
    },
  });
  const openCover = (item: T) =>
    onOpen && !selection.selecting
      ? (event: MouseEvent) => {
          event.stopPropagation();
          onOpen(item);
        }
      : undefined;

  const titleControl = (item: T, size: "card" | "row") =>
    renaming === item.id && onRename ? (
      <RenameField
        value={item.title}
        label={renameLabel ?? `${noun.one.charAt(0).toUpperCase()}${noun.one.slice(1)} title`}
        className={cn(
          size === "card" ? "type-small flex-1" : "type-base w-full max-w-90",
        )}
        onDone={(title, viaKey) => finishRename(item, title, viaKey)}
      />
    ) : (
      <button
        type="button"
        data-resource-title={item.id}
        aria-pressed={selection.selecting ? selection.has(item.id) : undefined}
        aria-current={!selection.selecting && activeId === item.id ? "true" : undefined}
        className={cn(
          "min-w-0 align-start font-medium", projectOpen,
          size === "card" ? (roomy ? "type-base leading-snug" : "type-small leading-snug") : "type-base shrink",
        )}
        onClick={(event) => {
          if (selection.selecting) return;
          event.stopPropagation();
          onOpen?.(item);
        }}
      >
        <Clamp lines={size === "card" ? 2 : 1}>
          <MathText text={item.title} />
        </Clamp>
      </button>
    );

  /* The shared animated star; the wrapper keeps its press from reaching the item, which toggles while selecting. */
  const starButton = (item: T) => {
    if (!favorite) return null;
    const on = favorite.is(item);
    return (
      <span className="contents" onClick={(event) => event.stopPropagation()}>
        <StarButton
          size="sm"
          pressed={on}
          label={favorite.buttonLabel?.(item, on) ?? `${on ? favoriteRemove : favoriteAdd}: ${item.title}`}
          onPressedChange={(next) => setFavorite([item], next)}
        />
      </span>
    );
  };
  const menuButton = (item: T) => (
    <Menu
      label={`${item.title} actions`}
      align="end"
      sections={menuFor(item)}
      trigger={
        <Button
          icon
          variant="quiet"
          aria-label={`${item.title} actions`}
          className="size-7 min-h-7 [@media(hover:_hover)]:opacity-[0.55] [@media(hover:_hover)]:[.project-row:hover_&]:opacity-100! [@media(hover:_hover)]:[.project-row:focus-within_&]:opacity-100! [@media(hover:_hover)]:[.project-row-selected_&]:opacity-100! [@media(hover:_hover)]:[.note-card:hover_&]:opacity-100! [@media(hover:_hover)]:[.note-card:focus-within_&]:opacity-100!"
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      }
    />
  );

  const card = (item: T) => {
    const cover = renderCover?.(item, "grid");
    const description = renderDescription?.(item, "grid");
    const meta = renderMeta?.(item, "grid");
    const badges = renderBadges?.(item, "grid");
    const actions = renderActions?.(item, "grid");
    const icon = renderIcon?.(item);
    return (
      <ContextMenu
        key={item.id}
        asChild
        label={`${item.title} actions`}
        sections={menuFor(item)}
      >
        <li
          className={cn(
            "note-card group relative flex flex-col overflow-hidden border! border-line! bg-card! bg-none! transition-[border-color] duration-(--motion-control-duration) ease-[ease] hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_15%)]! data-selecting:cursor-pointer rounded-(--radius) text-inherit no-underline",
            marked(item) && projectRowSelected,
            itemClassName?.(item, "grid"),
          )}
          {...itemProps(item)}
        >
          {selection.selecting && (
            <span className="absolute inset-s-2 top-2 z-10">
              <SelectMark
                checked={selection.has(item.id)}
                label={`Select ${item.title}`}
              />
            </span>
          )}
          {cover && (
            <div
              className={cn(
                "relative flex w-full items-center justify-center overflow-hidden bg-surface border-b border-b-line",
                ratioClass[coverRatio],
                onOpen && !selection.selecting && "cursor-pointer",
              )}
              onClick={openCover(item)}
            >
              {cover}
            </div>
          )}
          <div className={cn("flex items-start gap-2", roomy ? "relative p-4" : "p-3")}>
            <div className={cn("flex min-w-0 flex-1 flex-col", roomy ? "gap-1.5" : "gap-1")}>
              {/* A roomy card's star and menu sit over the title row's end, so the description and the line under it run the card's whole width. */}
              <span className={cn("flex min-w-0 items-center gap-2", roomy && "min-h-7 pe-18")}>
                {icon}
                {titleControl(item, "card")}
              </span>
              {description && (
                <Clamp lines={2} className="muted type-tiny">
                  {description}
                </Clamp>
              )}
              {(meta || badges) && (
                <span className="muted flex flex-wrap items-center gap-1.5 type-tiny">
                  {meta}
                  {badges}
                </span>
              )}
              {labels && labels.idsOf(item).length > 0 && (
                <span className="flex flex-wrap items-center gap-1">
                  <LabelBadges ids={labels.idsOf(item)} labels={labels.all} />
                </span>
              )}
              {actions && <span className="flex flex-wrap items-center gap-1">{actions}</span>}
            </div>
            {roomy ? (
              <span className="absolute end-3 top-4 flex items-center gap-2">
                {starButton(item)}
                {menuButton(item)}
              </span>
            ) : (
              <>
                {starButton(item)}
                {menuButton(item)}
              </>
            )}
          </div>
        </li>
      </ContextMenu>
    );
  };

  const row = (item: T) => {
    const cover = renderCover?.(item, "list");
    const description = renderDescription?.(item, "list");
    const meta = renderMeta?.(item, "list");
    const badges = renderBadges?.(item, "list");
    const aside = renderAside?.(item);
    const actions = renderActions?.(item, "list");
    const icon = renderIcon?.(item);
    /* One row grid (the row's grid areas, below) places every part, so the badges are rendered once: on the meta line under 520px of the listing, and at 520px and up beside the aside and the buttons, or with `renderActions` on the top line of the trailing column with the actions beneath. */
    return (
      <ContextMenu
        key={item.id}
        asChild
        label={`${item.title} actions`}
        sections={menuFor(item)}
      >
        <li
          className={cn(
            "group ps-3 pe-2 group/resource-row grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto_auto] grid-rows-[minmax(10px,1fr)_auto_auto_auto_minmax(10px,1fr)] [grid-template-areas:'mark_cover_._badges_aside_buttons'_'mark_cover_title_badges_aside_buttons'_'mark_cover_description_badges_aside_buttons'_'mark_cover_meta_badges_aside_buttons'_'mark_cover_._badges_aside_buttons'] items-center [&>.project-check]:[grid-area:mark]! [&>.project-check]:me-3! data-actions:grid-cols-[auto_auto_minmax(0,10000fr)_minmax(auto,1fr)_auto_auto_auto] data-actions:[grid-template-areas:'mark_cover_._._badges_aside_buttons'_'mark_cover_title_._badges_aside_buttons'_'mark_cover_description_._badges_aside_buttons'_'mark_cover_meta_._badges_aside_buttons'_'mark_cover_._._badges_aside_buttons']", projectRow,
            marked(item) && projectRowSelected,
            itemClassName?.(item, "list"),
          )}
          data-actions={actions ? "" : undefined}
          {...itemProps(item)}
        >
          {selection.selecting && (
            <SelectMark
              checked={selection.has(item.id)}
              label={`Select ${item.title}`}
            />
          )}
          {cover && (
            <div
              className={cn(
                "flex shrink-0 items-center justify-center [grid-area:cover] me-3",
                onOpen && !selection.selecting && "cursor-pointer",
              )}
              onClick={openCover(item)}
            >
              {cover}
            </div>
          )}
          <div className="contents">
            <span className="flex min-w-0 items-center gap-2 me-3 [grid-area:title]">
              {icon}
              {renaming === item.id && onRename ? (
                titleControl(item, "row")
              ) : (
                <>
                  {titleControl(item, "row")}
                  {labels && (
                    <LabelChips
                      ids={labels.idsOf(item)}
                      labels={labels.all}
                    />
                  )}
                </>
              )}
            </span>
            {/* Every row keeps a second line, so a list's rows are all one height: a row with neither a description nor a meta line holds the line blank. */}
            {description || meta ? (
              description && (
              <Clamp lines={1} className="muted type-tiny me-3 [grid-area:description]">
                {description}
              </Clamp>
              )
            ) : (
              <span className="type-tiny invisible [grid-area:description]" aria-hidden="true">
                {"\u00a0"}
              </span>
            )}
            {(meta || badges) && (
              <span className="muted type-tiny me-3 [grid-area:meta] flex min-w-0 flex-wrap items-center gap-y-1 gap-x-1.5 mt-0.5 @min-[520px]/resources:contents">
                <span className="contents @min-[520px]/resources:[grid-area:meta] @min-[520px]/resources:flex @min-[520px]/resources:min-w-0 @min-[520px]/resources:flex-wrap @min-[520px]/resources:items-center @min-[520px]/resources:gap-y-1 @min-[520px]/resources:gap-x-1.5 @min-[520px]/resources:mt-0.5 @min-[520px]/resources:me-3">{meta}</span>
                {badges && (
                  <span className="flex items-center gap-1.5 @min-[520px]/resources:[grid-area:badges] @min-[520px]/resources:me-3 @min-[520px]/resources:group-data-actions/resource-row:self-start @min-[520px]/resources:group-data-actions/resource-row:min-h-[1.75rem] @min-[520px]/resources:group-data-actions/resource-row:mt-2 @min-[520px]/resources:group-data-actions/resource-row:me-2">
                    {badges}
                  </span>
                )}
              </span>
            )}
          </div>
          {aside && (
            <span className="muted w-24 shrink-0 type-tiny align-end hidden [grid-area:aside] @min-[520px]/resources:block @min-[520px]/resources:me-3 @min-[520px]/resources:group-data-actions/resource-row:self-start @min-[520px]/resources:group-data-actions/resource-row:min-h-[1.75rem] @min-[520px]/resources:group-data-actions/resource-row:mt-2 @min-[520px]/resources:group-data-actions/resource-row:me-2 @min-[520px]/resources:group-data-actions/resource-row:flex @min-[520px]/resources:group-data-actions/resource-row:items-center @min-[520px]/resources:group-data-actions/resource-row:justify-end">
              {aside}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-0.5 [grid-area:buttons] group-data-actions/resource-row:self-start group-data-actions/resource-row:min-h-[1.75rem] group-data-actions/resource-row:mt-2">
            {starButton(item)}
            {menuButton(item)}
          </span>
          {actions && (
            <div className="flex flex-col items-end gap-1 [grid-column:4_/_-1] [grid-row:1_/_-1] self-end [justify-self:end] min-w-[max-content] mt-[calc(8px_+_1.75rem_+_4px)] mb-2">
              {actions}
            </div>
          )}
        </li>
      </ContextMenu>
    );
  };


  const allPicked =
    visible.length > 0 && visible.every((item) => selection.has(item.id));
  const sentence = (count: number) =>
    `${count} ${count === 1 ? noun.one : noun.other}`;

  /* Under the count line the list starts closer, so the toolbar, the count, and the list keep the rhythm a list without a count has. */
  const listGap = count !== undefined ? "mt-3" : "mt-6";
  const emptyContent: ResourceEmpty =
    typeof empty === "function"
      ? empty(filters)
      : (empty ?? { title: `No ${noun.other} yet` });

  return (
    <div
      ref={root}
      className={cn("@container/resources flex w-full min-w-0 flex-col", className)}
      onKeyDown={onKeyDown}
    >
      <SelectionSwap selecting={selection.selecting} bar={(
        <SelectionBar
          count={chosen.length}
          noun={noun.other}
          onDone={selection.done}
        >
          <Button
            variant="quiet"
            onClick={() =>
              selection.setIds(allPicked ? [] : visible.map((item) => item.id))
            }
          >
            {allPicked ? "Deselect all" : "Select all"}
          </Button>
          {favorite && (
            <Button
              variant="quiet"
              disabled={chosen.length === 0}
              onClick={() => {
                if (!allowed("favorite", chosen)) return;
                favorite.set(chosen, true);
                selection.done();
              }}
            >
              <AnimatedIcon name="star" />
              {favoriteAdd}
            </Button>
          )}
          {bulkActions?.map((action) => (
            <Button
              key={action.id}
              variant="quiet"
              tone={action.destructive ? "failure" : undefined}
              disabled={chosen.length === 0}
              onClick={() => {
                action.onRun(chosen);
                selection.done();
              }}
            >
              {action.icon}
              {action.label}
            </Button>
          ))}
          {renderBulk?.(chosen)}
          {onTrash && (
            <TrashButton
              label="Move to trash"
              disabled={chosen.length === 0}
              onClick={() => {
                if (allowed("trash", chosen)) setConfirm({ items: chosen, open: true });
              }}
            >
              Move to trash
            </TrashButton>
          )}
          {onDeleteForever && (
            <TrashButton
              label="Delete forever"
              disabled={chosen.length === 0}
              onClick={() => deleteForever(chosen, true)}
            >
              Delete forever
            </TrashButton>
          )}
        </SelectionBar>
      )}>
        <div className="flex flex-wrap items-center gap-2">
          {/* The kit's one filter bar: on a wide list the search, then Show, Label, and Sort each as its own control; on a narrow one the search and one Filters button that opens them in a sheet. The list's own controls follow at the row's end. */}
          <FilterBar
            className="min-w-0 flex-1"
            label={`Search and filter ${noun.other}`}
            search={{ value: filters.query, onChange: (query) => patch({ query }), label: searchLabel ?? `Search ${noun.other}`, placeholder: searchLabel ?? `Search ${noun.other}` }}
            filters={[
              ...(shows && shows.length > 1
                ? [{ id: "show", label: "Show", any: shows[0].value, value: show?.value ?? shows[0].value, options: shows.map((entry) => ({ value: entry.value, label: entry.label })), onChange: (value: string) => patch({ show: value }) }]
                : []),
              ...(usedLabels.length > 0
                ? [{ id: "label", label: "Label", any: "any", value: filters.label ?? "any", options: [{ value: "any", label: "Any label" }, ...usedLabels.map((entry) => ({ value: entry.id, label: entry.name }))], onChange: (value: string) => patch({ label: value === "any" ? null : value }) }]
                : []),
            ]}
            sort={sorts && sorts.length > 1 ? { label: "Sort", value: sort?.value ?? sorts[0].value, options: sorts.map((entry) => ({ value: entry.value, label: entry.label })), onChange: (value) => patch({ sort: value }) } : undefined}
            results={visible.length}
            onClear={clearFilters}
            actions={
              <>
              {onManageLabels && (
                /* Its word shows from 560px; the Tooltip names it at every width. */
                <Tooltip content="Manage labels" labels>
                <Button
                  variant="quiet"
                  onClick={onManageLabels}
                >
                  <Tag />
                  <span className="hidden @min-[560px]/resources:inline">
                    Labels
                  </span>
                </Button>
                </Tooltip>
              )}
              {toolbarEnd}
              {selectable && (
                <SelectButton onClick={() => selection.start()}>
                  <span className="hidden @min-[560px]/resources:inline">
                    Select
                  </span>
                </SelectButton>
              )}
              </>
            }
            trailing={
              <>
              {viewToggle && (
                /* At the toolbar's end, after Select. Two glyphs alone, so each is named by its Tooltip; one group, so the second opens at once. */
                <TooltipGroup>
                  <div className={segmented} role="group" aria-label="View">
                    <Tooltip content="Grid view" labels>
                      <button
                        type="button"
                        className={cn("inline-flex size-9 items-center justify-center", segmentedButton)}
                        aria-pressed={view === "grid"}
                        onClick={() => setView("grid")}
                      >
                        <LayoutGrid className="size-4" />
                      </button>
                    </Tooltip>
                    <Tooltip content="List view" labels>
                      <button
                        type="button"
                        className={cn("inline-flex size-9 items-center justify-center", segmentedButton)}
                        aria-pressed={view === "list"}
                        onClick={() => setView("list")}
                      >
                        <List className="size-4" />
                      </button>
                    </Tooltip>
                  </div>
                </TooltipGroup>
              )}
              </>
            }
          />
        </div>
      </SelectionSwap>
      {count !== undefined && (
        <p className="muted mt-3 min-h-[1lh] type-tiny tabular-nums" aria-live="polite">
          {state === "ready" ? count : null}
        </p>
      )}

      {state === "ready" && (
        <p className="sr-only" role="status">
          {sentence(visible.length)}
        </p>
      )}

      {state === "loading" ? (
        view === "grid" ? (
          <div
            className={cn(listGap, "[--resource-min:15rem] grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,var(--resource-min)),1fr))] data-[columns=compact]:[--resource-min:12rem] data-[columns=wide]:[--resource-min:22rem]")}
            data-columns={columns}
            role="status"
            aria-label="Loading"
            aria-busy="true"
          >
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="flex flex-col gap-2 border border-line rounded-(--radius) bg-card p-3">
                <Skeleton className={cn("w-full", ratioClass[coverRatio])} />
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : (
          /* Each placeholder is a row's own shape: the row's card, padding, and corner, a title line and a second line in the row's own type (so their heights are the row's), the date, then the star and the menu; lengths varied so the list reads as rows to come. The list's own gap, so nothing moves when the rows arrive. */
          <ul className={cn(listGap, "flex flex-col gap-1")} role="status" aria-label="Loading" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className={cn(projectRow, "flex items-center gap-3 ps-3 pe-2 py-2.5")}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center type-base">
                    {"\u200b"}
                    <Skeleton className={cn("h-3", ["w-2/5", "w-1/2", "w-1/3", "w-[45%]", "w-[38%]", "w-[52%]"][index])} />
                  </span>
                  <span className="flex items-center type-tiny">
                    {"\u200b"}
                    <Skeleton className={cn("h-2.5", ["w-1/4", "w-1/5", "w-[30%]", "w-1/6", "w-[22%]", "w-1/4"][index])} />
                  </span>
                </span>
                <Skeleton className="h-3 w-14 shrink-0" />
                <span className="flex shrink-0 items-center gap-0.5">
                  <span className="grid size-7 place-items-center"><Skeleton className="size-4 rounded-full" /></span>
                  <span className="grid size-7 place-items-center"><Skeleton className="size-4 rounded-full" /></span>
                </span>
              </li>
            ))}
          </ul>
        )
      ) : state === "error" ? (
        <EmptyState size="page"
          className={listGap}
          icon={<WifiOff />}
          title={errorTitle ?? `Could not load ${noun.other}`}
          description={errorDescription}
          action={
            onRetry && (
              <Button onClick={onRetry}>
                <RotateCw />
                Retry
              </Button>
            )
          }
        />
      ) : items.length === 0 ? (
        <EmptyState size="page"
          className={listGap}
          icon={emptyContent.icon}
          title={emptyContent.title}
          description={emptyContent.description}
          action={emptyContent.action}
        />
      ) : visible.length === 0 ? (
        <EmptyState size="page"
          className={listGap}
          icon={<Search />}
          title={
            term
              ? `No ${noun.other} matching “${filters.query.trim()}”`
              : `No ${noun.other} match these filters`
          }
          action={
            <Button
              variant="quiet"
              onClick={() =>
                patch({ query: "", show: shows?.[0]?.value ?? "all", label: null })
              }
            >
              Clear filters
            </Button>
          }
        />
      ) : view === "grid" ? (
        <ul
          className={cn(listGap, "[--resource-min:15rem] grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,var(--resource-min)),1fr))] data-[columns=compact]:[--resource-min:12rem] data-[columns=wide]:[--resource-min:22rem]")}
          data-columns={columns}
          aria-label={label}
        >
          {visible.map(card)}
        </ul>
      ) : (
        <ul className={cn(listGap, "flex flex-col gap-1")} aria-label={label}>
          {visible.map(row)}
        </ul>
      )}

      {onTrash && (
        <ConfirmDialog
          open={confirm?.open ?? false}
          onClose={() => setConfirm((current) => current && { ...current, open: false })}
          onConfirm={() => {
            if (!confirm) return;
            onTrash(confirm.items);
            selection.done();
          }}
          title={`Move ${
            confirm?.items.length === 1
              ? `this ${noun.one}`
              : `these ${confirm?.items.length ?? 0} ${noun.other}`
          } to trash?`}
          description={trashDescription}
          confirmLabel="Move to trash"
          destructive
          icon={<AnimatedIcon name="trash" />}
        />
      )}
      {onDeleteForever && (
        <DeleteForeverDialog
          open={forever?.open ?? false}
          onClose={() => setForever((current) => current && { ...current, open: false })}
          onConfirm={() => {
            if (!forever) return;
            onDeleteForever(forever.items);
            if (forever.bulk) selection.done();
            else selection.prune((id) => !forever.items.some((item) => item.id === id));
          }}
          subject={
            forever?.items.length === 1
              ? forever.items[0].title
              : `${forever?.items.length ?? 0} ${noun.other}`
          }
          detail={deleteForeverDetail}
        />
      )}
    </div>
  );
}
