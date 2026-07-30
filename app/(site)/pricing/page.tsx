import { AxyaPricingPage } from "@/components/products/axya/site/PricingPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("pricing");

export default function PricingPage() {
  return <AxyaPricingPage />;
}
