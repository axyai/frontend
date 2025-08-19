/* Naming a person in a message with @username: finding the "@" being typed, the people it could mean, the text once one is picked, and the mentions in a sent message. The rule for what counts as a mention is the server's (backend/src/notifications/mentions.ts), so what the composer inserts and the bubble draws is exactly what gets the person notified. Pure, so it is tested. */

export type MentionPerson = { id: string; username: string; name: string; avatarUrl: string | null };
export type MentionMatch = { position: number; query: string; people: MentionPerson[] };

/* How many people the menu offers at once. */
export const MENTION_LIMIT = 6;

const fold = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/* The people a typed fragment could mean, best first: a username or a name that starts with it, then a later word of the name that does. */
export function matchPeople(people: readonly MentionPerson[], query: string, limit = MENTION_LIMIT): MentionPerson[] {
  const q = fold(query);
  if (!q) return people.slice(0, limit);
  const rank = (person: MentionPerson) => {
    const username = fold(person.username);
    const name = fold(person.name);
    if (username.startsWith(q) || name.startsWith(q)) return 0;
    if (name.split(/\s+/).some((word) => word.startsWith(q))) return 1;
    return -1;
  };
  return people
    .map((person, index) => ({ person, index, rank: rank(person) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.person);
}

/* The "@" being typed: the last one before the caret, when it starts the text or follows a space or an opening bracket (so an address such as gauss@example.org never opens the menu), with no space typed after it, and at least one person it could mean. */
export function detectMention(text: string, caret: number, people: readonly MentionPerson[]): MentionMatch | null {
  if (!people.length) return null;
  const before = text.slice(0, caret);
  const at = before.lastIndexOf("@");
  if (at === -1) return null;
  if (at > 0 && !/[\s([{"'“‘]/.test(before[at - 1])) return null;
  const query = before.slice(at + 1);
  if (!/^[A-Za-z0-9_.-]{0,39}$/.test(query)) return null;
  const matches = matchPeople(people, query);
  return matches.length ? { position: at, query, people: matches } : null;
}

/* The draft with the typed fragment replaced by `@username` and a space, and where the caret goes. */
export function insertMention(text: string, match: MentionMatch, caret: number, person: MentionPerson): { text: string; caret: number } {
  const after = text.slice(caret);
  const inserted = `@${person.username}${after.startsWith(" ") ? "" : " "}`;
  const next = text.slice(0, match.position) + inserted + after;
  return { text: next, caret: match.position + inserted.length + (after.startsWith(" ") ? 1 : 0) };
}

/* A mention in running text, as the server reads it: `@username` at the start or after a space or an opening bracket, not followed by more of a word or by another "@". One capture group, the mention itself. */
export const MENTION_PATTERN = /(?<=^|[\s([{"'“‘])(@(?:[A-Za-z0-9_][A-Za-z0-9_.-]{0,38}[A-Za-z0-9_]|[A-Za-z0-9_]))(?![A-Za-z0-9_@])/;

/* The person an `@username` names among the chat's people, or null when it names nobody here. */
export function mentionedPerson(mention: string, people: readonly MentionPerson[]): MentionPerson | null {
  const username = mention.replace(/^@/, "").toLowerCase();
  return people.find((person) => person.username.toLowerCase() === username) ?? null;
}
