import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AxyaAccountAdapter } from "@/components/app/AccountAdapter";
import { NavigationBridge } from "@/components/app/NavigationBridge";
import { BrandProvider } from "@razzui/ui/brand/Logo";
import { ThemeProvider } from "@razzui/ui/theme/ThemeProvider";
import { axya } from "@/config/brands";
import { siteConfig } from "@/config/site";
import { RADIUS_STORAGE_KEY, serializeAppearanceScript, serializeEarlierSettings } from "@razzui/ui/lib/themes";
import { WORKSPACE_STORAGE_KEY, serializeWorkspaceScript, type ShellVariant } from "@razzui/ui/lib/workspace";
import "@/lib/polyfills/promise-with-resolvers";
import "katex/dist/katex.min.css";
/* The kit typesets its math (content/Math) with its own KaTeX, a newer release whose markup renamed several classes, so its stylesheet comes too; the two share every rule they both have, and Axya's own KaTeX (the docs' rehype-katex, the editor's math) keeps the stylesheet above. */
import "../node_modules/@razzui/ui/node_modules/katex/dist/katex.min.css";
import "@/app/globals.css";

/* Inter, TeXeR's interface face (SIL Open Font License), served by Next from Google Fonts at build time, so no font file is kept in the repository. */
const sans = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-interface",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: "Axya", template: "%s | Axya" },
  description: siteConfig.description,
  keywords: ["mathematics", "science", "physics", "research", "AI research assistant", "papers", "citations", "deep research"],
};

/* Axya's corners and shell: one global radius of 8px (the kit's is 6px), and the page lifted as a card over the sidebar (the floating shell; the kit's default is docked). The kit's pre-paint script and ThemeProvider read the radius from the reader's saved appearance, and its workspace script reads the shell from the saved layout, so these are written there first, once (the mark below records that this version of Axya's corners has been applied), and both then apply them as if chosen; a reader who changes them afterward keeps their choice, and a layout that already names its shell keeps it. */
const AXYA_RADIUS = 8;
/* DEFAULT_SHELL_VARIANT of lib/axya/ShellStyle.ts, named again here because that module holds hooks and this layout renders on the server. */
const AXYA_SHELL: ShellVariant = "floating";
const AXYA_CORNERS = "1";
const axyaAppearance = `try{var s=localStorage;if(s.getItem("axya-corners")!=="${AXYA_CORNERS}"){s.setItem(${JSON.stringify(RADIUS_STORAGE_KEY)},"${AXYA_RADIUS}");var w={};try{w=JSON.parse(s.getItem(${JSON.stringify(WORKSPACE_STORAGE_KEY)})||"{}")||{}}catch(e){}if(w.variant===undefined&&w.floating===undefined){w.variant="${AXYA_SHELL}";s.setItem(${JSON.stringify(WORKSPACE_STORAGE_KEY)},JSON.stringify(w))}s.setItem("axya-corners","${AXYA_CORNERS}")}}catch(e){}`;
/* Without storage (a private window that refuses it), the radius goes straight onto the root after the kit's script. */
const axyaFallback = `try{localStorage.getItem("x")}catch(e){document.documentElement.style.setProperty("--radius","${AXYA_RADIUS}px")}`;

/* The theme, the motion level, and the workspace layout are applied by an inline script before the first paint, so a reload never flashes the defaults; the attributes on <html> are those defaults. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" data-mode="dark" className={`${sans.variable} dark`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: serializeEarlierSettings() + axyaAppearance + serializeAppearanceScript() + axyaFallback + serializeWorkspaceScript() }} />
      </head>
      <body>
        <ThemeProvider>
          <BrandProvider brand={axya}>
            <AxyaAccountAdapter>
              <NavigationBridge />
              {children}
            </AxyaAccountAdapter>
          </BrandProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
