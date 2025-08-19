import { fixedIds } from "@/lib/sample/ids";

/* The sample people (AGENTS.md: Razz, Bour, Marc, Pats, and Chris), with the profile lines QED's hover cards show (lib/thry/qed/Thread.ts), and the fixed clock every seed counts back from, so a reseed always produces the same rows. */

export const people = [
  { id: fixedIds.users.razz, name: "Razz", username: "razz", email: "razz@example.org", initials: "RZ", bio: "Maintains Linear Algebra and Aleph.", affiliation: "Thry", location: "Zurich" },
  { id: fixedIds.users.bour, name: "Bour", username: "bour", email: "bour@example.org", initials: "BO", bio: "Random matrices, spectral gaps.", affiliation: "Paris-Saclay", location: "Lyon" },
  { id: fixedIds.users.marc, name: "Marc", username: "marc", email: "marc@example.org", initials: "MA", bio: "Formalizing things in Lean.", affiliation: null, location: "Vienna" },
  { id: fixedIds.users.pats, name: "Pats", username: "pats", email: "pats@example.org", initials: "PA", bio: "Analysis and probability. Reviews proofs on QED.", affiliation: "ETH Zurich", location: "Zurich" },
  { id: fixedIds.users.chris, name: "Chris", username: "chris", email: "chris@example.org", initials: "CH", bio: "Builds Thry.", affiliation: "Thry", location: "Berlin" },
] as const;

export type Username = (typeof people)[number]["username"];
export const usernames: readonly Username[] = people.map((person) => person.username);
/* A username's id in auth.users. The ids are fixed, so every seed can name them without a lookup. */
export type UserIds = Record<Username, string>;
export const userIds: UserIds = fixedIds.users;

const NOW = Date.UTC(2026, 9, 17, 12, 0, 0);
export const SEED_NOW = new Date(NOW);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/* The moment `days` days and `hours` hours before the fixed clock. */
export const ago = (days: number, hours = 0) => new Date(NOW - (days * 24 + hours) * HOUR);

/* A moment `minutes` before the fixed clock. */
export const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000);

/* A random moment between `fromDays` and `toDays` days before the clock, inside waking hours (07:00 to 23:00 UTC) so activity reads like a person's. */
export function randomMoment(next: () => number, fromDays: number, toDays: number) {
  const day = Math.floor(fromDays + next() * (toDays - fromDays + 1));
  const start = Math.floor(NOW / DAY) * DAY - day * DAY + 7 * HOUR;
  /* On the seed day itself the window closes a minute before the clock, so nothing lands on or after it. */
  const window = Math.max(60_000, Math.min(16 * HOUR, NOW - 60_000 - start));
  return new Date(start + Math.floor(next() * window));
}

/* Midnight UTC of the day `days` before the clock, for date columns. */
export const dayAgo = (days: number) => new Date(Math.floor(NOW / DAY) * DAY - days * DAY);
export const dateString = (date: Date) => date.toISOString().slice(0, 10);
