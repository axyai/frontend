import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Settings" };

/* Settings sits in the app's shell, which each section's page draws (components/products/axya/AxyaSettings.tsx), like every other signed-in page. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
