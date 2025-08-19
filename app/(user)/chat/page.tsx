import { redirect } from "next/navigation";

/* A chat is addressed by its id; the bare address is a new chat. */
export default function ChatIndexPage() {
  redirect("/new");
}
