import type { Metadata } from "next";
import { AxyaProjectPage } from "@/components/products/axya/ProjectPage";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AxyaProjectPage key={id} projectId={id} />;
}
