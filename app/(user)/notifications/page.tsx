import type { Metadata } from "next";
import { AxyaNotificationsPage } from "@/components/products/axya/NotificationsPage";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <AxyaNotificationsPage />;
}
