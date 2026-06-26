import { redirect } from "next/navigation";

/* The profile lives in Settings now. */
export default function ProfilePage() {
  redirect("/settings/profile");
}
