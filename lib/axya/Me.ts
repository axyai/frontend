"use client";

import { useEffect } from "react";
import { signOut, useAccount } from "@/lib/account/useAccount";
import type { AccountUser } from "@/lib/api/account";
import type { Person } from "@/lib/dto/common";
import { initialsOf, personOf } from "@/lib/axya/AxyaApi";
import { failureSentence } from "@razzui/ui/lib/failure";

/* The signed-in person as Axya's pages use them (the profile menu, the greeting's first name, who owns what), from the account's shared store (lib/account/useAccount.ts, GET /users/me). The last person seen is also kept here for code outside React, such as the sidebar store deciding which projects the reader owns; listeners hear when it changes. */

export type AxyaMe = { id: string; name: string; firstName: string; username: string; email: string; avatarUrl: string | null; initials: string; person: Person };

let cached: AxyaMe | null = null;
const listeners = new Set<(me: AxyaMe | null) => void>();

function meOf(user: AccountUser): AxyaMe {
  const person = personOf(user);
  return { id: user.id, name: person.name, firstName: person.name.split(/\s+/)[0] ?? person.name, username: user.username, email: user.email, avatarUrl: user.avatar_url, initials: initialsOf(person.name), person };
}

/* The person as last read, for code outside React. */
export const axyaMe = () => cached;

/* Runs `listener` whenever the signed-in person becomes known or changes. */
export function onAxyaMe(listener: (me: AxyaMe | null) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAxyaMe() {
  const account = useAccount();
  const user = account.user ? meOf(account.user) : null;
  useEffect(() => {
    if (!account.user) return;
    const next = meOf(account.user);
    if (cached?.id === next.id && cached.name === next.name && cached.avatarUrl === next.avatarUrl) return;
    cached = next;
    listeners.forEach((listener) => listener(cached));
  }, [account.user]);
  return {
    status: account.loading ? ("loading" as const) : account.error ? ("error" as const) : ("ready" as const),
    user,
    error: account.error ? failureSentence(account.error) : null,
    retry: () => void account.refresh(),
  };
}

export async function signOutOfAxya() {
  cached = null;
  await signOut();
}
