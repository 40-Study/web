"use client";

import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthPendingCard } from "@/components/auth/auth-pending-card";
import { SocialLoginButton } from "@/components/auth/social-login-button";
import { AuthFooterLink } from "@/components/auth/auth-footer-link";
import { AUTH_ROUTES } from "@/lib/routes";
import { showComingSoon } from "@/lib/toast-helpers";
import { startOAuthFlow } from "@/services/auth.service";
import { useRedirectIfAuthenticated } from "@/hooks/use-redirect-if-authenticated";

export default function RegisterPage() {
  const router = useRouter();
  // A-01: đã đăng nhập thì về trang chủ vai trò thay vì hiện form đăng ký.
  const redirecting = useRedirectIfAuthenticated();
  if (redirecting) return <AuthPendingCard text="Đang kiểm tra phiên đăng nhập…" />;

  return (
    <AuthCard>
      <h1 className="mb-1 text-center text-xl font-semibold text-foreground">
        Đăng ký tài khoản
      </h1>
      <p className="mb-6 text-center text-sm text-muted-foreground">Chọn phương thức đăng ký</p>

      <div className="space-y-3">
        <SocialLoginButton provider="google" onClick={() => startOAuthFlow("google")} />
        <SocialLoginButton provider="facebook" onClick={() => startOAuthFlow("facebook")} />
        <SocialLoginButton provider="apple" onClick={showComingSoon} />
        <SocialLoginButton provider="github" onClick={() => startOAuthFlow("github")} />
        <SocialLoginButton provider="email" onClick={() => router.push(AUTH_ROUTES.REGISTER_FORM)} />
      </div>

      <AuthFooterLink
        text="Bạn đã có tài khoản?"
        linkText="Đăng nhập"
        href={AUTH_ROUTES.LOGIN}
        className="mt-6"
      />
    </AuthCard>
  );
}
