"use client";

import * as Sentry from "@sentry/nextjs";
import { Inter } from "next/font/google";
import { useEffect } from "react";
import { AxyaRootError } from "@/components/products/axya/site/SitePages";
import { ThemeProvider } from "@thry/ui/theme/ThemeProvider";
import { serializeAppearanceScript } from "@thry/ui/lib/themes";
import "@/app/globals.css";

/* The root layout itself failed, so this screen brings its own document: the stylesheet, the interface font, the reader's theme and motion level applied before the first paint, and the theme provider the error screen reads. */

/* Inter, TeXeR's interface face (SIL Open Font License), served by Next from Google Fonts at build time, so no font file is kept in the repository. */
const sans = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  // An error from the server carries a digest and was reported there (instrumentation.ts); one raised in the browser is reported here.
  useEffect(() => {
    if (!error.digest) Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en" data-theme="dark" data-mode="dark" className={`${sans.variable} dark`} suppressHydrationWarning>
      <head>
        <title>Axya did not load</title>
        <script dangerouslySetInnerHTML={{ __html: serializeAppearanceScript() }} />
      </head>
      <body>
        <ThemeProvider>
          <AxyaRootError digest={error.digest} />
        </ThemeProvider>
      </body>
    </html>
  );
}
