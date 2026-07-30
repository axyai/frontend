import { redirect } from "next/navigation";
import { AxyaSettingsPage } from "@/components/products/axya/AxyaSettings";
import { isAxyaSettingsSection as isSection } from "@/lib/axya/AccountSettings";

type Params = Promise<{ section?: string[] }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

/* /settings is Profile; /settings/<section> opens that section. The old address form (/settings?section=billing, which Stripe still returns to) moves to the path form, keeping the rest of the query. An unknown section goes to /settings. */
export default async function SettingsPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { section: path = [] } = await params;
  const query = await searchParams;
  if (path.length === 0) {
    const legacy = Array.isArray(query.section) ? query.section[0] : query.section;
    if (isSection(legacy)) {
      const rest = new URLSearchParams();
      for (const [key, value] of Object.entries(query)) if (key !== "section" && typeof value === "string") rest.set(key, value);
      const tail = rest.toString();
      redirect(`/settings/${legacy}${tail ? `?${tail}` : ""}`);
    }
    return <AxyaSettingsPage section="profile" />;
  }
  if (path.length > 1 || !isSection(path[0])) redirect("/settings");
  return <AxyaSettingsPage section={path[0]} />;
}
