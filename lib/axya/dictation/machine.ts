/* Dictation as a state machine, with no browser in it: what each press, key, and answer does in each phase, and what has to happen as a result. The hook that owns the microphone (components/products/axya/dictation/useDictation.ts) feeds it events and carries out the effects it returns.

   idle -> asking (the browser's permission prompt) -> recording -> transcribing -> idle, with the words inserted

   Escape leaves any phase for idle and inserts nothing, so the draft is as it was. Send while recording stops the recording and sends the message once the words have landed. A recording stops by itself at the limit and is transcribed. A clip that could not be sent is kept so Retry can send it again; a new recording drops it. */

export type DictationPhase = "idle" | "asking" | "recording" | "transcribing";

/* Why a dictation did not happen, each with one line for the reader (dictationNotice). */
export type DictationFailure =
  /* The microphone: refused by the reader or the browser, absent, held by another app, or out of this browser's reach. */
  | "denied"
  | "missing"
  | "busy"
  | "unsupported"
  | "lost"
  /* The transcription: no connection, no answer, the speech service down, too many dictations, or anything else the server said. */
  | "offline"
  | "unreachable"
  | "unavailable"
  | "paused"
  | "refused"
  /* Nothing to insert. */
  | "silent";

export type DictationState = {
  phase: DictationPhase;
  /* Send was pressed while recording or transcribing: the message goes once the words are in. */
  sendAfter: boolean;
  /* A recorded clip is being kept for Retry. */
  kept: boolean;
};

export type DictationEvent =
  | { type: "press" }
  | { type: "send" }
  | { type: "cancel" }
  | { type: "opened" }
  | { type: "blocked"; failure: DictationFailure }
  | { type: "limit" }
  | { type: "lost" }
  | { type: "short" }
  | { type: "transcribed"; text: string }
  | { type: "failed"; failure: DictationFailure; message?: string }
  | { type: "retry" };

export type DictationEffect =
  /* Ask for the microphone and start recording. */
  | { type: "open" }
  /* Stop recording and send the clip to be transcribed. */
  | { type: "finish" }
  /* Send the kept clip again. */
  | { type: "resend" }
  /* Stop the microphone and any request, and throw the clip away. */
  | { type: "discard" }
  | { type: "insert"; text: string; send: boolean }
  | { type: "notify"; failure: DictationFailure; message?: string; retry: boolean }
  /* The recording stopped by itself at the limit. */
  | { type: "stoppedAtLimit" };

export const idleDictation: DictationState = { phase: "idle", sendAfter: false, kept: false };

/* The failures after which the same clip is worth sending again. */
const retryable: ReadonlySet<DictationFailure> = new Set(["offline", "unreachable", "unavailable", "paused"]);

type Step = { state: DictationState; effects: DictationEffect[] };
const stay = (state: DictationState): Step => ({ state, effects: [] });

export function stepDictation(state: DictationState, event: DictationEvent): Step {
  const { phase } = state;
  switch (event.type) {
    case "press":
      if (phase === "idle") return { state: { phase: "asking", sendAfter: false, kept: false }, effects: [{ type: "open" }] };
      if (phase === "recording") return { state: { ...state, phase: "transcribing" }, effects: [{ type: "finish" }] };
      return stay(state);
    case "send":
      if (phase === "recording") return { state: { ...state, phase: "transcribing", sendAfter: true }, effects: [{ type: "finish" }] };
      if (phase === "transcribing") return stay({ ...state, sendAfter: true });
      return stay(state);
    case "cancel":
      if (phase === "idle") return stay(state);
      return { state: idleDictation, effects: [{ type: "discard" }] };
    case "opened":
      return phase === "asking" ? stay({ ...state, phase: "recording" }) : stay(state);
    case "blocked":
      if (phase !== "asking") return stay(state);
      return { state: idleDictation, effects: [{ type: "notify", failure: event.failure, retry: false }] };
    case "limit":
      if (phase !== "recording") return stay(state);
      return { state: { ...state, phase: "transcribing" }, effects: [{ type: "finish" }, { type: "stoppedAtLimit" }] };
    case "lost":
      if (phase !== "recording") return stay(state);
      return { state: { ...state, phase: "transcribing" }, effects: [{ type: "finish" }, { type: "notify", failure: "lost", retry: false }] };
    case "short":
      return phase === "transcribing" ? { state: idleDictation, effects: [{ type: "discard" }] } : stay(state);
    case "transcribed": {
      if (phase !== "transcribing") return stay(state);
      const text = event.text.trim();
      if (!text) return { state: idleDictation, effects: [{ type: "discard" }, { type: "notify", failure: "silent", retry: false }] };
      return { state: idleDictation, effects: [{ type: "discard" }, { type: "insert", text, send: state.sendAfter }] };
    }
    case "failed": {
      if (phase !== "transcribing") return stay(state);
      const retry = retryable.has(event.failure);
      return {
        state: { phase: "idle", sendAfter: false, kept: retry },
        effects: [...(retry ? [] : [{ type: "discard" } as const]), { type: "notify", failure: event.failure, message: event.message, retry }],
      };
    }
    case "retry":
      if (phase !== "idle" || !state.kept) return stay(state);
      return { state: { phase: "transcribing", sendAfter: false, kept: true }, effects: [{ type: "resend" }] };
  }
}

/* How long one dictation may run; the server refuses longer (backend/src/speech/speech.limits.ts). */
export const DICTATION_LIMIT_MS = 5 * 60_000;
/* A clip shorter than this holds no word, and is dropped without a request. */
export const DICTATION_SHORTEST_MS = 300;

/* One line for each failure: what is wrong, or what to do when the reader can do something. The server's own sentence is used when it sent one. */
export function dictationNotice(failure: DictationFailure, message?: string): string {
  if (message) return message;
  switch (failure) {
    case "denied":
      return "Allow the microphone in site settings";
    case "missing":
      return "No microphone found";
    case "busy":
      return "The microphone is in use elsewhere";
    case "unsupported":
      return "This browser cannot record audio";
    case "lost":
      return "The microphone was disconnected";
    case "offline":
      return "You are offline";
    case "unreachable":
      return "Axya could not be reached";
    case "unavailable":
    case "refused":
      return "Dictation is unavailable right now";
    case "paused":
      return "Dictation is paused for a minute";
    case "silent":
      return "No speech heard";
  }
}

/* Minutes and seconds, as a recorder shows them: 0:07, 1:42. */
export function dictationClock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
