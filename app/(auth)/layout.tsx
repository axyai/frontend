import type { ReactNode } from "react";

/* Sign-in and sign-up stand alone, without the site's header or footer: each page draws its own frame (components/auth/AxyaAuthPage.tsx). Analytics counts visits; nothing here is ever in a session replay. */
export default function AuthLayout({ children }: { children: ReactNode }) {
}
