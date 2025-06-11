import type { Metadata } from "next";
import { AxyaNotFound } from "@/components/products/axya/site/SitePages";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return <AxyaNotFound />;
}
