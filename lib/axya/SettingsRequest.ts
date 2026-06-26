"use client";

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";

/* A request to open Axya's Settings at a section, from anywhere inside an AxyaShell (ModelPicker's Manage models, ModelsDialog's footer). The shell listens and opens ProductSettingsDialog with `initial`; where no AxyaShell listens (Thry's embedded assistant, a library example on its own), useAxyaSettingsAvailable is false and the entry points hide. Module memory, one listener list for the page. */

type Handler = (section?: string) => void;
const handlers = new Set<Handler>();
const watchers = new Set<() => void>();
const notify = () => watchers.forEach((watcher) => watcher());

/* Opens Axya Settings at `section` ("models", "billing", ...) in every listening shell; returns false when none listens. */
export function openAxyaSettings(section?: string): boolean {
  if (handlers.size === 0) return false;
  handlers.forEach((handler) => handler(section));
  return true;
}

/* True while an AxyaShell listens for settings requests. */
export function useAxyaSettingsAvailable(): boolean {
  return useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => {
        watchers.delete(watcher);
      };
    },
    () => handlers.size > 0,
    () => false,
  );
}

/* The shell's side: calls the latest `handler` for every request while mounted. */
export function useAxyaSettingsRequests(handler: Handler, enabled = true) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!enabled) return;
    const listen: Handler = (section) => latest.current(section);
    handlers.add(listen);
    notify();
    return () => {
      handlers.delete(listen);
      notify();
    };
  }, [enabled]);
}
