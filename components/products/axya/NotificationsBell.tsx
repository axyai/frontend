"use client";

import { useRouter } from "next/navigation";
import { NotificationBell, type NotificationItem } from "@/components/feedback/Notifications";
import { entryHref } from "@/lib/navigation";
import { itemOf } from "@/lib/notifications";
import { bellFeed } from "@/lib/axya/Notifications";

/* The bell in the app's header: the person's newest notifications, unread first (a mention above a message), grouped by day, each opening the exact place it is about (the chat at the message, the paper at the page of the comment, the project, the trash, the settings) and marked read as it opens. Read all, dismiss, Show older, a link to settings, and View all lead where they say. Its states are the list's own: loading rows shaped like the content, nothing yet, and a refusal with Retry. New rows arrive live from every tab and device (lib/notifications.ts). */
export function AxyaNotificationBell({ align }: { align?: "start" | "end" } = {}) {
  const router = useRouter();
  const state = bellFeed.useFeed();
  const links = new Map(state.rows.map((row) => [row.id, row.link]));
  const open = (item: NotificationItem) => {
    const link = links.get(item.id);
    if (link) router.push(link);
  };
  const failed = state.status === "error";
  return (
    <NotificationBell
      align={align}
      items={failed ? [] : state.rows.map(itemOf)}
      grouped
      emptyDescription="Messages, mentions, and comments in what you share arrive here as they happen."
      loading={state.status === "loading" || state.status === "idle"}
      unreadCount={state.unread}
      onShown={bellFeed.start}
      onOpen={open}
      onRead={bellFeed.markRead}
      onReadAll={bellFeed.readAll}
      onDismiss={bellFeed.dismiss}
      hasMore={state.nextOffset !== null}
      onLoadMore={() => void bellFeed.loadMore()}
      loadingMore={state.loadingMore}
      onSettings={() => router.push(entryHref("axya-settings", "notifications"))}
      viewAll={{ onSelect: () => router.push(entryHref("axya-notifications")) }}
      failure={failed ? { message: state.error ?? "Notifications could not be read.", onRetry: bellFeed.retry } : undefined}
    />
  );
}
