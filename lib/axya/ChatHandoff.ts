"use client";

import { navigateAxya, startAxyaChat } from "@/lib/axya/SidebarState";

/* Starting a chat from a composer that is not a chat yet (Home, a project): the chat is created on the backend with a title made from the first words of the message, then its page opens and sends the message itself, so the question and its reply stream where they belong. The message waits here, in module memory, for that page to take it once. */

const waiting = new Map<string, string>();

/* A chat's title from its first message: the words after any slash commands, whole (up to 200 letters, ending on a word). Never cut short with an ellipsis: the lists and the header clip a title to their own width, and a stored cut could never be undone. */
export function titleFromMessage(text: string) {
  const clean = text
    .split("\n")
    .filter((line) => !/^\/\S+/.test(line.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "New chat";
  return clean.length > 200 ? clean.slice(0, 200).replace(/\s+\S*$/, "") : clean;
}

/* Creates the chat and opens it; rejects with the server's sentence, leaving the composer as it was. */
export async function startChatWithMessage(text: string, projectId?: string) {
  const chat = await startAxyaChat(titleFromMessage(text), projectId);
  waiting.set(chat.id, text);
  navigateAxya("chat", chat.id);
  return chat;
}

/* The first message a new chat's page should send, once. */
export function takeFirstMessage(chatId: string): string | null {
  const text = waiting.get(chatId) ?? null;
  waiting.delete(chatId);
  return text;
}

/* The first message waiting for a new chat's page, without taking it. */
export const peekFirstMessage = (chatId: string) => waiting.get(chatId) ?? null;

/* Opens a chat that already exists with a first message for its page to send (a learning path's step, opened from its project). */
export function openChatWithMessage(chatId: string, text: string) {
  waiting.set(chatId, text);
  navigateAxya("chat", chatId);
}
