import { AxyaHomePage } from "@/components/products/axya/site/HomePage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("home");

export default function HomePage() {
  return <AxyaHomePage />;
}
