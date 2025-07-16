import type { Metadata } from "next";
import { AxyaAuthPage } from "@/components/auth/AxyaAuthPage";

export const metadata: Metadata = { title: "Create your account" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function SignupPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  return <AxyaAuthPage mode="sign-up" next={one(params.next)} email={one(params.email)} />;
}
