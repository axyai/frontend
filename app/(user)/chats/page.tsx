import type { Metadata } from "next";
import { AxyaChatsPage } from "@/components/products/axya/ChatsPage";

export const metadata: Metadata = { title: "Chats" };

export default function ChatsPage() {
  return <AxyaChatsPage />;
}
