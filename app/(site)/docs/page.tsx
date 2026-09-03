import { DocsOverview } from "@/components/products/axya/site/DocsOverview";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("docs");

export default function DocsPage() {
  return <DocsOverview />;
}
