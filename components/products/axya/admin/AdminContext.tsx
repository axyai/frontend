"use client";

import { createContext, useContext } from "react";
import type { AdminMe } from "@/lib/api/admin";

/* What every page of the panel reads from its frame: the administrator, where the panel lives (at the admin host's root, or under /admin elsewhere), and the fresh confirmation sensitive changes need. */
export type AdminContextValue = {
  me: AdminMe;
  /* "" on the admin host, "/admin" on the site or localhost. */
  base: string;
  /* A panel path ("/people") as an address on this host. */
  href: (path: string) => string;
  go: (path: string) => void;
  /* An address in the app itself (Settings), which on the admin host is the site's own domain. */
  appHref: (path: string) => string;
  /* When the session's confirmation runs out, or null. */
  confirmedUntil: Date | null;
  /* Resolves true once the session holds a fresh confirmation: at once when it already does, otherwise after the administrator enters a code; false when they cancel or cannot confirm. */
  ensureConfirmed: (why: string) => Promise<boolean>;
  /* Runs a sensitive change, asking for a code first when needed and once more if the server says the confirmation ran out meanwhile. */
  sensitive: <T>(why: string, run: () => Promise<T>) => Promise<T | null>;
};

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin is used outside the operators' panel.");
  return value;
}
