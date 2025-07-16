/* The shapes of notifications and how each kind is delivered. */
import type { Page, Person } from "@/lib/dto/common";

export type NotificationDto = { id: string; kind: string; actor: Person | null; title: string; excerpt: string | null; target: string | null; at: string; read: boolean };

export type NotificationPageDto = Page<NotificationDto> & { unread: number };

export type Delivery = "in_app" | "email" | "both" | "off";
