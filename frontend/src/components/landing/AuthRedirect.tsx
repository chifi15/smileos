"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";

/** Si ya hay sesión iniciada, manda al dashboard (la landing es solo para visitantes nuevos). */
export default function AuthRedirect() {
  const { isAuthenticated, isInitializing } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isInitializing && isAuthenticated) router.replace("/dashboard");
  }, [isInitializing, isAuthenticated, router]);

  return null;
}
