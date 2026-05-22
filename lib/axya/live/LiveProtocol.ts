import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";

/* The live connection's shapes and the small pure pieces of its protocol, kept free of the page's modules so they can be tested alone. The server's side is backend/src/yjs/ (yjs.gateway.ts, live-docs.service.ts). */

export type LiveState = "connecting" | "live" | "reconnecting" | "denied" | "gone" | "signed-out";

export type LivePerson = { user_id: string; name: string; username: string | null; avatar_url: string | null; connections: number };

export type LiveEvent = { type: string } & Record<string, unknown>;

export type LiveSnapshot = {
  state: LiveState;
  people: readonly LivePerson[];
  me: string | null;
  connectionId: string | null;
  canWrite: boolean;
  /* Whether notes in this chat are edited together (the chat owner's plan includes collaboration); the server decides, and says so in `welcome`. */
  liveNotes: boolean;
  /* Who else is typing, by name, newest last. */
  typing: readonly string[];
};

/* The one place the page decides whether a chat's notes are edited together: the server's answer (the chat owner's plan includes collaboration), kept while the line is down so edits made offline stay in the shared document and merge on reconnect. Without it a note saves on its own as before. */
export function sharesNotes(snapshot: LiveSnapshot): boolean {
  return snapshot.liveNotes && snapshot.state !== "denied" && snapshot.state !== "gone" && snapshot.state !== "signed-out";
}

/* When a JWT expires, in milliseconds, read without checking its signature (the server checks). */
export function expiryOf(token: string | undefined): number | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/* The pause before the next attempt: doubling from half a second to 30 seconds, jittered so a server restart does not bring every page back at once. */
export function backoff(attempt: number, random = Math.random) {
  const base = Math.min(30_000, 500 * 2 ** attempt);
  return Math.round(base * (0.7 + random() * 0.6));
}

/* A note's binary frame: what it carries (sync or awareness), the panel, then the Yjs protocol's own bytes. */
export const FRAME_SYNC = 0;
export const FRAME_AWARENESS = 1;

export function encodeFrame(kind: number, panelId: string, body: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, kind);
  encoding.writeVarString(encoder, panelId);
  encoding.writeUint8Array(encoder, body);
  return encoding.toUint8Array(encoder);
}

export function decodeFrame(data: Uint8Array): { kind: number; panelId: string; body: Uint8Array } | null {
  try {
    const decoder = decoding.createDecoder(data);
    const kind = decoding.readVarUint(decoder);
    const panelId = decoding.readVarString(decoder);
    return { kind, panelId, body: decoding.readTailAsUint8Array(decoder) };
  } catch {
    return null;
  }
}
