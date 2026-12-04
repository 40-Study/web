"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AuthCard } from "@/components/auth/auth-card";
import { SocialLoginButton } from "@/components/auth/social-login-button";
import { AuthFooterLink } from "@/components/auth/auth-footer-link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { AUTH_ROUTES, getRoleHomeRoute } from "@/lib/routes";
import { getRoleFromToken } from "@/lib/jwt";
import { validateEmail } from "@/lib/email-validation";
import { sanitizeRedirect } from "@/lib/safe-redirect";
import { isLoginForPendingCartIntent } from "@/lib/pending-cart-intent";
import { oauthErrorMessage } from "@/lib/oauth-error-message";
import { showComingSoon } from "@/lib/toast-helpers";
import { useLogin } from "@/hooks/queries/use-auth";
import { useRedirectIfAuthenticated } from "@/hooks/use-redirect-if-authenticated";
import { getDeviceInfo, startOAuthFlow } from "@/services/auth.service";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const loginMutation = useLogin();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  // A-01: đã đăng nhập thì về trang chủ vai trò thay vì hiện form.
  const redirecting = useRedirectIfAuthenticated();

  // Lưu redirect URL vào sessionStorage (accept-invitation, mất phiên giữa chừng). Chỉ nhận đường
  // dẫn nội bộ (chống open redirect). Vào /login KHÔNG kèm redirect hợp lệ thì xoá giá trị cũ, để
  // lần đăng nhập tài khoản/vai trò khác trong cùng tab không bị đẩy tới trang của phiên trước.
  const [isForCartIntent, setIsForCartIntent] = useState(false);

  useEffect(() => {
    const redirect = sanitizeRedirect(searchParams.get("redirect"));
    // Đọc sessionStorage trong effect (chỉ ở client) để HTML server và lần render đầu khớp nhau.
    setIsForCartIntent(isLoginForPendingCartIntent(redirect));
    if (redirect) {
      sessionStorage.setItem("auth_redirect", redirect);
    } else {
      sessionStorage.removeItem("auth_redirect");
    }
  }, [searchParams]);

  // Q5-PG-06: lỗi OAuth quay về dưới dạng `?error=`. Báo một lần bằng câu tiếng Việt rồi bỏ tham số khỏi URL
  // (để tải lại trang không báo lại); `id` cố định để StrictMode/chạy lại effect không sinh toast thứ hai.
  useEffect(() => {
    const oauthError = searchParams.get("error");
    if (!oauthError) return;
    toast.error(oauthErrorMessage(oauthError), { id: "oauth-login-error" });
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    window.history.replaceState(window.history.state, "", url.toString());
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // noValidate trên <form>: tự kiểm để lỗi hiện bằng tiếng Việt thay vì tooltip tiếng Anh của trình duyệt
    // (PG-M3 / F-12, QA2 261013) — cùng cách form đăng ký.
    const nextErrors = {
      email: validateEmail(email),
      password: password ? undefined : "Vui lòng nhập mật khẩu",
    };
    if (nextErrors.email || nextErrors.password) {
      setErrors(nextErrors);
      return;
    }
    loginMutation.mutate(
      { email: email.trim(), password, device_info: getDeviceInfo() },
      {
        onSuccess: (response) => {
          const data = response.data;

          // User chưa có role → redirect chọn role
          if (data.needs_role_registration) {
            router.push(AUTH_ROUTES.LOGIN_ROLE);
            return;
          }

          // Direct login (1 role, có access_token) → vào app
          if (data.access_token && !data.session_token) {
            const redirect = sanitizeRedirect(sessionStorage.getItem("auth_redirect"));
            sessionStorage.removeItem("auth_redirect");
            if (redirect) {
              router.push(redirect);
            } else {
              const role =
                data.active_role?.role_name || getRoleFromToken(data.access_token);
              router.push(getRoleHomeRoute(role));
            }
            return;
          }

          // Multi-role → có session_token + roles → chọn role
          if (data.session_token) {
            router.push(AUTH_ROUTES.LOGIN_ROLE);
            return;
          }

          // Fallback
          router.push(AUTH_ROUTES.LOGIN_ROLE);
        },
      }
    );
  };

  // UX-A-07: trước đây `return null` nên lúc kiểm lại phiên / chuyển hướng màn hình trơn hoàn toàn.
  if (redirecting) {
    return (
      <AuthCard>
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          Đang kiểm tra phiên đăng nhập…
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <h1 className="mb-1 text-center text-xl font-semibold text-foreground">Đăng nhập</h1>
      <p className="mb-6 text-center text-sm text-muted-foreground">
        {/* UX-A-03: khách vừa bấm "Thêm vào giỏ" thì nói rõ vì sao phải đăng nhập. */}
        {isForCartIntent ? "Đăng nhập để thêm vào giỏ" : "Chào mừng bạn quay trở lại"}
      </p>

      <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          type="email"
          label="Email"
          placeholder="Nhập email của bạn"
          name="email"
          autoComplete="username"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
          className="h-12"
          required
        />
        <Input
          type="password"
          label="Mật khẩu"
          placeholder="Nhập mật khẩu"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          className="h-12"
          required
        />

        <div className="flex items-center justify-between">
          <div className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
            <Checkbox id="remember-me" checked={rememberMe} onCheckedChange={(checked) => setRememberMe(checked === true)} />
            <Label htmlFor="remember-me" className="cursor-pointer font-normal leading-normal">Nhớ mật khẩu</Label>
          </div>
          <Link
            href={AUTH_ROUTES.FORGOT_PASSWORD}
            className="text-sm font-medium text-primary hover:text-primary"
          >
            Quên mật khẩu?
          </Link>
        </div>

        <Button
          type="submit"
          className="h-12 w-full"
          isLoading={loginMutation.isPending}
          loadingText="Đang đăng nhập..."
        >
          Đăng nhập
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-sm text-muted-foreground">hoặc đăng nhập với</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <SocialLoginButton provider="google" onClick={() => startOAuthFlow("google")} />
        <SocialLoginButton provider="facebook" onClick={() => startOAuthFlow("facebook")} />
        <SocialLoginButton provider="apple" onClick={showComingSoon} />
        <SocialLoginButton provider="github" onClick={() => startOAuthFlow("github")} />
      </div>

      <AuthFooterLink
        text="Chưa có tài khoản?"
        linkText="Đăng ký"
        href={AUTH_ROUTES.REGISTER}
        className="mt-6"
      />
    </AuthCard>
  );
}
