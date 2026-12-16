"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Bell, Check, CheckCheck, CircleAlert, CircleDot, Settings, X } from "@razzui/ui/icons";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText } from "@razzui/ui/content/Math";
import { ContextMenu } from "@razzui/ui/overlays/ContextMenu";
import { Drawer } from "@razzui/ui/overlays/Drawer";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import type { MenuSection } from "@razzui/ui/overlays/Menu";
import { PersonFace } from "@/components/people/ProfileHoverCard";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { TabStrip, type TabItem } from "@razzui/ui/navigation/Tabs";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { Badge } from "@razzui/ui/feedback/Badge";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { useStageHost } from "@razzui/ui/workspace/Stage";
import { regionBounds } from "@razzui/ui/lib/region";
import { cn } from "@razzui/ui/lib/utils";
import { fillKitCopy, useKitCopy, useKitLocale } from "@razzui/ui/theme/Language";

/* Notifications: a list grouped by day and a header bell that opens it. The host owns the items and every change to them; the list only reports intent (open, read, read all, dismiss). A host that reads its rows a page at a time (the product shells' database feeds in lib/notifications.ts) passes the account's `unreadCount` for the counts and `hasMore` with `onLoadMore`, and the list ends with a quiet Show older. A row is one target that opens the item and marks it read; unread rows carry an accent dot and a heavier title, never a tinted ground, and a title or excerpt that holds mathematics is typeset. A feed that could not be read (`failure`) says so in the server's words with Retry in place of the rows, and an empty feed can say what will arrive there (`emptyDescription`). Row actions appear on hover or focus and, for touch and right-click, in the row's context menu. The bell opens the list in a native auto popover anchored to it, or in the bottom Drawer when the page it sits in (its page shell, or the preview viewport standing in for a window) is narrower than 640px. */

export type NotificationItem = {
  id: string;
  /* The person who acted: their avatar leads the row and their name is the bold start of the title. */
  actor?: { name: string; src?: string };
  /* A glyph for notifications nobody sent (a new sign-in, a finished compile), drawn in a neutral tile. */
  icon?: ReactNode;
  /* Short rich text after the actor's name, such as "replied to Spectral theorem notes". One line. */
  title: ReactNode;
  /* A quoted line from the reply, comment, or note. One line, muted. */
  excerpt?: ReactNode;
  /* When it happened. Groups the list by day and, without `time`, writes the compact label. */
  at: Date | number | string;
  /* Overrides the computed label ("12m", "3h", "2d", "Sep 12"). */
  time?: string;
  read: boolean;
  /* Rows with an href render as links; either way `onOpen` hears about it. */
  href?: string;
  /* Matched by the extra filter tabs a host passes in `kinds`. */
  kind?: string;
};

export type NotificationKind = { id: string; label: string };

export type NotificationListProps = {
  items: NotificationItem[];
  onOpen?: (item: NotificationItem) => void;
  /* Without it, rows have no read toggle. */
  onRead?: (id: string, read: boolean) => void;
  /* Without it, the header has no Mark all read. */
  onReadAll?: () => void;
  /* Without it, rows have no dismiss action. */
  onDismiss?: (id: string) => void;
  /* Adds a settings button to the header, for the notification preferences. */
  onSettings?: () => void;
  /* Filter tabs after All and Unread, each matching items whose `kind` is its id. */
  kinds?: NotificationKind[];
  filter?: string;
  defaultFilter?: string;
  onFilterChange?: (filter: string) => void;
  /* Today, Yesterday, and Earlier headings. */
  grouped?: boolean;
  /* An activity feed: rows still open, but nothing can be marked or dismissed. */
  readOnly?: boolean;
  loading?: boolean;
  /* The clock the groups and labels are measured against. Defaults to the time of mount. */
  now?: Date | number;
  /* The zone whose calendar days make Today, Yesterday, and Earlier and whose dates the older rows print; the reader's own by default. */
  timeZone?: string;
  label?: string;
  /* Draw its own bordered surface, for a list placed on a page rather than in a popover or sheet. */
  framed?: boolean;
  className?: string;
  bodyClassName?: string;
  footer?: ReactNode;
  /* The account's unread total when the host holds only some of the rows (a database feed read a page at a time); the Unread count and the bell's badge prefer it. */
  unreadCount?: number;
  /* Older rows remain: the list ends with Show older, which calls `onLoadMore`; `loadingMore` holds it busy while they arrive. */
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  /* The rows could not be read: the list says what failed in the server's words and offers Retry, in place of the rows. */
  failure?: { message: string; onRetry: () => void };
  /* What will appear here, under the empty list's title when there is nothing at all yet. */
  emptyDescription?: ReactNode;
};

const DAY = 86_400_000;
const days = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "earlier", label: "Earlier" },
] as const;
type Day = (typeof days)[number]["id"];

function timeOf(at: NotificationItem["at"]) {
  return at instanceof Date ? at.getTime() : typeof at === "number" ? at : new Date(at).getTime();
}

/* The calendar day a moment falls on in a time zone, as YYYY-MM-DD, which sorts as text. One formatter per zone. */
const dayFormats = new Map<string, Intl.DateTimeFormat>();
function dayKey(time: number, timeZone: string) {
  let format = dayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone });
    dayFormats.set(timeZone, format);
  }
  const parts = format.formatToParts(time);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/* Which day heading an item falls under: by the reader's local calendar day, or by the calendar day in `timeZone` when the host gives one (a feed on a fixed UTC clock passes "UTC", so server and browser group alike). */
export function notificationDay(at: NotificationItem["at"], now: number, timeZone?: string): Day {
  const time = timeOf(at);
  if (timeZone) {
    const today = dayKey(now, timeZone);
    const day = dayKey(time, timeZone);
    if (day >= today) return "today";
    const [year, month, date] = today.split("-").map(Number);
    return day === new Date(Date.UTC(year, month - 1, date - 1)).toISOString().slice(0, 10) ? "yesterday" : "earlier";
  }
  const clock = new Date(now);
  const midnight = new Date(clock.getFullYear(), clock.getMonth(), clock.getDate()).getTime();
  if (time >= midnight) return "today";
  if (time >= midnight - DAY) return "yesterday";
  return "earlier";
}

/* Compact relative label: now, 12m, 3h, 2d, then the date. */
export function formatNotificationTime(at: NotificationItem["at"], now: number, timeZone?: string, locale = "en-US", say: (text: string) => string = (text) => text) {
  const time = timeOf(at);
  const minutes = Math.max(0, now - time) / 60_000;
  if (minutes < 1) return say("now");
  if (minutes < 60) return fillKitCopy(say("{count}m"), { count: Math.floor(minutes) });
  if (minutes < 1440) return fillKitCopy(say("{count}h"), { count: Math.floor(minutes / 60) });
  if (minutes < 7 * 1440) return fillKitCopy(say("{count}d"), { count: Math.floor(minutes / 1440) });
  const date = new Date(time);
  const year = (moment: number) => (timeZone ? dayKey(moment, timeZone).slice(0, 4) : String(new Date(moment).getFullYear()));
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(timeZone ? { timeZone } : {}),
    ...(year(time) !== year(now) ? { year: "numeric" as const } : {}),
  });
}

/* The longest transition on an element, so a row leaves exactly as long as the motion preference allows. */
function transitionMs(element: HTMLElement) {
  const style = getComputedStyle(element);
  const toMs = (value: string) => parseFloat(value) * (value.trim().endsWith("ms") ? 1 : 1000);
  const durations = style.transitionDuration.split(",").map(toMs);
  const delays = style.transitionDelay.split(",").map(toMs);
  return Math.max(0, ...durations.map((duration, index) => duration + (delays[index] ?? 0)));
}

const TARGET = "[data-notification-target]";

function liveTargets(root: HTMLElement | null) {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(TARGET)).filter((target) => !target.closest("[inert]"));
}

export function NotificationList({
  items,
  onOpen,
  onRead,
  onReadAll,
  onDismiss,
  onSettings,
  kinds = [],
  filter: controlledFilter,
  defaultFilter = "all",
  onFilterChange,
  grouped = true,
  readOnly = false,
  loading = false,
  now,
  timeZone,
  label: labelProp,
  framed = false,
  className,
  bodyClassName,
  footer,
  unreadCount,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  failure,
  emptyDescription,
}: NotificationListProps) {
  const panelId = useId();
  const k = useKitCopy();
  const locale = useKitLocale();
  const label = labelProp ?? k("Notifications");
  /* After older rows arrive, focus stays on Show older while more remain, or goes to the last row once none do (the button is gone). */
  const loadPressed = useRef(false);
  useEffect(() => {
    if (loadingMore || !loadPressed.current) return;
    loadPressed.current = false;
    if (hasMore) return;
    const targets = liveTargets(rowsRoot.current);
    targets[targets.length - 1]?.focus();
  }, [loadingMore, hasMore]);
  const { motion } = useAppearance();
  const [mountedAt] = useState(() => Date.now());
  const clock = now === undefined ? mountedAt : typeof now === "number" ? now : now.getTime();
  const [ownFilter, setOwnFilter] = useState(defaultFilter);
  const filter = controlledFilter ?? ownFilter;
  /* Rows read while the Unread tab is showing stay in place until the tab changes, so a row never vanishes under the pointer. */
  const [kept, setKept] = useState<string[]>([]);
  const [keptFor, setKeptFor] = useState(filter);
  if (keptFor !== filter) {
    setKeptFor(filter);
    setKept([]);
  }
  const [active, setActive] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  const rowsRoot = useRef<HTMLDivElement>(null);
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  /* A dismissed row collapses first, then the host hears about it; with motion off it goes at once. */
  useEffect(() => {
    if (leaving.length === 0) return;
    const timers = leaving.map((id) => {
      const row = rowsRoot.current?.querySelector<HTMLElement>(`[data-notification-id="${CSS.escape(id)}"]`);
      const wait = motion === "off" || !row ? 0 : transitionMs(row);
      return window.setTimeout(() => {
        setLeaving((current) => current.filter((entry) => entry !== id));
        dismissRef.current?.(id);
      }, wait + 20);
    });
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [leaving, motion]);

  const unread = unreadCount ?? items.filter((item) => !item.read).length;
  const actions = !readOnly && Boolean(onRead || onDismiss);
  const visible = items.filter((item) =>
    filter === "unread"
      ? !item.read || kept.includes(item.id)
      : filter === "all" || !kinds.some((kind) => kind.id === filter)
        ? true
        : item.kind === filter,
  );
  const groups = grouped
    ? days
        .map((day) => ({
          id: day.id,
          label: k(day.label) as string | null,
          items: visible.filter((item) => notificationDay(item.at, clock, timeZone) === day.id),
        }))
        .filter((group) => group.items.length > 0)
    : [{ id: "all", label: null, items: visible }];
  const reachable = visible.filter((item) => !leaving.includes(item.id));
  const focusId = reachable.some((item) => item.id === active) ? active : (reachable[0]?.id ?? null);

  const changeFilter = (next: string) => {
    if (controlledFilter === undefined) setOwnFilter(next);
    onFilterChange?.(next);
  };
  const setRead = (item: NotificationItem, read: boolean) => {
    if (read && filter === "unread") setKept((current) => (current.includes(item.id) ? current : [...current, item.id]));
    onRead?.(item.id, read);
  };
  const open = (item: NotificationItem) => {
    if (!item.read && !readOnly) setRead(item, true);
    onOpen?.(item);
  };
  const dismiss = (id: string) => {
    const root = rowsRoot.current;
    const row = root?.querySelector(`[data-notification-id="${CSS.escape(id)}"]`);
    /* Keyboard focus moves to the next row, or the one before, rather than falling out of the list. */
    if (row?.contains(document.activeElement)) {
      const targets = liveTargets(root);
      const index = targets.findIndex((target) => row.contains(target));
      (targets[index + 1] ?? targets[index - 1])?.focus();
    }
    if (motion === "off") onDismiss?.(id);
    else setLeaving((current) => (current.includes(id) ? current : [...current, id]));
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const targets = liveTargets(rowsRoot.current);
    if (targets.length === 0) return;
    const row = (event.target as HTMLElement).closest("[data-notification-id]");
    const index = row ? targets.findIndex((target) => row.contains(target)) : -1;
    const last = targets.length - 1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : event.key === "ArrowDown"
            ? Math.min(last, index + 1)
            : index < 0
              ? last
              : Math.max(0, index - 1);
    event.preventDefault();
    targets[next].focus();
  };

  const tabs: TabItem<string>[] = [
    { id: "all", label: k("All") },
    {
      id: "unread",
      name: unread ? fillKitCopy(k("Unread, {count}"), { count: unread }) : k("Unread"),
      label: (
        <span className="inline-flex items-center gap-1.5">
          {k("Unread")}
          {unread > 0 && (
            <Badge aria-hidden="true" className="h-4 min-w-4 justify-center px-1 tabular-nums">
              {unread > 99 ? "99+" : unread}
            </Badge>
          )}
        </span>
      ),
    },
    ...kinds.map((kind) => ({ id: kind.id, label: kind.label })),
  ];
  const kindLabel = kinds.find((kind) => kind.id === filter)?.label;
  const empty =
    filter === "unread"
      ? { icon: <CheckCheck />, title: k("All caught up") }
      : kindLabel
        ? { icon: <Bell />, title: fillKitCopy(k("No {kind}"), { kind: kindLabel.toLowerCase() }) }
        : { icon: <Bell />, title: k("No notifications yet") };

  const sectionsFor = (item: NotificationItem): MenuSection[] => [
    {
      id: "state",
      items: [
        ...(onRead
          ? [
              {
                id: "read",
                label: item.read ? k("Mark as unread") : k("Mark as read"),
                icon: item.read ? <CircleDot /> : <Check />,
                onSelect: () => setRead(item, !item.read),
              },
            ]
          : []),
        ...(onDismiss ? [{ id: "dismiss", label: k("Dismiss"), icon: <X />, onSelect: () => dismiss(item.id) }] : []),
      ],
    },
  ];

  const renderRow = (item: NotificationItem, first: boolean) => {
    const isLeaving = leaving.includes(item.id);
    const tabbable = item.id === focusId;
    const time = item.time ?? formatNotificationTime(item.at, clock, timeZone, locale, k);
    const stamp = new Date(timeOf(item.at));
    const content = (
      <>
        {item.actor ? (
          <PersonFace
            name={item.actor.name}
            src={item.actor.src}
            size="md"
            aria-hidden="true"
            role={undefined}
            className={cn(item.excerpt && "row-span-2")}
          />
        ) : (
          <span
            aria-hidden="true"
            className={cn("flex size-8 items-center justify-center [&>svg]:size-4 border border-line rounded-(--radius-inset) bg-surface text-muted-foreground", item.excerpt && "row-span-2")}
          >
            {item.icon ?? <Bell />}
          </span>
        )}
        <Clamp lines={1} className="type-small leading-5 text-[color-mix(in_oklch,var(--foreground)_60%,var(--muted-foreground))] font-normal group-data-unread/notification-item:text-foreground group-data-unread/notification-item:font-medium">
          {!item.read && <span className="sr-only">{k("Unread:")} </span>}
          {item.actor && (
            <>
              <strong className="text-foreground font-semibold">{item.actor.name}</strong>{" "}
            </>
          )}
          {typeof item.title === "string" ? <MathText text={item.title} /> : item.title}
        </Clamp>
        <span className="flex items-center gap-2 justify-self-end transition-[opacity] duration-(--motion-control-duration) ease-[ease] group-[:has(.notification-actions)]/notification-item:group-[:has(:focus-visible)]/notification-item:opacity-0 [@media(hover:_hover)]:group-[:has(.notification-actions)]/notification-item:group-hover/notification-item:opacity-0">
          <time
            dateTime={Number.isNaN(stamp.getTime()) ? undefined : stamp.toISOString()}
            title={Number.isNaN(stamp.getTime()) ? undefined : stamp.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", ...(timeZone ? { timeZone } : {}) }) + (timeZone ? ` ${timeZone}` : "")}
            suppressHydrationWarning
            className="muted whitespace-nowrap type-tiny tabular-nums"
          >
            {time}
          </time>
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full group-data-unread/notification-item:bg-hue-blue" />
        </span>
        {item.excerpt && (
          <Clamp lines={1} className="col-span-2 col-start-2 type-tiny leading-4.5 text-muted-foreground">
            {typeof item.excerpt === "string" ? <MathText text={item.excerpt} /> : item.excerpt}
          </Clamp>
        )}
      </>
    );
    const targetProps = {
      "data-notification-target": "",
      tabIndex: tabbable ? 0 : -1,
      onFocus: () => setActive(item.id),
      onClick: () => open(item),
      className: cn(
        "grid min-h-14 w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5 px-[max(10px,var(--radius-item))] rounded-(--radius-item) text-foreground align-start no-underline transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) group-[:has(:focus-visible)]/notification-item:bg-surface-hover group-data-[state=open]/notification-item:bg-surface-hover [@media(hover:_hover)]:group-hover/notification-item:bg-surface-hover",
        grouped && "scroll-mt-9",
      ),
    };
    const row = (
      <li
        key={item.id}
        data-notification-id={item.id}
        data-unread={item.read ? undefined : ""}
        data-leaving={isLeaving ? "" : undefined}
        inert={isLeaving}
        className="notification-item relative grid grid-cols-1 group/notification-item grid-rows-[1fr] [transition:grid-template-rows_var(--pane-motion-duration)_var(--motion-ease),opacity_var(--motion-fade-duration)_var(--motion-ease)] data-leaving:grid-rows-[0fr] data-leaving:opacity-0"
      >
        {/* The line between rows runs the panel's whole width: 4px past the row on each side, through the list's padding to the panel's edges, as every divider in a floating surface does. */}
        {!first && <span aria-hidden="true" className="pointer-events-none absolute top-0 -inset-x-1 z-1 h-0 border-t border-line transition-[opacity] duration-(--motion-control-duration) ease-[ease] group-[:has(:focus-visible)]/notification-item:opacity-0 [.notification-item:has(:focus-visible)+.notification-item_&]:opacity-0 [@media(hover:_hover)]:group-hover/notification-item:opacity-0 [@media(hover:_hover)]:[.notification-item:hover+.notification-item_&]:opacity-0" />}
        <div className="relative min-h-0 overflow-hidden">
          {item.href ? (
            <a href={item.href} {...targetProps}>
              {content}
            </a>
          ) : (
            <button type="button" {...targetProps}>
              {content}
            </button>
          )}
          {actions && (
            <div className="notification-actions absolute inset-y-0 inset-e-0 flex items-center gap-0.5 pe-1.5 ps-6 [border-start-end-radius:var(--radius-item)] [border-end-end-radius:var(--radius-item)] bg-[linear-gradient(to_right,transparent,var(--surface-hover)_20px)] bg-transparent opacity-0 pointer-events-none transition-[opacity] duration-(--motion-control-duration) ease-(--motion-ease) rtl:bg-[linear-gradient(to_left,transparent,var(--surface-hover)_20px)] rtl:bg-transparent group-[:has(:focus-visible)]/notification-item:opacity-100 group-[:has(:focus-visible)]/notification-item:pointer-events-auto [.notification-list_&]:[&_.button]:rounded-(--radius-inset)! [&_.button[data-variant=quiet]:hover:not(:disabled)]:bg-[color-mix(in_oklch,var(--surface-hover),var(--foreground)_8%)]! [@media(hover:_hover)]:group-hover/notification-item:opacity-100 [@media(hover:_hover)]:group-hover/notification-item:pointer-events-auto">
              {onRead && (
                <Tooltip content={item.read ? k("Mark as unread") : k("Mark as read")} labels>
                  <Button
                    variant="quiet"
                    icon
                    tabIndex={tabbable ? 0 : -1}
                    className="size-7 min-h-7 [&>svg]:size-3.5"
                    onClick={() => setRead(item, !item.read)}
                  >
                    {item.read ? <CircleDot /> : <Check />}
                  </Button>
                </Tooltip>
              )}
              {onDismiss && (
                <Tooltip content={k("Dismiss")} labels>
                  <Button variant="quiet" icon tabIndex={tabbable ? 0 : -1} className="size-7 min-h-7 [&>svg]:size-3.5" onClick={() => dismiss(item.id)}>
                    <X />
                  </Button>
                </Tooltip>
              )}
            </div>
          )}
        </div>
      </li>
    );
    return actions ? (
      <ContextMenu key={item.id} asChild label={k("Notification actions")} sections={sectionsFor(item)}>
        {row}
      </ContextMenu>
    ) : (
      row
    );
  };

  return (
    <div
      className={cn(
        "notification-list @container/notifications flex w-full min-h-0 min-w-0 flex-col [&_.scroll-fade]:[--scroll-fade:var(--notification-surface,var(--panel))]! [&_.button]:rounded-(--radius-item)!",
        framed && "overflow-hidden border border-line rounded-(--radius-popover) bg-panel",
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-1 px-2 pb-1.5 pt-2">
        <TabStrip
          size="sm"
          label={fillKitCopy(k("{name} filter"), { name: label })}
          items={tabs}
          value={filter}
          onChange={changeFilter}
          controls={panelId}
          className="min-w-0"
        />
        <span className="min-w-2 flex-1" />
        {/* Mark all read drops its words under 340px, so its Tooltip is its name at every width. */}
        {!readOnly && onReadAll && unread > 0 && (
          <Tooltip content={k("Mark all read")} labels>
            <Button
              variant="quiet"
              className="h-7 min-h-7 gap-1.5 px-2 type-tiny [&>svg]:size-3.5"
              onClick={() => {
                setKept([]);
                onReadAll();
              }}
            >
              <CheckCheck />
              <span className="hidden @min-[340px]/notifications:inline">{k("Mark all read")}</span>
            </Button>
          </Tooltip>
        )}
        {onSettings && (
          <Tooltip content={k("Notification settings")} labels>
            <Button variant="quiet" icon className="size-7 min-h-7 [&>svg]:size-3.5" onClick={onSettings}>
              <Settings />
            </Button>
          </Tooltip>
        )}
      </div>
      <div aria-hidden="true" className="h-0 shrink-0 border-t border-line" />
      <ScrollFade className={cn("min-h-0 flex-1", bodyClassName)} innerClassName="px-1 pb-1">
        <div
          ref={rowsRoot}
          role="tabpanel"
          id={panelId}
          aria-labelledby={`${panelId}-tab-${filter}`}
          aria-busy={loading || undefined}
          onKeyDown={onKeyDown}
        >
          {loading ? (
            <div role="status" aria-label={fillKitCopy(k("Loading {name}"), { name: label.toLowerCase() })} className="flex flex-col pt-1">
              {["w-3/4", "w-2/3", "w-4/5", "w-1/2"].map((width, index) => (
                <div
                  key={width}
                  className="grid min-h-14 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 py-2.5 px-[max(10px,var(--radius-item))] rounded-(--radius-item) text-foreground align-start no-underline transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) group-[:has(:focus-visible)]/notification-item:bg-surface-hover group-data-[state=open]/notification-item:bg-surface-hover [@media(hover:_hover)]:group-hover/notification-item:bg-surface-hover"
                >
                  <Skeleton className="size-8 rounded-full!" />
                  <span className="flex flex-col gap-2">
                    <Skeleton className={cn("h-3", width)} />
                    <Skeleton className={cn("h-2.5", index % 2 ? "w-2/5" : "w-3/5")} />
                  </span>
                </div>
              ))}
            </div>
          ) : failure ? (
            <EmptyState
              icon={<CircleAlert />}
              title={fillKitCopy(k("{name} could not be read"), { name: label })}
              description={failure.message}
              className="py-10 [&_.empty-state-tile]:p-3 [&_.empty-state-tile>svg]:size-5 border-0! [&_.empty-state-tile]:rounded-(--radius-card)!"
              action={
                <Button variant="quiet" className="h-8 min-h-8" onClick={failure.onRetry}>
                  {k("Retry")}
                </Button>
              }
            />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={empty.icon}
              title={empty.title}
              description={filter === "all" && items.length === 0 ? emptyDescription : undefined}
              className="py-10 [&_.empty-state-tile]:p-3 [&_.empty-state-tile>svg]:size-5 border-0! [&_.empty-state-tile]:rounded-(--radius-card)!"
              action={
                filter !== "all" && items.length > 0 ? (
                  <Button variant="quiet" className="h-8 min-h-8" onClick={() => changeFilter("all")}>
                    {k("Show all")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            groups.map((group) => (
              <section key={group.id} aria-labelledby={group.label ? `${panelId}-${group.id}` : undefined}>
                {group.label && (
                  <h3 id={`${panelId}-${group.id}`} className="sticky top-0 z-10 pb-1 pt-2.5 type-tiny font-medium px-[max(10px,var(--radius-item))] bg-[var(--notification-surface,var(--panel))] text-muted-foreground">
                    {group.label}
                  </h3>
                )}
                <ul aria-label={group.label ? undefined : label} className={cn("flex flex-col", !group.label && "pt-1")}>
                  {group.items.map((item, index) => renderRow(item, index === 0))}
                </ul>
              </section>
            ))
          )}
          {!loading && hasMore && onLoadMore && (
            <div className="flex justify-center px-2 pb-1 pt-2">
              <BusyButton
                variant="quiet"
                className="h-8 min-h-8 type-small"
                state={loadingMore ? "busy" : "idle"}
                busyLabel={k("Loading older notifications")}
                onClick={() => {
                  loadPressed.current = true;
                  onLoadMore();
                }}
              >
                {k("Show older")}
              </BusyButton>
            </div>
          )}
        </div>
      </ScrollFade>
      {footer && (
        <>
          <div aria-hidden="true" className="h-0 shrink-0 border-t border-line" />
          <div className="shrink-0 p-1">{footer}</div>
        </>
      )}
    </div>
  );
}

const POPOVER_WIDTH = 380;
const POPOVER_MAX_HEIGHT = 520;
const EDGE = 8;
const OFFSET = 6;
const NARROW = 640;

/* Anchors the panel under the bell, end-aligned to it, kept 8px inside the width of the bell's region (its page, or the preview viewport) and the height of the stage (or the window), and flipped above when there is clearly more room there. A component preview is only as tall as its content, so the region bounds the panel's width, never its height. */
function placePopover(trigger: HTMLElement, panel: HTMLElement, host: HTMLElement | null, align: "start" | "end" = "end") {
  const region = regionBounds(trigger, host);
  const screen = regionBounds(null, host);
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(POPOVER_WIDTH, region.width - EDGE * 2);
  const rtl = getComputedStyle(trigger).direction === "rtl";
  /* `end`: the panel's far edge lines up with the bell's (a bell at a header's end); `start`: its near edge does, so its top corner sits under the bell (a bell in a left sidebar). */
  const preferred = align === "start" ? (rtl ? rect.right - width : rect.left) : rtl ? rect.left : rect.right - width;
  const left = Math.min(Math.max(preferred, region.left + EDGE), region.right - EDGE - width);
  const below = screen.bottom - rect.bottom - OFFSET - EDGE;
  const above = rect.top - screen.top - OFFSET - EDGE;
  const up = below < 280 && above > below;
  panel.style.width = `${Math.round(width)}px`;
  panel.style.left = `${Math.round(left)}px`;
  panel.style.maxHeight = `${Math.round(Math.max(160, Math.min(POPOVER_MAX_HEIGHT, up ? above : below)))}px`;
  if (up) {
    panel.style.top = "auto";
    panel.style.bottom = `${Math.round(document.documentElement.clientHeight - rect.top + OFFSET)}px`;
  } else {
    panel.style.bottom = "auto";
    panel.style.top = `${Math.round(rect.bottom + OFFSET)}px`;
  }
  panel.dataset.side = up ? "top" : "bottom";
  panel.dataset.align = align === "start" ? (rtl ? "end" : "start") : rtl ? "start" : "end";
}

export type NotificationBellProps = Omit<NotificationListProps, "framed" | "className" | "bodyClassName" | "footer"> & {
  className?: string;
  /* Which edge of the bell the panel lines up with: `end` (the default) for a bell at a header's end, `start` for a bell in a left sidebar, so the panel opens under it toward the page. */
  align?: "start" | "end";
  /* A footer link to the full notifications page. */
  viewAll?: { href?: string; onSelect?: () => void };
  /* Called once the bell is on the page. A database feed (lib/notifications.ts) reads its rows then, so nothing is read while no bell shows, as when the reader is signed out. */
  onShown?: () => void;
};

/** A quiet bell with the unread count. Opens the list in a popover anchored to it, or in a bottom sheet when its region is narrower than 640px. */
export function NotificationBell({
  className,
  align = "end",
  viewAll,
  label: labelProp,
  onOpen,
  onSettings,
  onShown,
  ...list
}: NotificationBellProps) {
  const shown = useEffectEvent(() => onShown?.());
  useEffect(() => {
    shown();
  }, []);
  const panelId = useId();
  const k = useKitCopy();
  const label = labelProp ?? k("Notifications");
  const host = useStageHost();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const keyboard = useRef(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const unread = list.unreadCount ?? list.items.filter((item) => !item.read).length;
  const name = unread ? fillKitCopy(k("{name}, {count} unread"), { name: label, count: unread }) : label;

  /* Follow the bell while open: the page or the preview may scroll or resize under the panel. Scrolling inside the panel is not a reason to move it. */
  useEffect(() => {
    if (!popoverOpen) return;
    let frame = 0;
    const update = (event: Event) => {
      if (event.target instanceof Node && panel.current?.contains(event.target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (trigger.current && panel.current) placePopover(trigger.current, panel.current, host?.current ?? null, align);
      });
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [popoverOpen, host]);

  const close = () => {
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
    setSheetOpen(false);
  };
  const openItem = (item: NotificationItem) => {
    onOpen?.(item);
    close();
  };
  const openSettings = onSettings
    ? () => {
        close();
        onSettings();
      }
    : undefined;
  const footer = viewAll
    ? viewAll.href
      ? (
          <a
            href={viewAll.href}
            data-control="button"
            data-variant="quiet"
            className="button inline-flex h-8 w-full items-center justify-center px-3 type-small no-underline"
            onClick={() => {
              viewAll.onSelect?.();
              close();
            }}
          >
            {k("View all notifications")}
          </a>
        )
      : (
          <Button
            variant="quiet"
            className="h-8 min-h-8 w-full type-small no-underline"
            onClick={() => {
              viewAll.onSelect?.();
              close();
            }}
          >
            {k("View all notifications")}
          </Button>
        )
    : undefined;
  const shared = { ...list, label, onOpen: openItem, onSettings: openSettings };

  return (
    <>
      {/* The name carries the unread count, so the Tooltip only describes the bell. */}
      <Tooltip content={label}>
      <Button
        ref={trigger}
        variant="quiet"
        icon
        popoverTarget={panelId}
        aria-haspopup="dialog"
        aria-expanded={popoverOpen || sheetOpen}
        aria-label={name}
        className={cn("relative group/notification-bell aria-expanded:bg-surface-hover! aria-expanded:text-foreground!", className)}
        onClick={(event) => {
          keyboard.current = event.detail === 0;
          /* Narrow means the page the bell sits in, not the window: a phone-width preview inside a wide window gets the sheet. */
          if (regionBounds(trigger.current, host?.current ?? null).width < NARROW) {
            /* Canceling the click stops the popover target from toggling; the sheet opens instead. */
            event.preventDefault();
            setSheetOpen(true);
          }
        }}
      >
        <Bell />
        {/* The count starts at the bell's center line and rises above it, so it sits on the bell's shoulder and never covers the bell. */}
        {unread > 0 && (
          <Badge
            key={unread > 9 ? "many" : unread}
            aria-hidden="true"
            className="pointer-events-none absolute start-[55%] -top-0.5 h-3.5 min-w-3.5 justify-center px-[3px] tabular-nums leading-none rounded-full! bg-accent! text-on-accent! text-[9px]! shadow-[0_0_0_2px_var(--notification-ring,var(--panel))] [animation:notification-count-pop_var(--motion-fade-duration)_var(--motion-ease)] group-hover/notification-bell:[--notification-ring:var(--surface-hover)] group-aria-expanded/notification-bell:[--notification-ring:var(--surface-hover)] motion-reduced:[animation-name:notification-count-fade]"
          >
            {unread > 9 ? "9+" : unread}
          </Badge>
        )}
      </Button>
      </Tooltip>
      <dialog
        ref={panel}
        id={panelId}
        popover="auto"
        aria-label={label}
        tabIndex={-1}
        className="notification-popover fixed inset-auto m-0 flex-col overflow-hidden p-0 open:flex bg-(--popover) glass text-foreground border border-line rounded-(--radius-popover) shadow-(--popover-shadow) backdrop:hidden [--notification-surface:var(--popover)] [transform-origin:top_right] [transition:opacity_var(--motion-fade-duration)_var(--motion-ease),translate_var(--motion-fade-duration)_var(--motion-ease),scale_var(--motion-fade-duration)_var(--motion-ease),display_var(--motion-fade-duration)_allow-discrete,overlay_var(--motion-fade-duration)_allow-discrete] data-[align=start]:[transform-origin:top_left] data-[side=top]:[transform-origin:bottom_right] [&:not(:popover-open)]:opacity-0 [&:not(:popover-open)]:[translate:0_calc(-0.5_*_var(--motion-distance))] [&:not(:popover-open)]:[scale:0.98] starting:[&:popover-open]:opacity-0 starting:[&:popover-open]:[translate:0_calc(-0.5_*_var(--motion-distance))] starting:[&:popover-open]:[scale:0.98] [:root[data-motion=reduced]_&]:[scale:none] focus-visible:outline-none"
        onBeforeToggle={(event) => {
          if (event.newState === "open" && trigger.current && panel.current)
            placePopover(trigger.current, panel.current, host?.current ?? null, align);
        }}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setPopoverOpen(opened);
          if (!opened) return;
          /* Opened from the keyboard, focus lands on the first row; from the pointer, on the panel, so the arrows still work without a ring on a row. */
          requestAnimationFrame(() => {
            const node = panel.current;
            if (!node?.matches(":popover-open")) return;
            const first = node.querySelector<HTMLElement>(`${TARGET}[tabindex="0"]`);
            if (keyboard.current && first) first.focus();
            else node.focus({ preventScroll: true });
          });
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          const targets = liveTargets(event.currentTarget);
          if (targets.length === 0) return;
          if (event.key === "ArrowDown" || event.key === "Home") {
            event.preventDefault();
            targets[0].focus();
          } else if (event.key === "ArrowUp" || event.key === "End") {
            event.preventDefault();
            targets[targets.length - 1].focus();
          }
        }}
        onBlur={(event) => {
          /* Tabbing out of the panel closes it; a click elsewhere is the popover's own light dismiss. */
          const next = event.relatedTarget;
          if (next instanceof Node && !event.currentTarget.contains(next) && next !== trigger.current)
            event.currentTarget.hidePopover();
        }}
      >
        <NotificationList {...shared} className="min-h-0 flex-1" bodyClassName="min-h-60" footer={footer} />
      </dialog>
      <Drawer open={sheetOpen} onClose={() => setSheetOpen(false)} title={label} footer={footer}>
        <NotificationList {...shared} className="min-h-0 flex-1" />
      </Drawer>
    </>
  );
}
