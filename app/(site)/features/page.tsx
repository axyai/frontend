import { AxyaFeaturesPage } from "@/components/products/axya/site/FeaturesPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("features");

export default function FeaturesPage() {
  return <AxyaFeaturesPage />;
}
