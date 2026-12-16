import type { PresenceStatus } from "@razzui/ui/people/Presence";

/* Who is in a chat and where they are: the one list the chat header's PresenceStack and TypingIndicator and the Panels pane's collaborators all read, so the chat and its panels agree. Sample state for c1 only (Emmy Noether reading the first sample PDF with a passage selected, Henri Poincaré on the Graph panel, Srinivasa Ramanujan idle with the Whiteboard open); every other chat has nobody. Pointer positions are not here: hosts simulate them through lib/presence/useSimulatedPresence.ts and place them on their own surface. Nothing talks to a network. */

export type AxyaChatPanelName = "PDF" | "Graph" | "Whiteboard" | "Code";

export type AxyaChatPerson = {
  name: string;
  status: PresenceStatus;
  /* The panel the person has open, when they are in one. */
  panel?: AxyaChatPanelName;
  /* The PDF page they are on, 1-based, for the PDF panel. */
  page?: number;
  /* A passage they selected on that page, located by its text in the PDF text fixture. */
  selection?: { documentId: string; text: string };
};

const people: Record<string, readonly AxyaChatPerson[]> = {
  c1: [
    {
      name: "Emmy Noether",
      status: "active",
      panel: "PDF",
      page: 2,
      selection: {
        documentId: "2402.01173",
        text: "Throughout, constants may depend on the sub-Gaussian norm of the entries but never on n.",
      },
    },
    { name: "Henri Poincaré", status: "active", panel: "Graph" },
    { name: "Srinivasa Ramanujan", status: "idle", panel: "Whiteboard" },
  ],
};

const nobody: readonly AxyaChatPerson[] = [];

/* The people in a chat, in a stable order; an empty list for a chat nobody else is in. */
export function axyaChatPeople(chatId: string | null | undefined): readonly AxyaChatPerson[] {
  return (chatId && people[chatId]) || nobody;
}

/* The people in a chat who have one panel open. */
export function axyaPanelPeople(chatId: string | null | undefined, panel: AxyaChatPanelName): AxyaChatPerson[] {
  return axyaChatPeople(chatId).filter((person) => person.panel === panel);
}
