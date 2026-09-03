/* Axya's changelog, newest first: what a person can now do, one plain sentence each, tagged Added, Improved, or Fixed. The newest two entries are given by the day and cover what the first public version holds; the work that led to it is grouped by period, to the month. */

export type ChangeTag = "added" | "improved" | "fixed";

export type ChangeEntry = { tag: ChangeTag; text: string };

export type ChangelogPeriod = {
  id: string;
  /* When: a day for the newest entries, months for the history. */
  when: string;
  title: string;
  entries: readonly ChangeEntry[];
};

export const changeTags: readonly { tag: ChangeTag; label: string }[] = [
  { tag: "added", label: "Added" },
  { tag: "improved", label: "Improved" },
  { tag: "fixed", label: "Fixed" },
];

export const axyaHistory: readonly ChangelogPeriod[] = [
  {
    id: "2026-11-12",
    when: "12 November 2026",
    title: "Fusion, deep research, and working together",
    entries: [
      { tag: "added", text: "Fusion asks several models at once and writes one answer that shows where they agreed and where they did not." },
      { tag: "added", text: "Turn on search and an answer reads papers and the web first, then cites each source." },
      { tag: "added", text: "Deep research plans a hard question, reads what it needs, and writes a report you can check source by source." },
      { tag: "added", text: "Dictate a question instead of typing it." },
      { tag: "added", text: "See who is in a chat, who is typing, and every message as it arrives." },
      { tag: "added", text: "Get a notification, in the app or by email, when you are invited or a report is ready." },
      { tag: "added", text: "Star the chats and projects you return to, and restore anything you delete for 30 days." },
      { tag: "added", text: "See how much of your plan you have used this month, in the sidebar and in Settings." },
      { tag: "improved", text: "A question over your plan's limit stays where you typed it, with the day the limit resets." },
    ],
  },
  {
    id: "2026-11-11",
    when: "11 November 2026",
    title: "Reading, papers, and panels",
    entries: [
      { tag: "added", text: "Add a PDF to a chat and every answer cites the passages it used; each citation opens the paper on that page." },
      { tag: "added", text: "Highlight a passage, comment on it, and send it into your next question." },
      { tag: "added", text: "Answers hold plots, molecules, diagrams, tables, circuits, and proofs, drawn where you read them." },
      { tag: "added", text: "Search OpenAlex, Crossref, arXiv, Semantic Scholar, and PubMed at once, and add any result to a chat." },
      { tag: "added", text: "Keep papers in a library with folders, tags, and notes, and import or export BibTeX, RIS, and CSL JSON." },
      { tag: "added", text: "Open a note, a graph, a whiteboard, or code beside a chat, with every version kept." },
      { tag: "added", text: "Add two-factor sign-in with an authenticator app, and sign out any device from Settings." },
    ],
  },
  {
    id: "2026-05",
    when: "May to October 2026",
    title: "Axeom becomes Axya",
    entries: [
      { tag: "improved", text: "Axeom is now Axya, with a new interface in light and dark." },
      { tag: "added", text: "Use your own API key from a model provider." },
      { tag: "added", text: "Watch an answer arrive as it is written." },
      { tag: "improved", text: "Only a project's owners and admins can invite people to it." },
    ],
  },
  {
    id: "2026-01",
    when: "January to April 2026",
    title: "A safer sign-in",
    entries: [
      { tag: "improved", text: "Sign-in codes work once and lock after repeated wrong tries." },
      { tag: "improved", text: "Signing out of a device ends its session at once." },
    ],
  },
  {
    id: "2025-10",
    when: "October to December 2025",
    title: "Panels, commands, and plans",
    entries: [
      { tag: "added", text: "Open a graph, a whiteboard, or code beside the chat." },
      { tag: "added", text: "Type / for commands, and paste an arXiv id or a DOI to have the paper recognized." },
      { tag: "added", text: "Subscribe to a plan, with billing through Stripe." },
    ],
  },
  {
    id: "2025-07",
    when: "July to September 2025",
    title: "Reading papers",
    entries: [
      { tag: "added", text: "Read a PDF beside the chat." },
      { tag: "added", text: "Highlight a passage and add it to your message." },
      { tag: "fixed", text: "Highlights stay on their words when the page is zoomed." },
    ],
  },
  {
    id: "2025-03",
    when: "March to June 2025",
    title: "The first versions",
    entries: [
      { tag: "added", text: "Sign in with your email address and a one-time code." },
      { tag: "added", text: "Chat with mathematics typeset in the answers." },
      { tag: "added", text: "Group chats into projects and upload files to them." },
    ],
  },
];
