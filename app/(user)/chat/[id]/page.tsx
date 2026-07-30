import type { Metadata } from "next";
import { AxyaChatPage } from "@/components/products/axya/ChatRoute";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AxyaChatPage key={id} chatId={id} />;
}
