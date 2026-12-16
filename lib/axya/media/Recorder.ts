"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { streamLevelSource, type LevelSource } from "@razzui/ui/lib/voice";
import type { PlanLimitRefusal } from "@/lib/api/usage";
import { uploadAllowance, planUsageNow } from "@/lib/axya/PlanUsage";
import { dictationNotice, type DictationFailure } from "@/lib/axya/dictation/machine";
import { addRecording } from "@/lib/axya/media/Recordings";
import { recordingLimitMs } from "@/lib/axya/media/Transcript";

/* Recording a lecture in the browser: one recording at a time for the whole app, kept in module memory rather than in a component, so it goes on while the desk shows something else, the pane is closed, the tab is in the background, or another chat is open, and anything that shows it (the recorder in the pane, the bar over the composer) reads the same state. It is not dictation: dictation is a clip of a few minutes that becomes the words of a message; this is a recording of up to hours that is kept, with its transcript, in the chat.

   idle -> asking (the browser's permission prompt) -> recording <-> paused -> saving -> idle, with the recording handed to the chat's recordings

   The microphone is opened by a press and never before. The sound is written by the browser's MediaRecorder as Opus at 32 kbit/s (speech needs no more, and an hour is about 14 MB) in five-second chunks, each kept in this browser's own storage (IndexedDB) as it arrives: a reload, a crash, or a closed tab ends the recording, since a page cannot keep a microphone across a reload, but what was recorded up to that moment is still here and is offered back in the chat it was made in (`useLectureDrafts`). Leaving the page while recording asks first. The recording stops by itself when the file would pass the plan's largest upload, or at eight hours. Loudness is sampled four times a second for the player's waveform. */

export const LECTURE_BITS_PER_SECOND = 32_000;
const CHUNK_MS = 5_000;
const PEAK_MS = 250;
const recorderTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export type LecturePhase = "idle" | "asking" | "recording" | "paused" | "saving";

export type LectureState = {
  phase: LecturePhase;
  chatId: string | null;
  /* What the microphone hears, for a meter; null unless recording or paused. */
  source: LevelSource | null;
  /* When the recording stops by itself, in milliseconds of recording. */
  limitMs: number;
  /* Why the last try did not start, as one line; cleared by the next try. */
  problem: string | null;
  /* The plan's refusal, when the month has no audio recordings left. */
  refusal: PlanLimitRefusal | null;
};

const idle: LectureState = { phase: "idle", chatId: null, source: null, limitMs: 0, problem: null, refusal: null };
let state: LectureState = idle;
const listeners = new Set<() => void>();
const set = (next: LectureState) => {
  state = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/* The parts of a recording that are not state a page draws: the recorder, its stream, and its clock. */
type Session = {
  draftId: string;
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext;
  type: string;
  chunks: Blob[];
  /* Milliseconds recorded before the current stretch, and when the current stretch began (performance.now()); null while paused. */
  banked: number;
  resumedAt: number | null;
  peaks: number[];
  peakTimer: number;
  limitTimer: number;
  wake: { release: () => Promise<void> } | null;
  startedAt: Date;
};
let session: Session | null = null;

/* How long the recording has run, without its pauses. */
export function lectureElapsed(): number {
  if (!session) return 0;
  return session.banked + (session.resumedAt === null ? 0 : performance.now() - session.resumedAt);
}

const failures: Record<string, DictationFailure> = { NotAllowedError: "denied", SecurityError: "denied", NotFoundError: "missing", OverconstrainedError: "missing", NotReadableError: "busy", AbortError: "busy" };

const leaving = (event: BeforeUnloadEvent) => {
  event.preventDefault();
};

async function keepAwake(target: Session) {
  /* A screen that sleeps can stop a phone's recording, so it is kept on while the page is in front; a browser without the lock records as before. */
  try {
    const lock = (navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (lock && document.visibilityState === "visible") target.wake = await lock.request("screen");
  } catch {
    target.wake = null;
  }
}
const onVisible = () => {
  if (session && document.visibilityState === "visible" && state.phase === "recording") void keepAwake(session);
};

/* What a recording made now would be called until it is renamed: "Recording, 12 Nov, 14:05". */
export function lectureTitle(at: Date): string {
  return `Recording, ${at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/* Asks for the microphone and starts recording into `chatId`. Call it from the press itself. Nothing happens while a recording is already running. */
export async function startLecture(chatId: string, ownerId: string | null): Promise<void> {
  if (state.phase !== "idle") return;
  /* A month with no audio recordings left says so before an hour is recorded; the server decides again when it is saved. */
  const month = planUsageNow();
  if (month.status === "ready") {
    const audio = month.usage.measures.audio_recordings;
    if (audio.limit !== null && audio.remaining === 0) {
      set({ ...idle, refusal: { code: "plan_limit", measure: "audio_recordings", plan: month.usage.plan, plan_name: month.usage.plan_name, limit: audio.limit, used: audio.used, requested: 1, resets_at: month.usage.period.resets_at, upgrade: month.usage.plan !== "ultra" && month.usage.plan !== "enterprise", retry_after: null, message: `You have used all ${audio.limit} audio recordings on the ${month.usage.plan_name} plan this month.` } });
      return;
    }
  }
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia || typeof MediaRecorder === "undefined" || typeof AudioContext === "undefined") {
    set({ ...idle, problem: dictationNotice("unsupported") });
    return;
  }
  set({ ...idle, phase: "asking", chatId });
  const type = recorderTypes.find((candidate) => MediaRecorder.isTypeSupported(candidate));
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    /* A room, not a headset: no echo to cancel, and the lecturer is far from the microphone, so the gain is left to the browser. */
    stream = await media.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (context.state === "suspended") await context.resume().catch(() => undefined);
    const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: LECTURE_BITS_PER_SECOND });
    const usage = planUsageNow();
    const limitMs = recordingLimitMs(usage.status === "ready" ? uploadAllowance(usage.usage).bytes : 10 * 1_048_576, LECTURE_BITS_PER_SECOND);
    const startedAt = new Date();
    const made: Session = { draftId: crypto.randomUUID(), recorder, stream, context, type: recorder.mimeType || type || "audio/webm", chunks: [], banked: 0, resumedAt: performance.now(), peaks: [], peakTimer: 0, limitTimer: 0, wake: null, startedAt };
    session = made;
    void drafts.begin({ id: made.draftId, chatId, ownerId, startedAt: startedAt.toISOString(), type: made.type, elapsedMs: 0, peaks: [] });
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size === 0) return;
      made.chunks.push(event.data);
      void drafts.append(made.draftId, event.data, Math.round(lectureElapsedOf(made)), made.peaks);
    });
    for (const track of stream.getAudioTracks())
      track.addEventListener("ended", () => {
        if (session !== made || state.phase === "saving") return;
        toast({ title: "The microphone was disconnected", description: "What was recorded is being saved.", tone: "warning" });
        void finishLecture();
      });
    /* What the waveform draws: the stream's level while this session records, silence while it is paused or over. */
    const source = streamLevelSource(context, stream, () => session === made && made.resumedAt !== null);
    /* One loudness point for every quarter second recorded, by the clock, so a tab in the background (whose timers run slowly) leaves no gap. */
    made.peakTimer = window.setInterval(() => {
      if (made.resumedAt === null) return;
      const level = source.loudness();
      const upTo = Math.floor(lectureElapsedOf(made) / PEAK_MS);
      while (made.peaks.length <= upTo) made.peaks.push(Math.round(level * 100) / 100);
    }, PEAK_MS);
    made.limitTimer = window.setInterval(() => {
      if (session === made && state.phase === "recording" && lectureElapsedOf(made) >= limitMs) {
        toast({ title: "The recording reached your plan’s limit", description: "It is being saved.", tone: "warning" });
        void finishLecture();
      }
    }, 1000);
    recorder.start(CHUNK_MS);
    window.addEventListener("beforeunload", leaving);
    document.addEventListener("visibilitychange", onVisible);
    void keepAwake(made);
    set({ phase: "recording", chatId, source, limitMs, problem: null, refusal: null });
  } catch (reason) {
    for (const track of stream?.getTracks() ?? []) track.stop();
    void context?.close().catch(() => undefined);
    session = null;
    set({ ...idle, problem: dictationNotice(failures[reason instanceof DOMException ? reason.name : ""] ?? "busy") });
  }
}

const lectureElapsedOf = (target: Session) => target.banked + (target.resumedAt === null ? 0 : performance.now() - target.resumedAt);

export function pauseLecture() {
  if (!session || state.phase !== "recording") return;
  session.banked = lectureElapsed();
  session.resumedAt = null;
  if (session.recorder.state === "recording") session.recorder.pause();
  void session.wake?.release().catch(() => undefined);
  set({ ...state, phase: "paused" });
}

export function resumeLecture() {
  if (!session || state.phase !== "paused") return;
  session.resumedAt = performance.now();
  if (session.recorder.state === "paused") session.recorder.resume();
  void keepAwake(session);
  set({ ...state, phase: "recording" });
}

function release(target: Session) {
  window.clearInterval(target.peakTimer);
  window.clearInterval(target.limitTimer);
  window.removeEventListener("beforeunload", leaving);
  document.removeEventListener("visibilitychange", onVisible);
  for (const track of target.stream.getTracks()) track.stop();
  void target.context.close().catch(() => undefined);
  void target.wake?.release().catch(() => undefined);
}

function stopped(target: Session): Promise<void> {
  return new Promise((resolve) => {
    if (target.recorder.state === "inactive") resolve();
    else {
      target.recorder.addEventListener("stop", () => resolve(), { once: true });
      target.recorder.stop();
    }
  });
}

/* Stops recording and hands what was recorded to the chat's recordings, where it uploads and is transcribed. Returns the id it has in that list, or null when there was nothing to save. */
export async function finishLecture(): Promise<string | null> {
  const target = session;
  if (!target || (state.phase !== "recording" && state.phase !== "paused")) return null;
  const chatId = state.chatId as string;
  const durationMs = Math.round(lectureElapsed());
  target.banked = durationMs;
  target.resumedAt = null;
  set({ ...state, phase: "saving", source: null });
  await stopped(target);
  release(target);
  session = null;
  set(idle);
  if (durationMs < 1000 || target.chunks.length === 0) {
    void drafts.remove(target.draftId);
    toast({ title: "That was too short to keep", tone: "neutral" });
    return null;
  }
  const blob = new Blob(target.chunks, { type: target.type });
  /* It is in the chat's recordings from here on; its copy in this browser stays until the server has it, and is offered again only after a reload. */
  saving.add(target.draftId);
  return addRecording(chatId, { blob, name: `recording.${extensionOf(target.type)}`, kind: "audio", source: "recorded", durationMs, peaks: target.peaks, title: lectureTitle(target.startedAt) }, () => void drafts.remove(target.draftId));
}

/* Stops recording and throws away what was recorded. */
export async function discardLecture(): Promise<void> {
  const target = session;
  if (!target) return;
  set({ ...state, phase: "saving", source: null });
  await stopped(target);
  release(target);
  session = null;
  void drafts.remove(target.draftId);
  set(idle);
}

/* Clears the line that says why the last try did not start. */
export function clearLectureProblem() {
  if (state.problem || state.refusal) set({ ...state, problem: null, refusal: null });
}

const extensionOf = (type: string) => (type.includes("webm") ? "webm" : type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm");

export function useLecture(): LectureState {
  return useSyncExternalStore(subscribe, () => state, () => idle);
}
export const lectureNow = () => state;

/* ---------- What a reload leaves behind ---------- */

export type LectureDraft = { id: string; chatId: string; ownerId: string | null; startedAt: string; type: string; elapsedMs: number; peaks: number[] };

const DB = "axya-recordings";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    try {
      const request = indexedDB.open(DB, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("drafts", { keyPath: "id" });
        request.result.createObjectStore("chunks", { autoIncrement: true }).createIndex("draft", "draft");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const done = (transaction: IDBTransaction) =>
  new Promise<void>((resolve) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
const result = <T>(request: IDBRequest<T>) =>
  new Promise<T | null>((resolve) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });

let draftVersion = 0;
const draftListeners = new Set<() => void>();
const draftsChanged = () => {
  draftVersion += 1;
  draftListeners.forEach((listener) => listener());
};

/* A recording as it is being made, kept in this browser so a reload does not lose it. Every call is best effort: a browser without storage records all the same. */
const drafts = {
  async begin(draft: LectureDraft) {
    const db = await open();
    if (!db) return;
    const transaction = db.transaction("drafts", "readwrite");
    transaction.objectStore("drafts").put(draft);
    await done(transaction);
    db.close();
  },
  async append(id: string, chunk: Blob, elapsedMs: number, peaks: number[]) {
    const db = await open();
    if (!db) return;
    const transaction = db.transaction(["drafts", "chunks"], "readwrite");
    transaction.objectStore("chunks").add({ draft: id, chunk });
    const store = transaction.objectStore("drafts");
    const read = store.get(id);
    read.onsuccess = () => {
      if (read.result) store.put({ ...(read.result as LectureDraft), elapsedMs, peaks: [...peaks] });
    };
    await done(transaction);
    db.close();
  },
  async remove(id: string) {
    const db = await open();
    if (!db) return;
    const transaction = db.transaction(["drafts", "chunks"], "readwrite");
    transaction.objectStore("drafts").delete(id);
    const cursor = transaction.objectStore("chunks").index("draft").openCursor(IDBKeyRange.only(id));
    cursor.onsuccess = () => {
      if (!cursor.result) return;
      cursor.result.delete();
      cursor.result.continue();
    };
    await done(transaction);
    db.close();
    draftsChanged();
  },
  async list(): Promise<LectureDraft[]> {
    const db = await open();
    if (!db) return [];
    const all = await result(db.transaction("drafts").objectStore("drafts").getAll() as IDBRequest<LectureDraft[]>);
    db.close();
    return all ?? [];
  },
  async blob(draft: LectureDraft): Promise<Blob | null> {
    const db = await open();
    if (!db) return null;
    const rows = await result(db.transaction("chunks").objectStore("chunks").index("draft").getAll(IDBKeyRange.only(draft.id)) as IDBRequest<{ chunk: Blob }[]>);
    db.close();
    return rows?.length ? new Blob(rows.map((row) => row.chunk), { type: draft.type }) : null;
  },
};

/* The recordings a reload interrupted in this chat, made by this person in this browser; the one being recorded now is not among them. */
export function useLectureDrafts(chatId: string, ownerId: string | null): LectureDraft[] {
  const version = useSyncExternalStore(
    (listener) => {
      draftListeners.add(listener);
      return () => {
        draftListeners.delete(listener);
      };
    },
    () => draftVersion,
    () => 0,
  );
  const live = useLecture();
  const store = draftStore;
  useEffect(() => {
    let alive = true;
    void drafts.list().then((all) => {
      if (!alive) return;
      store.set(all);
    });
    return () => {
      alive = false;
    };
  }, [version, live.phase, store]);
  const all = useSyncExternalStore(store.subscribe, store.get, () => none);
  return all.filter((draft) => draft.chatId === chatId && draft.ownerId === ownerId && draft.id !== session?.draftId && !saving.has(draft.id) && draft.elapsedMs >= 1000);
}

/* Drafts handed to the chat's recordings on this page: each is in the list there now, and leaves this browser's storage once the server has it. */
const saving = new Set<string>();

const none: LectureDraft[] = [];
const draftStore = (() => {
  let value: LectureDraft[] = none;
  const subscribers = new Set<() => void>();
  return {
    get: () => value,
    set: (next: LectureDraft[]) => {
      if (next.length === value.length && next.every((draft, index) => draft.id === value[index].id && draft.elapsedMs === value[index].elapsedMs)) return;
      value = next;
      subscribers.forEach((subscriber) => subscriber());
    },
    subscribe: (subscriber: () => void) => {
      subscribers.add(subscriber);
      return () => {
        subscribers.delete(subscriber);
      };
    },
  };
})();

/* Saves an interrupted recording into its chat, as far as it got. */
export async function saveLectureDraft(draft: LectureDraft): Promise<string | null> {
  const blob = await drafts.blob(draft);
  if (!blob) {
    await drafts.remove(draft.id);
    return null;
  }
  saving.add(draft.id);
  draftsChanged();
  return addRecording(draft.chatId, { blob, name: `recording.${extensionOf(draft.type)}`, kind: "audio", source: "recorded", durationMs: draft.elapsedMs, peaks: draft.peaks, title: lectureTitle(new Date(draft.startedAt)) }, () => void drafts.remove(draft.id));
}

export const discardLectureDraft = (draft: LectureDraft) => drafts.remove(draft.id);
