import type { Metadata } from "next";
import { AxyaCardsPage } from "@/components/products/axya/CardsPage";

export const metadata: Metadata = { title: "Cards" };

export default function CardsPage() {
  return <AxyaCardsPage />;
}
