"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AuthPendingCard } from "@/components/auth/auth-pending-card";
import { AUTH_ROUTES } from "@/lib/routes";

/**
 * Organization selection is now embedded in the unified role selection flow.
 * Org roles appear as "Role - OrgName" in the role selection page.
 * This page redirects to /login/role for backward compatibility.
 */
export default function LoginOrganizationPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(AUTH_ROUTES.LOGIN_ROLE);
  }, [router]);

  return <AuthPendingCard text="Đang chuyển hướng…" />;
}
