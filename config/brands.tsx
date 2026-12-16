import type { Brand } from "@razzui/ui/brand/Logo";
import { AxyaGlyph } from "@/components/brand/AxyaLoader";

/* Axya's name, marks, and loader, which the root layout gives the kit (BrandProvider): every logo, error page, and loading page reads them from there. The logo is the icon alone, so it is as wide as it is tall. */
export const axya: Brand = { name: "Axya", wordmark: "/logos/axya.svg", mark: "/logos/axya-mark.svg", width: 24, loader: <AxyaGlyph /> };

/* Eigennote's, for the credit under the note and the board it runs. */
export const eigennote: Brand = { name: "Eigennote", wordmark: "/logos/eigennote.svg", mark: "/logos/eigennote-mark.svg" };
