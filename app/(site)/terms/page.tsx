import { AxyaTermsPage } from "@/components/products/axya/site/LegalPages";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("terms");

export default function Page() {
  return <AxyaTermsPage />;
}
