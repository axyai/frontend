import { AxyaAboutPage } from "@/components/products/axya/site/AboutPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("about");

export default function Page() {
  return <AxyaAboutPage />;
}
