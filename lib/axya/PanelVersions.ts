"use client";

import { useSyncExternalStore } from "react";

/* Version history for the chat's versioned panels, as the backend's panels.service keeps it: every save is a numbered version with its author and time, exactly one is current, a diff compares a version with its parent, a save (the panels' autosave) appends a new current version over the current one, and Restore never rewrites history but appends a new current version copied from the chosen one (parent_version_id, restored_from_version). Histories are one per panel, not one per chat. Content is stored as the text the product's PanelDiffViewer formats: the code itself for Code, pretty-printed JSON for Graph (Desmos state). Local sample state in module memory: survives hash navigation, not reload, and nothing is sent anywhere. */

export const axyaVersionedPanels = ["Code", "Graph"] as const;
export type AxyaVersionedPanel = (typeof axyaVersionedPanels)[number];

export type AxyaPanelVersion = {
  id: string;
  number: number;
  author: string;
  /* When the version was saved, as an ISO string; the seeds count back from the seed clock. */
  at: string;
  content: string;
  /* The version this one was saved over; the first has none and so has no diff. */
  parent?: string;
  /* Set when Restore made this version. */
  restoredFrom?: number;
  /* The Code panel's language for this version, when the panel saved one. */
  language?: string;
};

export type AxyaPanelHistory = {
  /* Newest first. */
  versions: AxyaPanelVersion[];
  current: string;
  /* People editing the panel now; restore waits for them, as in the product. */
  editors: string[];
};

const code = [
  `import numpy as np

n = 200
a = np.random.randn(n, n)
h = (a + a.T) / 2
eigs = np.linalg.eigvalsh(h)
print(eigs[:5])`,
  `import numpy as np

n = 200
a = np.random.randn(n, n)
h = (a + a.T) / np.sqrt(2 * n)
eigs = np.linalg.eigvalsh(h)
print(eigs.min(), eigs.max())`,
  `import numpy as np

def smallest_gap(n, rng):
    a = rng.standard_normal((n, n))
    h = (a + a.T) / np.sqrt(2 * n)
    eigs = np.linalg.eigvalsh(h)
    return np.diff(eigs).min()

rng = np.random.default_rng(7)
n = 200
gaps = [smallest_gap(n, rng) for _ in range(500)]
print(np.mean(gaps))`,
  `import numpy as np

def smallest_gap(n, rng):
    a = rng.standard_normal((n, n))
    h = (a + a.T) / np.sqrt(2 * n)
    eigs = np.linalg.eigvalsh(h)
    return np.diff(eigs).min()

rng = np.random.default_rng(7)
n = 200
gaps = [smallest_gap(n, rng) for _ in range(500)]
scaled = np.array(gaps) * n ** 1.5
print(scaled.mean(), np.median(scaled))`,
];

const graph = [
  { expressions: [{ id: "1", latex: "y=\\frac{1}{2\\pi}\\sqrt{4-x^2}" }] },
  {
    expressions: [
      { id: "1", latex: "y=\\frac{1}{2\\pi a^2}\\sqrt{4a^2-x^2}" },
      { id: "2", latex: "a=1", slider: { min: 0.5, max: 2 } },
    ],
  },
  {
    expressions: [
      { id: "1", latex: "y=\\frac{1}{2\\pi a^2}\\sqrt{4a^2-x^2}" },
      { id: "2", latex: "a=1", slider: { min: 0.5, max: 2 } },
      { id: "3", latex: "p(s)=\\frac{32}{\\pi^2}s^2e^{-4s^2/\\pi}" },
    ],
  },
].map((state) => JSON.stringify(state, null, 2));

/* The seed clock (db/seed's fixed now); sample versions are counted back from it in hours. */
const SEED_NOW = Date.parse("2026-10-17T12:00:00Z");
const hoursBefore = (hours: number) => new Date(SEED_NOW - hours * 3_600_000).toISOString();

function seed(
  panel: AxyaVersionedPanel,
  contents: string[],
  people: { author: string; hoursAgo: number }[],
  editors: string[],
): AxyaPanelHistory {
  const key = panel.toLowerCase();
  const versions = contents.map((content, index) => ({
    id: `${key}-v${index + 1}`,
    number: index + 1,
    content,
    parent: index > 0 ? `${key}-v${index}` : undefined,
    author: people[index].author,
    at: hoursBefore(people[index].hoursAgo),
  }));
  return {
    versions: versions.reverse(),
    current: `${key}-v${contents.length}`,
    editors,
  };
}

const initial: Record<AxyaVersionedPanel, AxyaPanelHistory> = {
  Code: seed(
    "Code",
    code,
    [
      { author: "Maryam Mirzakhani", hoursAgo: 72 },
      { author: "Emmy Noether", hoursAgo: 49 },
      { author: "Maryam Mirzakhani", hoursAgo: 26 },
      { author: "Srinivasa Ramanujan", hoursAgo: 2 },
    ],
    [],
  ),
  Graph: seed(
    "Graph",
    graph,
    [
      { author: "Henri Poincaré", hoursAgo: 170 },
      { author: "Maryam Mirzakhani", hoursAgo: 98 },
      { author: "Emmy Noether", hoursAgo: 27 },
    ],
    ["Emmy Noether"],
  ),
};

let state = initial;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const notify = () => listeners.forEach((listener) => listener());

export function useAxyaPanelHistory(panel: AxyaVersionedPanel) {
  return useSyncExternalStore(
    subscribe,
    () => state[panel],
    () => initial[panel],
  );
}

/* The current version of a history; every seeded and saved history has one. */
export function currentAxyaPanelVersion(history: AxyaPanelHistory): AxyaPanelVersion {
  return history.versions.find((version) => version.id === history.current) ?? history.versions[0];
}

const nextNumber = (history: AxyaPanelHistory) =>
  Math.max(0, ...history.versions.map((version) => version.number)) + 1;

let nextSave = 1;
/* The backend's saveContent: a new version numbered one past the highest, saved over the current one, which it replaces as current. Saving what the current version already holds adds nothing and returns it. */
export function saveAxyaPanelVersion(
  panel: AxyaVersionedPanel,
  content: string,
  author = "Maryam Mirzakhani",
  extra?: { language?: string },
): AxyaPanelVersion {
  const history = state[panel];
  const current = currentAxyaPanelVersion(history);
  if (current && current.content === content) return current;
  const saved: AxyaPanelVersion = {
    id: `${panel.toLowerCase()}-save-${nextSave++}`,
    number: nextNumber(history),
    author,
    at: new Date().toISOString(),
    content,
    parent: current?.id,
    ...(extra?.language !== undefined ? { language: extra.language } : {}),
  };
  state = {
    ...state,
    [panel]: { ...history, versions: [saved, ...history.versions], current: saved.id },
  };
  notify();
  return saved;
}

/* Adds or removes a person among the panel's editors; History's Restore waits while anyone holds unsaved changes. */
export function setAxyaPanelEditing(panel: AxyaVersionedPanel, author: string, editing: boolean) {
  const history = state[panel];
  const has = history.editors.includes(author);
  if (editing === has) return;
  state = {
    ...state,
    [panel]: {
      ...history,
      editors: editing ? [...history.editors, author] : history.editors.filter((name) => name !== author),
    },
  };
  notify();
}

let nextRestore = 1;
/* The backend's restoreVersion: the chosen content becomes a new current version on top. */
export function restoreAxyaPanelVersion(
  panel: AxyaVersionedPanel,
  id: string,
  author = "Maryam Mirzakhani",
) {
  const history = state[panel];
  const source = history.versions.find((version) => version.id === id);
  if (!source) return;
  const restored: AxyaPanelVersion = {
    id: `${panel.toLowerCase()}-restore-${nextRestore++}`,
    number: nextNumber(history),
    author,
    at: new Date().toISOString(),
    content: source.content,
    parent: source.id,
    restoredFrom: source.number,
    ...(source.language !== undefined ? { language: source.language } : {}),
  };
  state = {
    ...state,
    [panel]: {
      ...history,
      versions: [restored, ...history.versions],
      current: restored.id,
    },
  };
  notify();
}

export type DiffLine = {
  kind: "same" | "added" | "removed";
  text: string;
  /* Line numbers in the old and new text, for the gutters. */
  old?: number;
  new?: number;
};
