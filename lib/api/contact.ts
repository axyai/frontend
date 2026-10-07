import { apiFetch } from "@/lib/api/http";

/* The site's contact form: POST /contact. Open to anyone (no session is sent), limited to three messages a minute from one address. `website` is the hidden field no person fills; the server drops a message that has it. */

export type ContactTopic = "question" | "support" | "plans" | "other";

export type ContactMessage = {
  topic: ContactTopic;
  name: string;
  email: string;
  message: string;
  website?: string;
};

export function sendContactMessage(message: ContactMessage, signal?: AbortSignal) {
  return apiFetch<{ sent: true }>("contact", { method: "POST", body: message, auth: false, signal });
}
