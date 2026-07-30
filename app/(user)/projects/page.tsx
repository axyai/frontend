import type { Metadata } from "next";
import { AxyaProjectsPage } from "@/components/products/axya/ProjectsPage";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return <AxyaProjectsPage />;
}
