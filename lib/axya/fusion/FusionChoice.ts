"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readFusionOptions, type FusionLineup, type FusionOptions } from "@/lib/api/fusion";
import { lineupIn } from "@/lib/axya/fusion/FusionLineup";

export { candidateOf, lineupIn } from "@/lib/axya/fusion/FusionLineup";
import { failureSentence } from "@razzui/ui/lib/failure";

/* Whether the composer asks with Fusion, and with which models: the server's options (GET /ai/fusion, read once a session), the person's own lineup when they changed it, and the switch. Fusion is never the default: the switch starts off on every visit and is never saved, so the next session (and a reload) asks the person's own default model until they choose Fusion again; only the lineup is kept in this browser. */

type State = { status: "loading" | "ready" | "error"; error: string | null; options: FusionOptions | null; on: boolean; lineup: FusionLineup | null };

const STORAGE = "axya-fusion";
const initial: State = { status: "loading", error: null, options: null, on: false, lineup: null };
let state = initial;
let started = false;
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
  try {
    window.localStorage.setItem(STORAGE, JSON.stringify({ lineup: state.lineup }));
  } catch {
    /* A page without storage keeps the choice for this visit only. */
  }
}

function storedLineup(): FusionLineup | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE) ?? "null") as { lineup?: FusionLineup | null } | null;
    return raw?.lineup && Array.isArray(raw.lineup.drafters) ? raw.lineup : null;
  } catch {
    return null;
  }
}

async function read() {
  started = true;
  if (state.status !== "loading") state = { ...state, status: "loading", error: null };
  const lineup = typeof window === "undefined" ? null : storedLineup();
  try {
    const options = await readFusionOptions();
    set({ status: "ready", error: null, options, on: false, lineup });
  } catch (error) {
    set({ status: "error", error: failureSentence(error, "Could not read the Fusion models."), on: false });
  }
}

/* Turns Fusion on or off for the next questions. */
export function chooseFusion(on: boolean) {
  set({ on: on && Boolean(state.options?.available) });
}

/* The person's own lineup; null goes back to the default. */
export function setFusionLineup(lineup: FusionLineup | null) {
  set({ lineup });
}

/* What the next question sends: the lineup when Fusion is on and can run, else nothing. */
export function fusionRequest(): FusionLineup | null {
  if (!state.on || !state.options?.available) return null;
  return lineupIn(state.options, state.lineup);
}

export function useFusionChoice() {
  useEffect(() => {
    if (!started) void read();
  }, []);
  const snapshot = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => initial,
  );
  const lineup = lineupIn(snapshot.options, snapshot.lineup);
  return { ...snapshot, lineup, on: snapshot.on && Boolean(snapshot.options?.available), calls: lineup ? lineup.drafters.length + 1 : 0 };
}
