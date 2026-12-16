import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("js-cookie", () => ({ default: { get: () => undefined, remove: () => undefined } }));
vi.mock("@/lib/api-client", () => ({ refreshAccessToken: async () => null }));
vi.mock("@razzui/ui/lib/failure", () => ({ answeredWithError: (status: number) => `The server answered ${status}.`, unreachable: () => "Axya could not be reached." }));
vi.mock("@/lib/site-urls", () => ({ API_URL: "http://api.test" }));

import { ApiError } from "../../api/http";
import { DictationController, DictationRefusal, type DictationPorts, type DictationRecording } from "./controller";
import { dictatedPiece, insertDictated } from "./insert";
import { DICTATION_LIMIT_MS, dictationClock, dictationNotice, idleDictation, stepDictation, type DictationEvent, type DictationState } from "./machine";
import { transcriptionRefusal } from "./refusal";

/* Dictation without a browser: where the words land in a draft, the state machine by itself, and the whole flow through the controller with a stand-in microphone, speech route, and draft field. */

describe("where dictated words land", () => {
  it("fills an empty draft with the words alone", () => {
    expect(insertDictated("", 0, 0, " every bounded sequence ")).toEqual({ value: "every bounded sequence", caret: 22 });
  });

  it("joins the end of what is typed with one space, and none after a space or a new line", () => {
    expect(insertDictated("Prove that", 10, 10, "the sum converges").value).toBe("Prove that the sum converges");
    expect(insertDictated("Prove that ", 11, 11, "the sum converges").value).toBe("Prove that the sum converges");
    expect(insertDictated("Given:\n", 7, 7, "f is continuous").value).toBe("Given:\nf is continuous");
  });

  it("lands at the caret in the middle of a draft, spaced on both sides, with the caret after the words", () => {
    const draft = "Show that is compact.";
    const at = "Show that".length;
    expect(insertDictated(draft, at, at, "the unit ball")).toEqual({ value: "Show that the unit ball is compact.", caret: "Show that the unit ball".length });
  });

  it("puts no space before closing punctuation or after an opening bracket", () => {
    expect(insertDictated("Is it true?", 10, 10, "for all n").value).toBe("Is it true for all n?");
    expect(insertDictated("Recall (", 8, 8, "the Baire category theorem").value).toBe("Recall (the Baire category theorem");
    expect(insertDictated("(see )", 5, 5, "chapter two").value).toBe("(see chapter two)");
  });

  it("replaces a selection, as typing would", () => {
    const draft = "Prove the lemma by induction.";
    expect(insertDictated(draft, 6, 15, "the main theorem").value).toBe("Prove the main theorem by induction.");
    expect(insertDictated(draft, 15, 6, "the main theorem").value).toBe("Prove the main theorem by induction.");
  });

  it("leaves the words as they came: mathematics stays in plain words", () => {
    expect(dictatedPiece("", "", "the integral from zero to one of x squared d x")).toBe("the integral from zero to one of x squared d x");
  });

  it("changes nothing for words that are only white space", () => {
    expect(insertDictated("Prove that", 10, 10, "   ")).toEqual({ value: "Prove that", caret: 10 });
  });
});

describe("the state machine", () => {
  const run = (events: DictationEvent[], from: DictationState = idleDictation) =>
    events.reduce(
      (at, event) => {
        const next = stepDictation(at.state, event);
        return { state: next.state, effects: [...at.effects, ...next.effects.map((effect) => effect.type)] };
      },
      { state: from, effects: [] as string[] },
    );

  it("walks idle, asking, recording, transcribing, and back to idle with the words", () => {
    expect(stepDictation(idleDictation, { type: "press" })).toEqual({ state: { phase: "asking", sendAfter: false, kept: false }, effects: [{ type: "open" }] });
    const recording = run([{ type: "press" }, { type: "opened" }]);
    expect(recording.state.phase).toBe("recording");
    const stopped = stepDictation(recording.state, { type: "press" });
    expect(stopped.state.phase).toBe("transcribing");
    expect(stopped.effects).toEqual([{ type: "finish" }]);
    const done = stepDictation(stopped.state, { type: "transcribed", text: " hello " });
    expect(done.state).toEqual(idleDictation);
    expect(done.effects).toEqual([{ type: "discard" }, { type: "insert", text: "hello", send: false }]);
  });

  it("ignores presses while the browser is asking and while the clip is transcribed", () => {
    const asking = run([{ type: "press" }]);
    expect(stepDictation(asking.state, { type: "press" })).toEqual({ state: asking.state, effects: [] });
    const transcribing = run([{ type: "press" }, { type: "opened" }, { type: "press" }]);
    expect(stepDictation(transcribing.state, { type: "press" })).toEqual({ state: transcribing.state, effects: [] });
  });

  it("goes back to idle with the reason when the microphone is refused", () => {
    const refused = run([{ type: "press" }, { type: "blocked", failure: "denied" }]);
    expect(refused.state).toEqual(idleDictation);
    expect(refused.effects).toEqual(["open", "notify"]);
  });

  it.each(["asking", "recording", "transcribing"] as const)("cancels from %s without inserting anything", (phase) => {
    const cancelled = stepDictation({ phase, sendAfter: true, kept: false }, { type: "cancel" });
    expect(cancelled.state).toEqual(idleDictation);
    expect(cancelled.effects).toEqual([{ type: "discard" }]);
    expect(stepDictation(idleDictation, { type: "cancel" }).effects).toEqual([]);
  });

  it("takes Send while recording as stop, then send; and Send while transcribing as send when the words are in", () => {
    const recording = run([{ type: "press" }, { type: "opened" }]).state;
    const sent = stepDictation(recording, { type: "send" });
    expect(sent.state).toEqual({ phase: "transcribing", sendAfter: true, kept: false });
    expect(sent.effects).toEqual([{ type: "finish" }]);
    expect(stepDictation(sent.state, { type: "transcribed", text: "hello" }).effects).toContainEqual({ type: "insert", text: "hello", send: true });
    const later = stepDictation(stepDictation(recording, { type: "press" }).state, { type: "send" });
    expect(later.state.sendAfter).toBe(true);
    expect(later.effects).toEqual([]);
    expect(stepDictation(idleDictation, { type: "send" })).toEqual({ state: idleDictation, effects: [] });
  });

  it("stops by itself at the limit and transcribes what it has", () => {
    const limited = stepDictation({ phase: "recording", sendAfter: false, kept: false }, { type: "limit" });
    expect(limited.state.phase).toBe("transcribing");
    expect(limited.effects.map((effect) => effect.type)).toEqual(["finish", "stoppedAtLimit"]);
    expect(DICTATION_LIMIT_MS).toBe(300_000);
  });

  it("says so when nothing was heard, and inserts nothing", () => {
    const silent = stepDictation({ phase: "transcribing", sendAfter: true, kept: false }, { type: "transcribed", text: "  " });
    expect(silent.state).toEqual(idleDictation);
    expect(silent.effects).toEqual([{ type: "discard" }, { type: "notify", failure: "silent", retry: false }]);
  });

  it("drops a clip too short to hold a word without a notice", () => {
    expect(stepDictation({ phase: "transcribing", sendAfter: false, kept: false }, { type: "short" })).toEqual({ state: idleDictation, effects: [{ type: "discard" }] });
  });

  it("keeps the clip for Retry when the service or the connection failed, and not when the clip was refused", () => {
    const transcribing: DictationState = { phase: "transcribing", sendAfter: true, kept: false };
    for (const failure of ["offline", "unreachable", "unavailable", "paused"] as const) {
      const failed = stepDictation(transcribing, { type: "failed", failure });
      expect(failed.state).toEqual({ phase: "idle", sendAfter: false, kept: true });
      expect(failed.effects).toEqual([{ type: "notify", failure, message: undefined, retry: true }]);
      expect(stepDictation(failed.state, { type: "retry" })).toEqual({ state: { phase: "transcribing", sendAfter: false, kept: true }, effects: [{ type: "resend" }] });
    }
    const refused = stepDictation(transcribing, { type: "failed", failure: "refused", message: "That is not audio Axya can transcribe" });
    expect(refused.state).toEqual(idleDictation);
    expect(refused.effects).toEqual([{ type: "discard" }, { type: "notify", failure: "refused", message: "That is not audio Axya can transcribe", retry: false }]);
    expect(stepDictation(idleDictation, { type: "retry" }).effects).toEqual([]);
  });

  it("drops a kept clip when a new recording starts", () => {
    expect(stepDictation({ phase: "idle", sendAfter: false, kept: true }, { type: "press" }).state.kept).toBe(false);
  });

  it("has one short line for every failure, and the server's own when it sent one", () => {
    const failures = ["denied", "missing", "busy", "unsupported", "lost", "offline", "unreachable", "unavailable", "paused", "refused", "silent"] as const;
    for (const failure of failures) {
      const line = dictationNotice(failure);
      expect(line.length).toBeGreaterThan(8);
      expect(line.length).toBeLessThanOrEqual(40);
      expect(line).not.toMatch(/[.!]/);
    }
    expect(dictationNotice("denied")).toBe("Allow the microphone in site settings");
    expect(dictationNotice("paused", "Dictation is paused for 42 seconds")).toBe("Dictation is paused for 42 seconds");
  });

  it("writes the time as a recorder does", () => {
    expect([0, 7_400, 61_000, 299_999].map(dictationClock)).toEqual(["0:00", "0:07", "1:01", "4:59"]);
  });
});

describe("what a failed request means", () => {
  it("tells offline from unreachable, and keeps the speech route's own sentences", () => {
    expect(transcriptionRefusal(new ApiError(0, "x"), false).failure).toBe("offline");
    expect(transcriptionRefusal(new ApiError(0, "x"), true).failure).toBe("unreachable");
    const down = transcriptionRefusal(new ApiError(503, "Dictation is unavailable right now", { code: "speech_unavailable" }), true);
    expect([down.failure, down.sentence]).toEqual(["unavailable", "Dictation is unavailable right now"]);
    const bug = transcriptionRefusal(new ApiError(500, "Cannot read properties of undefined"), true);
    expect([bug.failure, bug.sentence]).toEqual(["unavailable", undefined]);
    const paused = transcriptionRefusal(new ApiError(429, "Dictation is paused for 42 seconds", { code: "rate_limited", retry_after: 42 }), true);
    expect([paused.failure, paused.sentence]).toEqual(["paused", "Dictation is paused for 42 seconds"]);
    expect(transcriptionRefusal(new ApiError(429, "ThrottlerException: Too Many Requests"), true).sentence).toBeUndefined();
    expect(transcriptionRefusal(new ApiError(413, "File too large"), true).sentence).toBe("Dictation stops at 5 minutes");
    expect(transcriptionRefusal(new ApiError(415, "That is not audio Axya can transcribe"), true).sentence).toBe("That is not audio Axya can transcribe");
    expect(transcriptionRefusal(new TypeError("boom"), true).failure).toBe("refused");
  });
});

describe("a whole dictation", () => {
  /* A draft field as the composer's textarea behaves: a value and a caret, typed into at the caret. */
  const field = (value: string, caret = value.length) => {
    const draft = { value, start: caret, end: caret, focused: 0 };
    return {
      draft,
      insert: (words: string) => {
        const next = insertDictated(draft.value, draft.start, draft.end, words);
        draft.value = next.value;
        draft.start = draft.end = next.caret;
        return draft.value;
      },
      focus: () => {
        draft.focused++;
      },
    };
  };

  const clip = new Blob([new Uint8Array(4096)], { type: "audio/webm" });

  function setup(draftText = "Prove that", overrides: Partial<DictationPorts> = {}) {
    const draft = field(draftText);
    const microphone = { opened: 0, stopped: 0, cancelled: 0, lost: () => undefined as void, durationMs: 4000 };
    const answers: { resolve: (text: string) => void; reject: (reason: unknown) => void; signal: AbortSignal }[] = [];
    const notices: { line: string; tone: string; retry?: () => void }[] = [];
    const sent: string[] = [];
    const ports: DictationPorts = {
      open: async (onLost) => {
        microphone.opened++;
        microphone.lost = onLost;
        const recording: DictationRecording = {
          source: { level: () => 0.5, bands: (out) => out.fill(0) },
          startedAt: 0,
          stop: async () => {
            microphone.stopped++;
            return { blob: clip, durationMs: microphone.durationMs };
          },
          cancel: () => {
            microphone.cancelled++;
          },
        };
        return recording;
      },
      transcribe: (_clip, _ms, signal) => new Promise<string>((resolve, reject) => answers.push({ resolve, reject, signal })),
      online: () => true,
      insert: draft.insert,
      send: (text) => sent.push(text),
      focus: draft.focus,
      notify: (line, tone, retry) => notices.push({ line, tone, retry }),
      ...overrides,
    };
    const controller = new DictationController(ports);
    const phases: string[] = [];
    controller.subscribe(() => {
      const { phase } = controller.read();
      if (phases[phases.length - 1] !== phase) phases.push(phase);
    });
    return { controller, draft: draft.draft, microphone, answers, notices, sent, phases };
  }
  const settle = () => vi.advanceTimersByTimeAsync(0);

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens the microphone only on the press, records, transcribes, and types the words at the caret", async () => {
    const { controller, draft, microphone, answers, notices, sent, phases } = setup();
    expect(microphone.opened).toBe(0);
    controller.press();
    expect(controller.read().phase).toBe("asking");
    await settle();
    expect(microphone.opened).toBe(1);
    expect(controller.read()).toMatchObject({ phase: "recording", startedAt: 0 });
    expect(controller.read().source).not.toBeNull();
    controller.press();
    await settle();
    expect(controller.read()).toMatchObject({ phase: "transcribing", source: null });
    answers[0].resolve("the series converges absolutely.");
    await settle();
    expect(phases).toEqual(["asking", "recording", "transcribing", "idle"]);
    expect(draft.value).toBe("Prove that the series converges absolutely.");
    expect(draft.start).toBe(draft.value.length);
    expect(controller.read().inserted).toBe(1);
    expect(sent).toEqual([]);
    expect(notices).toEqual([]);
  });

  it("lands in the middle of the draft when the caret is there", async () => {
    const { controller, draft, answers } = setup("Show that is compact.");
    draft.start = draft.end = "Show that".length;
    controller.press();
    await settle();
    controller.press();
    await settle();
    answers[0].resolve("the unit ball");
    await settle();
    expect(draft.value).toBe("Show that the unit ball is compact.");
    expect(draft.start).toBe("Show that the unit ball".length);
  });

  it.each(["asking", "recording", "transcribing"] as const)("Escape while %s leaves the draft exactly as it was and lets go of the microphone and the request", async (phase) => {
    const { controller, draft, microphone, answers, notices, sent } = setup("Prove that");
    draft.start = draft.end = 5;
    controller.press();
    if (phase !== "asking") await settle();
    if (phase === "transcribing") {
      controller.press();
      await settle();
    }
    expect(controller.read().phase).toBe(phase);
    controller.cancel();
    await settle();
    expect(controller.read().phase).toBe("idle");
    /* An answer that still arrives is ignored. */
    answers[0]?.resolve("words that must never land");
    await settle();
    expect(draft).toMatchObject({ value: "Prove that", start: 5, end: 5 });
    expect(controller.read().inserted).toBe(0);
    expect(sent).toEqual([]);
    expect(notices).toEqual([]);
    expect(draft.focused).toBe(1);
    if (phase === "asking") expect(microphone.cancelled).toBe(1);
    if (phase === "recording") expect(microphone.cancelled).toBe(1);
    if (phase === "transcribing") expect(answers[0].signal.aborted).toBe(true);
  });

  it("Send while recording stops it, and the message goes once with the words in", async () => {
    const { controller, draft, answers, sent } = setup("Prove that");
    expect(controller.takeSend()).toBe(false);
    controller.press();
    await settle();
    expect(controller.takeSend()).toBe(true);
    await settle();
    expect(controller.read().phase).toBe("transcribing");
    expect(sent).toEqual([]);
    answers[0].resolve("the limit exists");
    await settle();
    expect(sent).toEqual(["Prove that the limit exists"]);
    expect(draft.value).toBe("Prove that the limit exists");
    expect(controller.takeSend()).toBe(false);
  });

  it("stops by itself at five minutes, transcribes what it has, and says why it stopped", async () => {
    const { controller, draft, microphone, answers, notices } = setup("");
    microphone.durationMs = DICTATION_LIMIT_MS;
    controller.press();
    await settle();
    await vi.advanceTimersByTimeAsync(DICTATION_LIMIT_MS - 1);
    expect(controller.read().phase).toBe("recording");
    await vi.advanceTimersByTimeAsync(1);
    expect(controller.read().phase).toBe("transcribing");
    expect(microphone.stopped).toBe(1);
    expect(notices).toEqual([{ line: "Dictation stops at 5 minutes", tone: "neutral", retry: undefined }]);
    answers[0].resolve("a long thought");
    await settle();
    expect(draft.value).toBe("a long thought");
  });

  it("does not stop a later recording with an earlier one's limit", async () => {
    const { controller, answers } = setup("");
    controller.press();
    await settle();
    await vi.advanceTimersByTimeAsync(200_000);
    controller.press();
    await settle();
    answers[0].resolve("first");
    await settle();
    controller.press();
    await settle();
    await vi.advanceTimersByTimeAsync(150_000);
    expect(controller.read().phase).toBe("recording");
  });

  it.each([
    ["denied", "Allow the microphone in site settings"],
    ["missing", "No microphone found"],
    ["busy", "The microphone is in use elsewhere"],
    ["unsupported", "This browser cannot record audio"],
  ] as const)("says what to do when the microphone is %s", async (failure, line) => {
    const { controller, draft, notices } = setup("Prove that", {
      open: async () => {
        throw new DictationRefusal(failure);
      },
    });
    controller.press();
    await settle();
    expect(controller.read().phase).toBe("idle");
    expect(notices).toEqual([{ line, tone: "failure", retry: undefined }]);
    expect(draft.value).toBe("Prove that");
  });

  it("does not open the microphone while offline", async () => {
    const { controller, microphone, notices } = setup("", { online: () => false });
    controller.press();
    await settle();
    expect(microphone.opened).toBe(0);
    expect(controller.read().phase).toBe("idle");
    expect(notices).toEqual([{ line: "You are offline", tone: "failure", retry: undefined }]);
  });

  it("keeps the clip when the service is unavailable, and Retry sends the same clip again", async () => {
    const { controller, draft, microphone, answers, notices } = setup("Prove that");
    controller.press();
    await settle();
    controller.press();
    await settle();
    answers[0].reject(new DictationRefusal("unavailable", "Dictation is unavailable right now"));
    await settle();
    expect(controller.read().phase).toBe("idle");
    expect(draft.value).toBe("Prove that");
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ line: "Dictation is unavailable right now", tone: "failure" });
    notices[0].retry?.();
    await settle();
    expect(controller.read().phase).toBe("transcribing");
    expect(microphone.opened).toBe(1);
    answers[1].resolve("the claim holds");
    await settle();
    expect(draft.value).toBe("Prove that the claim holds");
    /* The clip is gone once its words are in: a second Retry does nothing. */
    notices[0].retry?.();
    await settle();
    expect(answers).toHaveLength(2);
  });

  it("says nothing was heard for an empty transcript, and sends nothing", async () => {
    const { controller, draft, answers, notices, sent } = setup("Prove that");
    controller.press();
    await settle();
    controller.takeSend();
    await settle();
    answers[0].resolve("");
    await settle();
    expect(draft.value).toBe("Prove that");
    expect(sent).toEqual([]);
    expect(notices).toEqual([{ line: "No speech heard", tone: "neutral", retry: undefined }]);
  });

  it("drops a tap too short to be speech without a request or a notice", async () => {
    const { controller, microphone, answers, notices } = setup("");
    microphone.durationMs = 120;
    controller.press();
    await settle();
    controller.press();
    await settle();
    expect(controller.read().phase).toBe("idle");
    expect(answers).toEqual([]);
    expect(notices).toEqual([]);
  });

  it("transcribes what it heard when the microphone is unplugged", async () => {
    const { controller, draft, microphone, answers, notices } = setup("");
    controller.press();
    await settle();
    microphone.lost();
    await settle();
    expect(controller.read().phase).toBe("transcribing");
    expect(notices).toEqual([{ line: "The microphone was disconnected", tone: "failure", retry: undefined }]);
    answers[0].resolve("what was said so far");
    await settle();
    expect(draft.value).toBe("what was said so far");
  });

  it("closes a microphone that arrives after the reader cancelled the prompt", async () => {
    const { controller, microphone } = setup("");
    controller.press();
    controller.cancel();
    await settle();
    expect(microphone.opened).toBe(1);
    expect(microphone.cancelled).toBe(1);
    expect(controller.read().phase).toBe("idle");
  });

  it("lets go of everything when the page is left", async () => {
    const { controller, microphone } = setup("");
    controller.press();
    await settle();
    controller.dispose();
    expect(microphone.cancelled).toBe(1);
    expect(controller.read().phase).toBe("idle");
  });
});
