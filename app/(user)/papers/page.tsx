import { Suspense } from "react";
import type { Metadata } from "next";
import { AxyaPapersPage, AxyaPapersLoading } from "@/components/products/axya/PapersPage";

export const metadata: Metadata = { title: "Papers" };

/* The page reads its search from the address, which needs a Suspense boundary to render on the server. Its fallback is the shell itself, so the sidebar stays on screen while the page arrives. */
export default function PapersPage() {
  return (
    <Suspense fallback={<AxyaPapersLoading />}>
      <AxyaPapersPage />
    </Suspense>
  );
}
