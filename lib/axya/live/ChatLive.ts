"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import type { ReferenceSource } from "@razzui/ui/content/References";
import type { MessageRow } from "@/lib/api/messages";
import type { StreamSource } from "@/lib/api/stream";
import { listMessages, messageOf } from "@/lib/axya/AxyaApi";
import { useLive, type LiveEvent, type LiveSnapshot, type LiveConnection } from "@/lib/axya/live/LiveConnection";
import type { ThreadChange, ThreadFeed } from "@/lib/axya/live/ThreadFeed";
import type { MessageDto } from "@/lib/dto/axya";

/* A chat page's side of the live connection: the thread's changes from elsewhere as a ThreadFeed for ChatPanel (messages, replies as they are written, edits, deletions, and a reconnect's catch-up), the chat's own changes (a rename, a deletion) for the page, and "is typing" from the composer. The page maps rows to turns exactly as it maps a loaded history (`toMessage`), so a message that arrived live and one read on reload look the same. */

export type ChatLiveHandlers = {
  /* A stored row as a turn of the thread, the same mapping the page's history uses. */
  toMessage: (dto: MessageDto) => ChatMessage;
  toSource: (source: StreamSource) => ReferenceSource;
  onRenamed?: (title: string) => void;
  onDeleted?: () => void;
  /* After a reconnect: the page reads again what it shows besides the thread (the title, the papers, the panels). */
  onReconnected?: () => void;
};

/* How many of the newest messages are read again after a reconnect: what the page most likely shows. */
const REREAD = 30;

export function useChatLive(chatId: string | null, handlers: ChatLiveHandlers): { snapshot: LiveSnapshot; connection: LiveConnection | null; feed: ThreadFeed; apply: (change: ThreadChange) => void; noteNewest: (rowId: string | null) => void; typing: (draft: string) => void } {
  const { connection, snapshot } = useLive(chatId);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  /* The newest stored message the page has, and when it read the thread, for the catch-up after a reconnect. */
  const newest = useRef<string | null>(null);
  const readAt = useRef<string | null>(null);
  const [listeners] = useState(() => new Set<(change: ThreadChange) => void>());
  const [feed] = useState<ThreadFeed>(() => ({
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  }));

  useEffect(() => {
    if (!connection) return;
    readAt.current ??= new Date(Date.now() - 5_000).toISOString();
    connection.setPosition(() => ({ after: newest.current, since: readAt.current }));
    const emit = (change: ThreadChange) => listeners.forEach((listener) => listener(change));
    /* The first welcome is the page's own start; each after it follows a gap, in which messages may have been edited or deleted and the chat renamed, its papers and panels changed. The server's catch-up brings only new messages, so the page reads the newest messages again over HTTP and reconciles them (ThreadFeed's "window"), and the rest of what it shows is read again too. */
    let welcomes = connection.current.state === "live" || connection.current.state === "reconnecting" ? 1 : 0;
    let rereading: AbortController | null = null;
    const reread = () => {
      rereading?.abort();
      const controller = new AbortController();
      rereading = controller;
      listMessages(connection.chatId, { limit: REREAD }, controller.signal).then(
        (page) => {
          if (controller.signal.aborted) return;
          const messages = page.messages.map((dto) => {
            if (dto.role === "user" || dto.role === "assistant") newest.current = dto.id;
            return latest.current.toMessage(dto);
          });
          emit({ kind: "window", messages, whole: !page.hasEarlier });
        },
        () => undefined,
      );
      latest.current.onReconnected?.();
    };
    const offWelcome = connection.onWelcome(() => {
      welcomes += 1;
      if (welcomes > 1) reread();
    });
    const turn = (row: unknown) => {
      const dto = messageOf(row as MessageRow);
      if (dto.role === "user" || dto.role === "assistant") newest.current = dto.id;
      return latest.current.toMessage(dto);
    };
    const offEvents = connection.on((event: LiveEvent) => {
      switch (event.type) {
        case "message.created":
        case "message.updated":
          emit({ kind: "message", message: turn(event.message), clientId: (event.client_message_id as string | null | undefined) ?? null });
          return;
        case "catchup":
          for (const row of (event.messages as unknown[]) ?? []) emit({ kind: "message", message: turn(row) });
          return;
        case "message.deleted":
          emit({ kind: "deleted", rowId: String(event.message_id) });
          return;
        case "message.restored":
          emit({ kind: "restored", messages: ((event.messages as unknown[]) ?? []).map(turn) });
          return;
        case "reply.started":
          emit({ kind: "reply-start", question: String(event.user_message_id), askedBy: String((event.asked_by as { name?: string } | undefined)?.name ?? "someone") });
          return;
        case "reply.sources":
          emit({ kind: "reply-sources", question: String(event.user_message_id), sources: ((event.sources as StreamSource[]) ?? []).map((source) => latest.current.toSource(source)) });
          return;
        case "reply.text":
          emit({ kind: "reply-text", question: String(event.user_message_id), offset: Number(event.offset), delta: String(event.delta ?? "") });
          return;
        case "reply.finished":
          emit({ kind: "reply-end", question: String(event.user_message_id), message: event.message ? turn(event.message) : null, outcome: (event.outcome as "complete" | "stopped" | "failed") ?? "complete", error: typeof event.error === "string" ? event.error : undefined });
          return;
        case "chat.updated": {
          const title = (event.chat as { title?: string } | undefined)?.title;
          if (title) latest.current.onRenamed?.(title);
          return;
        }
        case "chat.deleted":
          latest.current.onDeleted?.();
          return;
      }
    });
    return () => {
      rereading?.abort();
      offWelcome();
      offEvents();
    };
  }, [connection, listeners]);

  return {
    snapshot,
    connection,
    feed,
    /* A change this page made itself (a message it deleted or put back), applied at once without waiting for the connection to say so. */
    apply: (change) => listeners.forEach((listener) => listener(change)),
    noteNewest: (rowId) => {
      if (rowId) newest.current = rowId;
    },
    typing: (draft) => {
      if (!connection) return;
      if (draft.trim()) connection.typing();
      else connection.stopTyping();
    },
  };
}
