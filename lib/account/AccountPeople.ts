import type { Product } from "@/lib/dto/common";
import type { AccountUser } from "@/lib/account/AccountApi";

/* Who the shared account is, in the browser. There is no sign-in against the database yet, so each product acts as its sample person (Thry and TeXeR as Razz, Axya as Chris, Eigennote as Marc, as the shells and Settings do), and anything that names a person (an address typed at sign-in, a profile's handle, a sample name in a presence list) is resolved here to one of the five, or to nobody. */

export const ACCOUNT_PEOPLE: readonly AccountUser[] = ["razz", "bour", "marc", "pats", "chris"];
export const isAccountUser = (value: unknown): value is AccountUser => typeof value === "string" && (ACCOUNT_PEOPLE as readonly string[]).includes(value);

/* The person each product's signed-in preview is. */
export const ACCOUNT_USERS: Record<Product, AccountUser> = { thry: "razz", axya: "chris", texer: "razz", eigennote: "marc" };

/* The domains the sample addresses use: the four products' own and the shared account's. */
const SAMPLE_DOMAINS = new Set(["thry.org", "axya.ai", "texer.org", "eigennote.app", "example.org"]);

/* The person behind an address: its local part, when that is one of the five usernames on a sample domain (pats@thry.org is Pats; pats@gmail.com is nobody). */
export function accountUserOfEmail(email: string): AccountUser | null {
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2 || !SAMPLE_DOMAINS.has(parts[1])) return null;
  return isAccountUser(parts[0]) ? parts[0] : null;
}

/* The person a key names: a username (razz), a handle (@razz), an address (razz@thry.org), or a sample name (Razz). */
export function accountUserOf(key: string | null | undefined): AccountUser | null {
  if (!key) return null;
  const text = key.trim().toLowerCase();
  if (text.startsWith("@")) return accountUserOf(text.slice(1));
  if (text.includes("@")) return accountUserOfEmail(text);
  return isAccountUser(text) ? text : null;
}
