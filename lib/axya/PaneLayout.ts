"use client";

import { useSyncExternalStore } from "react";

export type AxyaPaneLayout = {
  manualRightWidth?: number;
  manualLeftWidth?: number;
};

// App-session geometry only. Independent of account state, conversations, and the catalog's durable layout. A real reload restores A4 sizing; embedded assistants never subscribe.
const defaults: AxyaPaneLayout = {};
let layout = defaults;
const listeners = new Set<() => void>();
const read = () => layout;
const readServer = () => defaults;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Receives the accepted manual width from PageShell; clamping and drag policy stay in the shared shell. */
export function rememberAxyaRightWidth(width: number) {
  if (layout.manualRightWidth === width) return;
  layout = { ...layout, manualRightWidth: width };
  for (const listener of listeners) listener();
}

/** The left pane's dragged width, kept the same way, so every page opens the sidebar at the width the person chose. */
export function rememberAxyaLeftWidth(width: number) {
  if (layout.manualLeftWidth === width) return;
  layout = { ...layout, manualLeftWidth: width };
  for (const listener of listeners) listener();
}

export function useAxyaPaneLayout() {
  return useSyncExternalStore(subscribe, read, readServer);
}
