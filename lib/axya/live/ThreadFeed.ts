import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import type { ReferenceSource } from "@razzui/ui/content/References";
import { addSibling, append, appendUnder, mergeRows, removeLeaf, removeNode, select, updateMessage, type MessageTree } from "../MessageTree";

/* What happens to a chat's thread from elsewhere (another person in a shared chat, a reconnect's catch-up), as changes ChatPanel applies to its tree. A change for a row the thread already has updates it in place, so nothing shows twice; a reply someone else asked for appears as an "Axya is answering" row and fills in as it is written; text that arrives out of order waits for the finished reply. Pure functions over the immutable tree. */

export type ThreadChange =
  | { kind: "message"; message: ChatMessage; clientId?: string | null }
  | { kind: "reply-start"; question: string; askedBy: string }
  | { kind: "reply-sources"; question: string; sources: ReferenceSource[] }
  | { kind: "reply-text"; question: string; offset: number; delta: string }
  | { kind: "reply-end"; question: string; message: ChatMessage | null; outcome: "complete" | "stopped" | "failed"; error?: string }
  | { kind: "edited"; rowId: string; text: string }
  | { kind: "deleted"; rowId: string }
  /* Deleted messages put back (Undo): a question with the replies deleted with it, or one reply. They return to where they were by when they were sent. */
  | { kind: "restored"; messages: ChatMessage[] }
  /* The newest stored messages, read again over HTTP after the page was disconnected: each is added or brought up to date, and a stored message the page shows from within the window (as new as the oldest of them, or any age when `whole`) that is not among them was deleted while the page was away. */
  | { kind: "window"; messages: ChatMessage[]; whole: boolean };

export type ThreadFeed = { subscribe: (listener: (change: ThreadChange) => void) => () => void };

/* The node of a reply being written for someone else, by its question's row. */
export const remoteReplyId = (question: string) => `live:${question}`;

/* The node holding a stored row: by its row id, or by the id the browser gave it when it was sent from here. */
export function nodeOfRow(tree: MessageTree, rowId: string, clientId?: string | null): string | null {
  if (tree.nodes[rowId]?.message) return rowId;
  for (const node of Object.values(tree.nodes)) {
    const message = node.message;
    if (!message) continue;
    if (message.rowId === rowId || (clientId && message.clientId === clientId)) return node.id;
  }
  return null;
}

/* A reply goes under its question: beside the replies already there (another version, made current), or as the first. */
function placeReply(tree: MessageTree, questionNode: string, reply: ChatMessage): MessageTree {
  const question = tree.nodes[questionNode];
  if (!question) return append(tree, reply);
  if (question.children.length > 0) return addSibling(tree, question.children[Math.min(question.active, question.children.length - 1)], reply);
  return appendUnder(tree, questionNode, reply);
}

/* Applies one change. `streaming` is the node this page is writing itself (its own reply), which nothing from elsewhere may touch. */
export function applyThreadChange(tree: MessageTree, change: ThreadChange, streaming: string | null = null): MessageTree {
  switch (change.kind) {
    case "message": {
      const { message } = change;
      const rowId = message.rowId ?? message.id;
      const existing = nodeOfRow(tree, rowId, change.clientId);
      if (existing) {
        if (existing === streaming) return tree;
        return updateMessage(tree, existing, (current) => ({ ...current, ...message, id: current.id, clientId: current.clientId, answering: undefined, status: undefined, failure: message.failure }));
      }
      if (message.role === "user") return append(tree, message);
      const placeholder = message.parentRowId ? remoteReplyId(message.parentRowId) : null;
      if (placeholder && tree.nodes[placeholder]) return updateMessage(tree, placeholder, (current) => ({ ...current, ...message, id: current.id, answering: undefined }));
      const question = message.parentRowId ? nodeOfRow(tree, message.parentRowId) : null;
      return question ? placeReply(tree, question, message) : append(tree, message);
    }
    case "reply-start": {
      const id = remoteReplyId(change.question);
      if (tree.nodes[id]) return tree;
      const question = nodeOfRow(tree, change.question);
      if (!question) return tree;
      /* This page is writing this question's reply itself: after a reconnect the server tells it where its own reply stands, which it already shows. */
      if (streaming && tree.nodes[streaming]?.parent === question) return tree;
      return placeReply(tree, question, { id, role: "assistant", text: "", answering: change.askedBy, parentRowId: change.question });
    }
    case "reply-sources":
      return updateMessage(tree, remoteReplyId(change.question), (current) => ({ ...current, sources: change.sources.length ? change.sources : undefined }));
    case "reply-text": {
      const id = remoteReplyId(change.question);
      const current = tree.nodes[id]?.message;
      if (!current || !current.answering) return tree;
      const have = current.text.length;
      if (change.offset > have || change.offset + change.delta.length <= have) return tree;
      return updateMessage(tree, id, (message) => ({ ...message, text: message.text + change.delta.slice(have - change.offset) }));
    }
    case "reply-end": {
      const id = remoteReplyId(change.question);
      if (!tree.nodes[id]) return change.message ? applyThreadChange(tree, { kind: "message", message: change.message }, streaming) : tree;
      if (change.message) return updateMessage(tree, id, (current) => ({ ...current, ...change.message!, id: current.id, answering: undefined }));
      const current = tree.nodes[id]?.message;
      if (change.outcome === "stopped" && !current?.text) return removeLeaf(tree, id);
      return updateMessage(tree, id, (message) => ({ ...message, answering: undefined, outcome: change.outcome === "complete" ? undefined : change.outcome, failure: change.outcome === "failed" ? change.error || "The reply did not finish." : undefined }));
    }
    case "edited": {
      const node = nodeOfRow(tree, change.rowId);
      return node && node !== streaming ? updateMessage(tree, node, (current) => ({ ...current, text: change.text })) : tree;
    }
    case "deleted": {
      const node = nodeOfRow(tree, change.rowId);
      if (!node || node === streaming) return tree;
      /* A reply deleted on purpose leaves its question standing: the question remembers, so the thread does not call the reply unsaved. */
      const asked = tree.nodes[node]?.message?.role === "assistant" ? tree.nodes[node]?.parent : null;
      const marked = asked && tree.nodes[asked]?.message?.role === "user" ? updateMessage(tree, asked, (question) => ({ ...question, replyDeleted: true })) : tree;
      return removeNode(marked, node);
    }
    case "restored": {
      const missing = change.messages.filter((message) => !nodeOfRow(tree, message.rowId ?? message.id));
      if (!missing.length) return tree;
      let next = mergeRows(tree, missing);
      /* A reply back as its question's newest version is the one the rest of the thread follows, as it was before it was deleted, so it is current again. */
      for (const message of missing) {
        const node = message.role === "assistant" ? next.nodes[message.id] : undefined;
        const question = node?.parent ? next.nodes[node.parent] : undefined;
        if (question && question.children.at(-1) === message.id) next = select(next, message.id, question.children.length - 1);
      }
      return next;
    }
    case "window": {
      let next = tree;
      for (const message of change.messages) next = applyThreadChange(next, { kind: "message", message }, streaming);
      const kept = new Set(change.messages.map((message) => message.rowId ?? message.id));
      const oldest = change.messages.reduce<string | null>((min, message) => (message.createdAt && (!min || message.createdAt < min) ? message.createdAt : min), null);
      for (const node of Object.values(next.nodes)) {
        const message = node.message;
        if (!message?.stored || !message.rowId || kept.has(message.rowId) || node.id === streaming || message.answering) continue;
        const inWindow = change.whole || (oldest !== null && message.createdAt !== undefined && message.createdAt >= oldest);
        if (inWindow) next = removeNode(next, node.id);
      }
      return next;
    }
  }
}
