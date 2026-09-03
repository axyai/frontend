import { AxyaCareersPage } from "@/components/products/axya/site/CareersPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("careers");

export default function Page() {
  return <AxyaCareersPage />;
}
