import { AdminPerson } from "@/components/products/axya/admin/AdminPerson";

export default async function AdminPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminPerson id={id} />;
}
