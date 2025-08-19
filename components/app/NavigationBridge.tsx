"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerRouter } from "@/lib/navigation";

/* Hands the app's router to the navigation module once, so stores and other code outside React can move between pages without a full reload. Renders nothing. */
export function NavigationBridge() {
  const router = useRouter();
  useEffect(() => {
    registerRouter(router);
    return () => registerRouter(null);
  }, [router]);
  return null;
}
