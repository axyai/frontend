import type { LevelSource } from "@razzui/ui/lib/voice";
import { DICTATION_LIMIT_MS, DICTATION_SHORTEST_MS, dictationNotice, idleDictation, stepDictation, type DictationEffect, type DictationEvent, type DictationFailure, type DictationPhase, type DictationState } from "./machine";

/* One composer's dictation: the state machine (machine.ts) joined to the things it acts on, each handed in as a port so the whole flow runs in a test with no browser. It holds the open microphone, the request in flight, and a clip kept for Retry, all in memory and nowhere else; cancelling, finishing, or disposing lets go of them. */

export type DictationRecording = {
  source: LevelSource;
  startedAt: number;
  stop: () => Promise<{ blob: Blob; durationMs: number }>;
  cancel: () => void;
};

/* A failure the ports reject with: which kind, and the server's own sentence when it sent one. */
export class DictationRefusal extends Error {
  constructor(
    readonly failure: DictationFailure,
    readonly sentence?: string,
  ) {
    super(sentence ?? failure);
    this.name = "DictationRefusal";
  }
}

export type DictationPorts = {
  /* Asks for the microphone and starts recording; rejects with a DictationRefusal. `onLost` is called if the microphone goes away. */
  open: (onLost: () => void) => Promise<DictationRecording>;
  /* The clip's words; rejects with a DictationRefusal. */
  transcribe: (clip: Blob, durationMs: number, signal: AbortSignal) => Promise<string>;
  online: () => boolean;
  /* Types the words into the draft at the caret and returns the whole draft as it now reads. */
  insert: (words: string) => string;
  /* Sends the draft, as the composer's Send does. */
  send: (draft: string) => void;
  /* Puts the keyboard back in the draft. */
  focus: () => void;
  /* One line for the reader; `retry` sends the kept clip again. */
  notify: (line: string, tone: "neutral" | "failure", retry?: () => void) => void;
};

export type DictationSnapshot = {
  phase: DictationPhase;
  /* The live microphone, for the waveform, while recording. */
  source: LevelSource | null;
  startedAt: number | null;
  /* How many dictations have landed in the draft, so each one can be announced. */
  inserted: number;
};

const initial: DictationSnapshot = { phase: "idle", source: null, startedAt: null, inserted: 0 };

export class DictationController {
  private state: DictationState = idleDictation;
  private snapshot: DictationSnapshot = initial;
  private readonly listeners = new Set<() => void>();
  /* Each start, stop, and cancel moves this on, so an answer that arrives for an abandoned run is ignored. */
  private run = 0;
  private recording: DictationRecording | null = null;
  private request: AbortController | null = null;
  private kept: { blob: Blob; durationMs: number } | null = null;
  private limit: ReturnType<typeof setTimeout> | null = null;

  constructor(private ports: DictationPorts) {}

  /* The composer's latest callbacks: its Send closes over each render's state. */
  use(ports: DictationPorts) {
    this.ports = ports;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  read = () => this.snapshot;
  static readonly idle = initial;

  /* The microphone button. */
  press = () => {
    if (this.state.phase === "idle" && !this.ports.online()) {
      this.ports.notify(dictationNotice("offline"), "failure");
      return;
    }
    this.dispatch({ type: "press" });
  };
  /* Escape. */
  cancel = () => {
    const active = this.state.phase !== "idle";
    this.dispatch({ type: "cancel" });
    if (active) this.ports.focus();
  };
  /* Send, or Enter in the draft. True when dictation took it: the recording stops, and the message goes once its words are in. */
  takeSend = () => {
    if (this.state.phase !== "recording" && this.state.phase !== "transcribing") return false;
    this.dispatch({ type: "send" });
    return true;
  };
  /* Leaving the page: the microphone must not stay open. */
  dispose = () => {
    this.dispatch({ type: "cancel" });
    this.kept = null;
  };

  private publish(patch: Partial<DictationSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private dispatch(event: DictationEvent) {
    const { state, effects } = stepDictation(this.state, event);
    this.state = state;
    if (state.phase !== this.snapshot.phase) this.publish({ phase: state.phase, ...(state.phase === "recording" ? {} : { source: null, startedAt: null }) });
    for (const effect of effects) this.perform(effect);
  }

  private perform(effect: DictationEffect) {
    switch (effect.type) {
      case "open":
        this.kept = null;
        void this.open();
        return;
      case "finish":
        void this.finish();
        return;
      case "resend":
        if (this.kept) void this.transcribe(this.kept, ++this.run);
        return;
      case "discard":
        this.letGo();
        this.kept = null;
        return;
      case "insert": {
        const draft = this.ports.insert(effect.text);
        this.publish({ inserted: this.snapshot.inserted + 1 });
        if (effect.send) this.ports.send(draft);
        return;
      }
      case "notify":
        this.ports.notify(dictationNotice(effect.failure, effect.message), effect.failure === "silent" ? "neutral" : "failure", effect.retry ? () => this.dispatch({ type: "retry" }) : undefined);
        return;
      case "stoppedAtLimit":
        this.ports.notify(`Dictation stops at ${DICTATION_LIMIT_MS / 60_000} minutes`, "neutral");
        return;
    }
  }

  /* Stops the microphone, the limit's timer, and the request in flight, and voids whatever they would still report. */
  private letGo() {
    this.run++;
    if (this.limit !== null) clearTimeout(this.limit);
    this.limit = null;
    this.recording?.cancel();
    this.recording = null;
    this.request?.abort();
    this.request = null;
  }

  private async open() {
    const run = ++this.run;
    try {
      const recording = await this.ports.open(() => {
        if (run === this.run) this.dispatch({ type: "lost" });
      });
      /* Cancelled while the browser was asking: the microphone it then gave is closed at once. */
      if (run !== this.run) {
        recording.cancel();
        return;
      }
      this.recording = recording;
      this.publish({ source: recording.source, startedAt: recording.startedAt });
      this.limit = setTimeout(() => {
        if (run === this.run) this.dispatch({ type: "limit" });
      }, DICTATION_LIMIT_MS);
      this.dispatch({ type: "opened" });
    } catch (reason) {
      if (run !== this.run) return;
      this.dispatch({ type: "blocked", failure: reason instanceof DictationRefusal ? reason.failure : "busy" });
    }
  }

  private async finish() {
    const recording = this.recording;
    this.recording = null;
    if (this.limit !== null) clearTimeout(this.limit);
    this.limit = null;
    if (!recording) return;
    const run = this.run;
    const clip = await recording.stop();
    if (run !== this.run) return;
    if (clip.durationMs < DICTATION_SHORTEST_MS || clip.blob.size === 0) {
      this.dispatch({ type: "short" });
      return;
    }
    this.kept = clip;
    await this.transcribe(clip, run);
  }

  private async transcribe(clip: { blob: Blob; durationMs: number }, run: number) {
    const request = new AbortController();
    this.request = request;
    try {
      const text = await this.ports.transcribe(clip.blob, clip.durationMs, request.signal);
      if (run !== this.run) return;
      this.request = null;
      this.dispatch({ type: "transcribed", text });
    } catch (reason) {
      if (run !== this.run) return;
      this.request = null;
      const refusal = reason instanceof DictationRefusal ? reason : new DictationRefusal("refused");
      this.dispatch({ type: "failed", failure: refusal.failure, message: refusal.sentence });
    }
  }
}
