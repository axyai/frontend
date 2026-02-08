import { describe, expect, it } from "vitest";
import type { TranscriptPassage } from "../../api/recordings";
import { clock, lengthLabel, marked, mediaKindOf, passageAt, quoteOf, recordingFromAddress, recordingLimitMs, recordingPlace, searchTranscript, sentenceAt, stillAt, transcriptItem, transcriptQuote } from "./Transcript";

/* Two paragraphs of a lecture: three sentences from 0:00, then two from 0:31. */
const passages: TranscriptPassage[] = [
  {
    index: 0,
    start_ms: 0,
    end_ms: 30_000,
    text: "Today we prove the Hilbert basis theorem. Let $I$ be an ideal of $R[x]$. We have to find finitely many polynomials that generate it.",
    speaker: null,
    sentences: [
      { start_ms: 0, end_ms: 9_000, text: "Today we prove the Hilbert basis theorem." },
      { start_ms: 9_500, end_ms: 15_000, text: "Let $I$ be an ideal of $R[x]$." },
      { start_ms: 15_500, end_ms: 30_000, text: "We have to find finitely many polynomials that generate it." },
    ],
  },
  {
    index: 1,
    start_ms: 31_000,
    end_ms: 60_000,
    text: "For each $n$ let $L_n$ be the set of leading coefficients. Each $L_n$ is an idéal of $R$.",
    speaker: null,
    sentences: [
      { start_ms: 31_000, end_ms: 45_000, text: "For each $n$ let $L_n$ be the set of leading coefficients." },
      { start_ms: 45_500, end_ms: 60_000, text: "Each $L_n$ is an idéal of $R$." },
    ],
  },
];

describe("a time as a player shows it", () => {
  it("reads minutes and seconds, and hours when there are any", () => {
    expect([0, 7_900, 762_000, 3_800_000, -5, Number.NaN].map(clock)).toEqual(["0:00", "0:07", "12:42", "1:03:20", "0:00", "0:00"]);
    expect([40_000, 14 * 60_000, 65 * 60_000, 120 * 60_000].map(lengthLabel)).toEqual(["40 s", "14 min", "1 h 5 min", "2 h"]);
  });
});

describe("following playback", () => {
  it("finds the paragraph and the sentence being spoken, and keeps the last one through a pause", () => {
    expect(passageAt(passages, 0)).toBe(0);
    expect(passageAt(passages, 30_500)).toBe(0);
    expect(passageAt(passages, 31_000)).toBe(1);
    expect(passageAt(passages, 9_999_999)).toBe(1);
    expect(passageAt([], 5_000)).toBe(-1);
    expect(sentenceAt(passages[0].sentences, 9_200)).toBe(0);
    expect(sentenceAt(passages[0].sentences, 9_500)).toBe(1);
    expect(sentenceAt(passages[1].sentences, 30_000)).toBe(-1);
  });

  it("shows the still taken at or just before a time", () => {
    const stills = [{ at_ms: 0 }, { at_ms: 12_000 }, { at_ms: 24_000 }];
    expect([0, 11_000, 11_600, 12_000, 99_000].map((ms) => stillAt(stills, ms))).toEqual([0, 0, 1, 1, 2]);
    expect(stillAt([], 5_000)).toBe(-1);
  });
});

describe("searching a transcript", () => {
  it("finds every sentence with all the words, whatever their case or accents, in order of time", () => {
    expect(searchTranscript(passages, "IDEAL").map((hit) => [hit.passage, hit.sentence, hit.start_ms])).toEqual([
      [0, 1, 9_500],
      [1, 1, 45_500],
    ]);
    expect(searchTranscript(passages, "leading coefficients").map((hit) => hit.start_ms)).toEqual([31_000]);
    expect(searchTranscript(passages, "coefficients quaternion")).toEqual([]);
    expect(searchTranscript(passages, "   ")).toEqual([]);
  });

  it("finds a symbol inside a formula", () => {
    expect(searchTranscript(passages, "L_n").map((hit) => hit.start_ms)).toEqual([31_000, 45_500]);
  });
});

describe("marking what a citation points at", () => {
  it("marks every sentence the stretch overlaps", () => {
    expect([...marked(passages, 9_500, 20_000)]).toEqual(["0:1", "0:2"]);
    expect([...marked(passages, 28_000, 46_000)]).toEqual(["0:2", "1:0", "1:1"]);
  });

  it("marks the sentence being spoken for a moment with no length, or one that falls in a pause", () => {
    expect([...marked(passages, 12_000, 12_000)]).toEqual(["0:1"]);
    expect([...marked(passages, 30_400, 30_600)]).toEqual(["0:2"]);
    expect([...marked([], 5_000, 6_000)]).toEqual([]);
  });
});

describe("quoting a selection", () => {
  it("takes the whole sentences the selection runs through, with their times, in either direction", () => {
    const quote = quoteOf(passages, "0:2", "1:0");
    expect(quote).toEqual({ text: "We have to find finitely many polynomials that generate it. For each $n$ let $L_n$ be the set of leading coefficients.", start_ms: 15_500, end_ms: 45_000 });
    expect(quoteOf(passages, "1:0", "0:2")).toEqual(quote);
    expect(quoteOf(passages, "0:1", "0:1")).toEqual({ text: "Let $I$ be an ideal of $R[x]$.", start_ms: 9_500, end_ms: 15_000 });
    expect(quoteOf(passages, "7:0", "7:1")).toBeNull();
  });

  it("goes to the server as a recording, its times, and its words, and comes back as the same chip", () => {
    const item = transcriptItem({ id: "m:quote:0", snippet: "Let $I$ be an ideal of $R[x]$.", fileName: "Seminar", recordingId: "rec-1", startMs: 9_500, endMs: 15_000 });
    expect(item).toMatchObject({ kind: "transcript", fileName: "Seminar", recordingId: "rec-1", startMs: 9_500, endMs: 15_000 });
    expect(transcriptQuote(item!)).toEqual({ recording_id: "rec-1", start_ms: 9_500, end_ms: 15_000, text: "Let $I$ be an ideal of $R[x]$." });
    expect(transcriptItem({ id: "m:quote:1", snippet: "From a paper.", fileName: "paper.pdf", recordingId: null })).toBeNull();
    expect(transcriptQuote({ id: "p", kind: "highlight", text: "From a paper.", pdfId: "pdf-1" })).toBeNull();
  });
});

describe("a source that is a moment of a recording", () => {
  it("shows its time in place of a page, and plays from it", () => {
    expect(recordingPlace({ recordingId: "rec-1", startMs: 762_000, endMs: 790_000 })).toEqual({ recordingId: "rec-1", startMs: 762_000, endMs: 790_000, page: undefined, tag: "Recording", tagTone: "pink", detail: "12:42 to 13:10", openLabel: "Play" });
    expect(recordingPlace({ recordingId: "rec-1", startMs: 5_000, endMs: 5_000 }).detail).toBe("0:05");
  });

  it("leaves a paper's source as it is", () => {
    expect(recordingPlace({ recordingId: null })).toEqual({});
    expect({ page: 3, ...recordingPlace({}) }).toEqual({ page: 3 });
  });
});

describe("a recording in the address", () => {
  it("reads the recording and the second to play from", () => {
    const id = "0b6f2c1e-8d1b-4a53-9a43-0d7c1b7f3a01";
    expect(recordingFromAddress(new URLSearchParams(`panel=media&rec=${id}&t=762`))).toEqual({ recordingId: id, startMs: 762_000 });
    expect(recordingFromAddress(new URLSearchParams(`rec=${id}`))).toEqual({ recordingId: id, startMs: null });
    expect(recordingFromAddress(new URLSearchParams("rec=not-an-id&t=5"))).toBeNull();
    expect(recordingFromAddress(new URLSearchParams("panel=media"))).toBeNull();
  });
});

describe("what a recorder may take", () => {
  it("stops where the file would pass the plan’s largest upload, and never past eight hours", () => {
    /* Free uploads 10 MB: about 39 minutes at 32 kbit/s. Pro uploads 50 MB: over three hours. */
    expect(Math.round(recordingLimitMs(10 * 1_048_576, 32_000) / 60_000)).toBe(39);
    expect(Math.round(recordingLimitMs(50 * 1_048_576, 32_000) / 60_000)).toBe(197);
    expect(recordingLimitMs(200 * 1_048_576, 32_000)).toBe(8 * 3_600_000);
    expect(recordingLimitMs(1_000, 32_000)).toBe(60_000);
  });
});

describe("telling a recording from a paper among chosen files", () => {
  it("goes by the file’s type, and by its name when the browser gave none", () => {
    expect(mediaKindOf({ type: "audio/mpeg", name: "talk.mp3" })).toBe("audio");
    expect(mediaKindOf({ type: "video/mp4", name: "seminar.mp4" })).toBe("video");
    expect(mediaKindOf({ type: "", name: "Colloquium.MKV" })).toBe("video");
    expect(mediaKindOf({ type: "", name: "lecture.m4a" })).toBe("audio");
    expect(mediaKindOf({ type: "application/pdf", name: "paper.pdf" })).toBeNull();
    expect(mediaKindOf({ type: "", name: "notes.txt" })).toBeNull();
  });
});
