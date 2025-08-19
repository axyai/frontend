"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";

/* The id of the replay recorder's script element (Analytics.tsx), which only the public site loads. */
export const RECORDER_SCRIPT_ID = "umami-recorder";

const subscribe = () => () => {};
const recorderPresent = () => document.getElementById(RECORDER_SCRIPT_ID) !== null;

/* Keeps a part of Axya out of session replays. The recorder loads on the public site only, but a visitor who moves from the site into the app without a full page load would carry it along: then nothing here is drawn, and the page loads again from the server, where no recorder is added. A page opened directly never has the recorder, so it draws at once. */
export function ReplayFree({ children }: { children: ReactNode }) {
  const recording = useSyncExternalStore(subscribe, recorderPresent, () => false);
  useEffect(() => {
    if (recording) window.location.reload();
  }, [recording]);
  return recording ? null : children;
}
