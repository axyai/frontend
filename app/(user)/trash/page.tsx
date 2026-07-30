import type { Metadata } from "next";
import { AxyaTrashPage } from "@/components/products/axya/TrashPage";

export const metadata: Metadata = { title: "Trash" };

export default function TrashPage() {
  return <AxyaTrashPage />;
}
