import type { Metadata } from "next";
import { AxyaGraphPage } from "@/components/products/axya/GraphPage";

export const metadata: Metadata = { title: "Graph" };

export default function GraphPage() {
  return <AxyaGraphPage />;
}
