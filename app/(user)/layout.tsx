import type { ReactNode } from "react";
import { Analytics } from "@/components/app/Analytics";
import { ReplayFree } from "@/components/app/ReplayFree";
import { AxyaAppFrame } from "@/components/products/axya/AppFrame";

/* The signed-in part of Axya. Each page draws the Axya shell (components/products/axya/Shell.tsx) with its own header and panes; this frame gives them the live data. Analytics counts visits here, and nothing here is ever in a session replay. */
export default function UserLayout({ children }: { children: ReactNode }) {
  return (
    <ReplayFree>
      <AxyaAppFrame>{children}</AxyaAppFrame>
      <Analytics />
    </ReplayFree>
  );
}
