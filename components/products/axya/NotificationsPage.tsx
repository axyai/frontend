"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@razzui/ui/buttons/Button";
import { NotificationList, type NotificationItem } from "@/components/feedback/Notifications";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { ListPageHeader } from "@/components/products/axya/ListPage";
import { AxyaShell } from "@/components/products/axya/Shell";
import type { NotificationCategory } from "@/lib/api/notifications";
import { CATEGORY_LABELS, itemOf } from "@/lib/notifications";
import { pageFeed } from "@/lib/axya/Notifications";
import { entryHref } from "@/lib/navigation";

/* Every notification the person has, in full: a rail of what they are about (everything, or one kind of thing at a time, read from the server so older rows of that kind come too), and the list itself, unread first (a mention above a message) and grouped by day, each row opening the exact place it is about and marked read as it opens, with Mark all read, dismiss, and Show older. On a phone the rail becomes one scrolling row above the list. Loading, nothing yet, nothing of one kind, and a refusal with Retry are the list's own states; new rows arrive live. */

const ORDER: NotificationCategory[] = ["mentions", "messages", "comments", "sharing", "papers", "library", "runs", "review", "plan", "trash", "security"];

const railItem =
  "sidebar-nav-item flex min-h-8 shrink-0 items-center gap-2 px-2.5 py-1.5 [&>svg]:size-4 [&>svg]:text-muted-foreground data-[selected=true]:[&>svg]:text-foreground bg-transparent text-foreground rounded-(--radius) type-small whitespace-nowrap transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover data-[selected=true]:bg-surface-hover data-[selected=true]:font-semibold";

function NotificationsView() {
  const router = useRouter();
  const state = pageFeed.useFeed();
  useEffect(() => {
    pageFeed.start();
  }, []);
  const links = new Map(state.rows.map((row) => [row.id, row.link]));
  const open = (item: NotificationItem) => {
    const link = links.get(item.id);
    if (link) router.push(link);
  };
  const category = state.category;
  const failed = state.status === "error";
  const label = category ? CATEGORY_LABELS[category] : null;
  const unreadHere = state.rows.filter((row) => !row.read).length;
  const choose = (next: NotificationCategory | null) => pageFeed.setCategory(next);
  return (
    <ScrollFade className="h-full" surface="background">
      <div className="@container/notifications-page relative mx-auto w-full max-w-300 px-4 pt-8 pb-20 @min-[720px]/content:px-8">
        <ListPageHeader
          title="Notifications"
          description="Each one opens the exact place it is about."
          count={state.status === "ready" ? (state.unread > 0 ? `${state.unread.toLocaleString("en-US")} unread` : "All read") : undefined}
        />
        <p className="sr-only" aria-live="polite">
          {state.status !== "ready" ? "" : state.unread > 0 ? `${state.unread.toLocaleString("en-US")} unread` : "All read"}
        </p>
        <div className="mt-6 grid grid-cols-1 gap-6 @min-[880px]/content:mt-8 @min-[880px]/content:grid-cols-[208px_minmax(0,1fr)] @min-[880px]/content:gap-12">
          <nav aria-label="Show notifications about" className="-mx-4 min-w-0 overflow-x-auto border-b border-line px-4 pb-3 [scrollbar-width:none] @min-[640px]/content:-mx-8 @min-[640px]/content:px-8 @min-[880px]/content:sticky @min-[880px]/content:top-8 @min-[880px]/content:mx-0 @min-[880px]/content:self-start @min-[880px]/content:overflow-visible @min-[880px]/content:border-0 @min-[880px]/content:px-0 @min-[880px]/content:pb-0">
            <div className="flex w-max gap-1 @min-[880px]/content:w-full @min-[880px]/content:flex-col @min-[880px]/content:gap-0.5">
              <button type="button" className={railItem} data-selected={category === null || undefined} aria-current={category === null ? "true" : undefined} onClick={() => choose(null)}>
                Everything
              </button>
              {ORDER.map((id) => (
                <button key={id} type="button" className={railItem} data-selected={category === id || undefined} aria-current={category === id ? "true" : undefined} onClick={() => choose(id)}>
                  {CATEGORY_LABELS[id]}
                </button>
              ))}
            </div>
          </nav>
          <section aria-label={label ? `${label} notifications` : "All notifications"} className="min-w-0">
            <NotificationList
              framed
              grouped
              label={label ? `${label} notifications` : "Notifications"}
              items={failed ? [] : state.rows.map(itemOf)}
              kinds={category ? [{ id: category, label: CATEGORY_LABELS[category] }] : []}
              filter={category ?? undefined}
              onFilterChange={(next) => {
                if (next === "all") choose(null);
              }}
              loading={state.status === "loading" || state.status === "idle"}
              unreadCount={category ? unreadHere : state.unread}
              onOpen={open}
              onRead={pageFeed.markRead}
              onDismiss={pageFeed.dismiss}
              hasMore={state.nextOffset !== null}
              onLoadMore={() => void pageFeed.loadMore()}
              loadingMore={state.loadingMore}
              failure={failed ? { message: state.error ?? "Notifications could not be read.", onRetry: pageFeed.retry } : undefined}
              emptyDescription={category ? undefined : "Mentions, comments, and messages in chats you share show here."}
              bodyClassName="min-h-80"
            />
          </section>
        </div>
      </div>
    </ScrollFade>
  );
}

/* The page's actions in the shell's top bar, as on every list page: the notification settings, and Mark all read (or the kind shown). */
function NotificationsActions() {
  const router = useRouter();
  const state = pageFeed.useFeed();
  const category = state.category;
  const label = category ? CATEGORY_LABELS[category] : null;
  const unreadHere = state.rows.filter((row) => !row.read).length;
  return (
    <>
      <Button variant="quiet" onClick={() => router.push(entryHref("axya-settings", "notifications"))}>
        Settings
      </Button>
      <Button variant="primary" disabled={state.status !== "ready" || (category ? unreadHere === 0 : state.unread === 0)} onClick={pageFeed.readAll}>
        {label ? `Mark ${label.toLowerCase()} read` : "Mark all read"}
      </Button>
    </>
  );
}

export function AxyaNotificationsPage() {
  return (
    <AxyaShell active="notifications" actions={<NotificationsActions />}>
      <NotificationsView />
    </AxyaShell>
  );
}
