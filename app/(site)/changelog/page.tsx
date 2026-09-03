import { AxyaChangelogPage } from "@/components/products/axya/site/ChangelogPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("changelog");

export default function ChangelogPage() {
  return <AxyaChangelogPage />;
}
