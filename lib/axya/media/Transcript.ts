import type { ReferenceSource } from "@razzui/ui/content/References";
import type { RecordingKind, TranscriptPassage, TranscriptSentence } from "@/lib/api/recordings";
import type { ContextItem } from "@/lib/axya/ContextItems";

/* What the player and the chat page work out about a recording, with no browser in it: a time as a clock reads it, which paragraph and which sentence are being spoken, where a search lands, what stretch of the recording a selection covers, how a source that is a moment of a recording is worded, and which chosen files are recordings. */

/* 0:07, 12:42, 1:03:20. */
export function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/* "12 min", "1 h 5 min", "40 s": a length beside a title. */
export function lengthLabel(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/* The paragraph being spoken at a time: the last one that has started. Between two paragraphs the one before stays; before the first, none (-1). */
export function passageAt(passages: readonly TranscriptPassage[], ms: number): number {
  let low = 0;
  let high = passages.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (passages[middle].start_ms <= ms) {
      found = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

/* The sentence of a paragraph being spoken at a time, the same way; -1 before its first. */
export function sentenceAt(sentences: readonly TranscriptSentence[], ms: number): number {
  let found = -1;
  for (let index = 0; index < sentences.length; index += 1) if (sentences[index].start_ms <= ms) found = index;
  return found;
}

export type Hit = { passage: number; sentence: number; start_ms: number };

const fold = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/* Every sentence that holds all the words of a search, in order of time. Case and accents do not count; dollar signs and backslashes are ignored, so "L_n" finds it inside a formula. */
export function searchTranscript(passages: readonly TranscriptPassage[], query: string): Hit[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits: Hit[] = [];
  passages.forEach((passage, index) => {
    passage.sentences.forEach((sentence, at) => {
      const text = fold(sentence.text);
      if (words.every((word) => text.includes(word))) hits.push({ passage: index, sentence: at, start_ms: sentence.start_ms });
    });
  });
  return hits;
}

/* The stretch of a recording a cited passage or a quote covers, as the paragraphs and sentences to mark: every sentence that overlaps [start, end]. A stretch with no length marks the sentence being spoken at its start. */
export function marked(passages: readonly TranscriptPassage[], startMs: number, endMs: number): Set<string> {
  const keys = new Set<string>();
  const end = Math.max(startMs, endMs);
  passages.forEach((passage, index) => {
    if (passage.end_ms < startMs || passage.start_ms > end) return;
    passage.sentences.forEach((sentence, at) => {
      if (sentence.start_ms <= end && sentence.end_ms >= startMs) keys.add(`${index}:${at}`);
    });
  });
  if (keys.size === 0) {
    const index = passageAt(passages, startMs);
    if (index >= 0) keys.add(`${index}:${Math.max(0, sentenceAt(passages[index].sentences, startMs))}`);
  }
  return keys;
}

/* The sentences a selection runs through, as one quote: their text joined, from the first one's start to the last one's end. `from` and `to` are `passage:sentence` keys in either order. */
export function quoteOf(passages: readonly TranscriptPassage[], from: string, to: string): { text: string; start_ms: number; end_ms: number } | null {
  const parse = (key: string) => key.split(":").map(Number) as [number, number];
  let [a, b] = [parse(from), parse(to)];
  if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a];
  const parts: TranscriptSentence[] = [];
  for (let index = a[0]; index <= b[0]; index += 1) {
    const sentences = passages[index]?.sentences ?? [];
    const first = index === a[0] ? a[1] : 0;
    const last = index === b[0] ? b[1] : sentences.length - 1;
    for (let at = first; at <= last; at += 1) if (sentences[at]) parts.push(sentences[at]);
  }
  if (parts.length === 0) return null;
  return { text: parts.map((part) => part.text).join(" ").slice(0, 4000), start_ms: parts[0].start_ms, end_ms: parts[parts.length - 1].end_ms };
}

/* The still on screen at a time: the last one taken at or before it; -1 before the first. */
export function stillAt(stills: readonly { at_ms: number }[], ms: number): number {
  let found = -1;
  for (let index = 0; index < stills.length; index += 1) if (stills[index].at_ms <= ms + 500) found = index;
  return found;
}

/* A recording's place in the address: `?panel=media&rec=<id>&t=<seconds>`, as a notification and a source from another chat write it. */
export function recordingFromAddress(params: URLSearchParams): { recordingId: string; startMs: number | null } | null {
  const id = params.get("rec");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const seconds = Number(params.get("t"));
  return { recordingId: id, startMs: params.has("t") && Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : null };
}

/* What a recorder may still take: the plan's largest file at the recorder's bitrate, under the server's eight hours. */
export const MAX_RECORDING_MS = 8 * 3_600_000;
export function recordingLimitMs(uploadBytes: number, bitsPerSecond: number): number {
  /* A tenth is left for the container and for a browser that runs a little over its bitrate. */
  const seconds = Math.floor((uploadBytes * 8 * 0.9) / bitsPerSecond);
  return Math.min(MAX_RECORDING_MS, Math.max(60, seconds) * 1000);
}

/* The part of a source that says it is from a recording. */
export type RecordingPlace = { recordingId?: string | null; startMs?: number | null; endMs?: number | null };

/* What a source's card and the References dialog show for a moment of a recording: its tag, its time in place of a page, and Play as its action. Empty for a source that is not from a recording, so it can be spread over one. */
export function recordingPlace(source: RecordingPlace): Partial<ReferenceSource> & RecordingPlace {
  if (!source.recordingId) return {};
  const start = source.startMs ?? 0;
  const end = source.endMs ?? start;
  return { recordingId: source.recordingId, startMs: start, endMs: end, page: undefined, tag: "Recording", tagTone: "pink", detail: end - start >= 1000 ? `${clock(start)} to ${clock(end)}` : clock(start), openLabel: "Play" };
}

/* A question's stored quote from a transcript, as the chip it shows; null for a quote from a paper. */
export function transcriptItem(source: { id: string; snippet: string; fileName: string } & RecordingPlace): ContextItem | null {
  if (!source.recordingId) return null;
  return { id: source.id, kind: "transcript", text: source.snippet, fileName: source.fileName, recordingId: source.recordingId, startMs: source.startMs ?? 0, endMs: source.endMs ?? source.startMs ?? 0 };
}

/* A transcript chip on the composer, as the stream's quote; null for anything else. */
export function transcriptQuote(item: ContextItem) {
  if (item.kind !== "transcript" || !item.recordingId || !item.text.trim()) return null;
  const start = Math.max(0, Math.round(item.startMs ?? 0));
  return { recording_id: item.recordingId, start_ms: start, end_ms: Math.max(start, Math.round(item.endMs ?? start)), text: item.text.slice(0, 4000) };
}

const AUDIO = /\.(webm|ogg|oga|opus|m4a|mp3|wav|flac|aac)$/i;
const VIDEO = /\.(mp4|m4v|mov|mkv)$/i;
/* Whether a chosen file is a recording (by its type, or its name when the browser gave no type), and which kind. */
export function mediaKindOf(file: { type: string; name: string }): RecordingKind | null {
  if (file.type.startsWith("video/") || (!file.type && VIDEO.test(file.name))) return "video";
  if (file.type.startsWith("audio/") || (!file.type && AUDIO.test(file.name))) return "audio";
  return null;
}
