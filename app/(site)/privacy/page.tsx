import { AxyaPrivacyPage } from "@/components/products/axya/site/LegalPages";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("privacy");

export default function Page() {
  return <AxyaPrivacyPage />;
}
