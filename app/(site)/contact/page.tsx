import { AxyaContactPage } from "@/components/products/axya/site/ContactPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("contact");

export default function Page() {
  return <AxyaContactPage />;
}
