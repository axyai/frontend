"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { LiveConnection } from "@/lib/axya/live/LiveConnection";
import { fusionBlock, parseClaims, type DraftLabel, type DraftStatus, type FusionRecord } from "./FusionFormat";

/* A fusion while it runs: the drafting lanes and the final model, built from the stream's events (this page's own question) or the live connection's (someone else's in a shared chat), and read by the reply's frame until the stored reply, with its block, takes over. Pure reducer plus a small store keyed by run. */

export type LaneStatus = "running" | DraftStatus;

export type Lane = {
  label: DraftLabel;
  provider: string;
  providerName: string;
  model: string;
  name: string;
  status: LaneStatus;
  note: string | null;
  text: string;
  claims: number;
  /* When the lane started and ended, in ms on this page's clock. */
  startedAt: number;
  endedAt: number | null;
};

export type FusionRun = {
  source: string;
  /* drafting: lanes are writing. writing: the final model is writing (or one draft is the answer). ended: the stream ended without a stored reply here (stopped, failed). */
  phase: "drafting" | "writing" | "ended";
  mode: "fused" | "single" | null;
  lanes: Lane[];
  writer: { provider: string; providerName: string; model: string; name: string };
  calls: number;
  message: string | null;
  trimmed: boolean;
  startedAt: number;
  writingAt: number | null;
};

type ModelWire = { provider: string; provider_name: string; model: string; model_name: string };
type DraftWire = ModelWire & { label: DraftLabel; status: "running" | "left_out"; note: string | null };

/* The events a run is built from: the stream's own (`fusion`, `draft`, `draft_end`, `fusing`) and the live connection's (`reply.fusion`, `reply.draft` with its offset, `reply.draft_end`, `reply.fusing`). */
type Started = { source: string; drafts: DraftWire[]; writer: ModelWire; calls: number };
type Ended = { label: DraftLabel; status: DraftStatus; message: string | null; claims: number };
type Fusing = { mode: "fused" | "single"; drafts: DraftLabel[]; message: string | null; trimmed: boolean; writer: ModelWire };

/* The stream's own events (lib/api/stream.ts). */
export type FusionStreamEvent = ({ type: "fusion" } & Started) | { type: "draft"; label: DraftLabel; delta: string } | ({ type: "draft_end" } & Ended) | ({ type: "fusing" } & Fusing);

export type FusionWireEvent = FusionStreamEvent | ({ type: "reply.fusion" } & Started) | { type: "reply.draft"; label: DraftLabel; delta: string; offset: number } | ({ type: "reply.draft_end" } & Ended) | ({ type: "reply.fusing" } & Fusing);

export const isFusionEvent = (event: { type: string }): event is FusionStreamEvent => event.type === "fusion" || event.type === "draft" || event.type === "draft_end" || event.type === "fusing";

export function reduceRun(run: FusionRun | null, event: FusionWireEvent, now: number): FusionRun | null {
  switch (event.type) {
    case "fusion":
    case "reply.fusion":
      return {
        source: event.source,
        phase: "drafting",
        mode: null,
        lanes: event.drafts.map((draft) => ({ label: draft.label, provider: draft.provider, providerName: draft.provider_name, model: draft.model, name: draft.model_name, status: draft.status, note: draft.note, text: "", claims: 0, startedAt: now, endedAt: draft.status === "left_out" ? now : null })),
        writer: { provider: event.writer.provider, providerName: event.writer.provider_name, model: event.writer.model, name: event.writer.model_name },
        calls: event.calls,
        message: null,
        trimmed: false,
        startedAt: now,
        writingAt: null,
      };
    case "draft":
    case "reply.draft": {
      if (!run) return run;
      const offset = event.type === "reply.draft" ? event.offset : null;
      return {
        ...run,
        lanes: run.lanes.map((lane) => {
          if (lane.label !== event.label) return lane;
          /* Text from the live connection carries where it starts, so a piece seen twice is not added twice. */
          const text = offset === null ? lane.text + event.delta : lane.text.slice(0, Math.min(offset, lane.text.length)) + event.delta;
          return { ...lane, text };
        }),
      };
    }
    case "draft_end":
    case "reply.draft_end":
      if (!run) return run;
      return { ...run, lanes: run.lanes.map((lane) => (lane.label === event.label ? { ...lane, status: event.status, note: event.message ?? lane.note, claims: event.claims, endedAt: now } : lane)) };
    case "fusing":
    case "reply.fusing":
      if (!run) return run;
      return { ...run, phase: "writing", mode: event.mode, message: event.message, trimmed: event.trimmed, writer: { provider: event.writer.provider, providerName: event.writer.provider_name, model: event.writer.model, name: event.writer.model_name }, writingAt: now };
  }
}

/* A run that ended without its stored reply reaching this page (Stop, or a failure before the answer): its record, for the block this page keeps with what arrived, as the server stores it. */
export function recordOf(run: FusionRun, stopped: boolean): FusionRecord {
  const at = (time: number | null) => (time === null ? 0 : Math.max(0, time - run.startedAt));
  return {
    v: 1,
    source: run.source,
    mode: run.mode === "single" ? "single" : run.mode === "fused" ? "fused" : "none",
    note: run.mode === null && stopped ? "Stopped while the models were drafting." : run.message,
    writer: { provider: run.writer.provider, provider_name: run.writer.providerName, model: run.writer.model, name: run.writer.name },
    drafts: run.lanes.map((lane) => {
      const claims = parseClaims(lane.text);
      return {
        label: lane.label,
        provider: lane.provider,
        provider_name: lane.providerName,
        model: lane.model,
        name: lane.name,
        status: lane.status === "running" ? "stopped" : lane.status,
        note: lane.note,
        text: lane.text,
        cut: false,
        claims,
        offered: lane.status === "complete" && run.mode !== null ? claims.length : 0,
        input_tokens: 0,
        output_tokens: 0,
        start_ms: at(lane.startedAt),
        end_ms: at(lane.endedAt ?? Date.now()),
      };
    }),
    support: { checked: 0, dropped: 0, unverifiable: 0, own: 0, marks: 0 },
    calls: run.lanes.filter((lane) => lane.status !== "left_out").length + (run.mode === "fused" ? 1 : 0),
    input_tokens: 0,
    output_tokens: 0,
    final_start_ms: run.writingAt === null ? null : at(run.writingAt),
    final_end_ms: run.writingAt === null ? null : at(Date.now()),
  };
}

/* The block a page keeps with a reply it stopped. */
export const stoppedBlock = (run: FusionRun) => `\n\n${fusionBlock(recordOf(run, true))}`;

/* ---------- The store ---------- */

const runs = new Map<string, FusionRun>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/* This page's own run in a chat, and someone else's by the question it answers. */
export const ownRun = (chatId: string) => `own:${chatId}`;
export const remoteRun = (questionRowId: string) => `remote:${questionRowId}`;

export function applyRunEvent(key: string, event: FusionWireEvent) {
  const next = reduceRun(runs.get(key) ?? null, event, Date.now());
  if (next) runs.set(key, next);
  changed();
}

export function endRun(key: string) {
  const run = runs.get(key);
  if (!run || run.phase === "ended") return;
  runs.set(key, { ...run, phase: "ended" });
  changed();
}

export function clearRun(key: string) {
  if (!runs.delete(key)) return;
  changed();
}

export const runNow = (key: string) => runs.get(key) ?? null;

export function useFusionRun(key: string | null): FusionRun | null {
  return useSyncExternalStore(
    subscribe,
    () => (key ? (runs.get(key) ?? null) : null),
    () => null,
  );
}

const LIVE_TYPES = new Set(["reply.fusion", "reply.draft", "reply.draft_end", "reply.fusing"]);

/* Someone else's fusion in a shared chat, from the live connection: each event goes to the run of the question it answers, and the run is let go once the stored reply has arrived (it carries the comparison). */
export function useFusionLive(connection: LiveConnection | null) {
  useEffect(() => {
    if (!connection) return;
    return connection.on((event) => {
      const question = typeof event.user_message_id === "string" ? event.user_message_id : null;
      if (!question) return;
      if (LIVE_TYPES.has(event.type)) applyRunEvent(remoteRun(question), event as unknown as FusionWireEvent);
      else if (event.type === "reply.finished") {
        if (event.message) clearRun(remoteRun(question));
        else endRun(remoteRun(question));
      }
    });
  }, [connection]);
}
