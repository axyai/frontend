import type { Metadata } from "next";
import { AxyaNewChatPage } from "@/components/products/axya/ChatRoute";

export const metadata: Metadata = { title: "New chat" };

export default function NewChatPage() {
  return <AxyaNewChatPage />;
}
