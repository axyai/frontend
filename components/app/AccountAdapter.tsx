"use client";

import { useMemo, type ReactNode } from "react";
import { AccountAdapterProvider, useAccountAdapter } from "@razzui/ui/account/AccountAdapter";
import { useAccountFace } from "@/lib/account/AccountFaces";

/* What the kit's account-aware parts read from Axya: the saved face of whoever a name or an address names (lib/account/AccountFaces.ts), so the face the reader chose, a photo or a generated style, is the one the kit's presence stacks, live cursors, and comment threads draw. Axya signs in through its own flow (components/auth), so the kit's code checks and API keys keep the kit's defaults, which nothing in Axya reaches. */
export function AxyaAccountAdapter({ children }: { children: ReactNode }) {
  const kit = useAccountAdapter();
  const adapter = useMemo(() => ({ ...kit, useFace: useAccountFace }), [kit]);
  return <AccountAdapterProvider adapter={adapter}>{children}</AccountAdapterProvider>;
}
