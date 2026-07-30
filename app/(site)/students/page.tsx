import { AxyaStudentsPage } from "@/components/products/axya/site/StudentsPage";
import { axyaPageMetadata } from "@/lib/axya/Site";

export const metadata = axyaPageMetadata("students");

export default function StudentsPage() {
  return <AxyaStudentsPage />;
}
