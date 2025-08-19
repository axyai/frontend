import type { ReactNode } from "react";
import { Analytics } from "@/components/app/Analytics";
import { ReplayFree } from "@/components/app/ReplayFree";

/* Sign-in and sign-up stand alone, without the site's header or footer: each page draws its own frame (components/auth/AxyaAuthPage.tsx). Analytics counts visits; nothing here is ever in a session replay. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <ReplayFree>
      <main className="flex min-h-svh w-full bg-background text-foreground">{children}</main>
      <Analytics />
    </ReplayFree>
  );
}
