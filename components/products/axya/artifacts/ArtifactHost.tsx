"use client";

import { createContext, useContext, type ReactNode } from "react";

/* What an artifact in a reply can reach of the chat it is in: the chat's id (a `cards` artifact saves its cards with it) and the composer (a finished quiz's Send my answers puts what the reader did there). The chat page provides it around its thread; elsewhere (the docs, the library's examples) there is none, and the artifact offers neither. */
export type ArtifactHostValue = { chatId: string; toComposer: (text: string) => void };

const ArtifactHost = createContext<ArtifactHostValue | null>(null);

export function ArtifactHostProvider({ value, children }: { value: ArtifactHostValue; children: ReactNode }) {
  return <ArtifactHost.Provider value={value}>{children}</ArtifactHost.Provider>;
}

export function useArtifactHost() {
  return useContext(ArtifactHost);
}
