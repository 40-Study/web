"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthPendingCard } from "@/components/auth/auth-pending-card";
import { AuthFooterLink } from "@/components/auth/auth-footer-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { AUTH_ROUTES } from "@/lib/routes";
import { STORAGE_KEYS } from "@/lib/constants";
import { ApiError } from "@/lib/errors";
import { authErrorMessage, useRegisterRequest } from "@/hooks/queries/use-auth";
import { normalizeEmail } from "@/lib/email-validation";
import { useRedirectIfAuthenticated } from "@/hooks/use-redirect-if-authenticated";
import { mapRegisterServerError, validateRegisterForm, type RegisterFieldErrors, type RegisterFormData as FormData } from "@/lib/register-validation";

export default function RegisterFormPage() {
  const router = useRouter();
  const registerRequest = useRegisterRequest();
  // A-01: đã đăng nhập thì về trang chủ vai trò thay vì hiện form đăng ký.
  const redirecting = useRedirectIfAuthenticated();
  const [formData, setFormData] = useState<FormData>({
    username: "",
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  // Lỗi theo TỪNG field thay vì gộp thành 1 chuỗi chung (mục 14) — form
  // không dùng react-hook-form/zod nên validate bằng object errors thủ công.
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState("");

  // Đăng ký đang chờ đã hết hạn (/otp nhận 410 khi gửi lại mã): điền sẵn email một lần. Đọc trong effect vì
  // sessionStorage chỉ có ở client.
  useEffect(() => {
    sessionStorage.removeItem(STORAGE_KEYS.LEGACY_REGISTER_PAYLOAD);
    const prefill = sessionStorage.getItem(STORAGE_KEYS.REGISTER_PREFILL_EMAIL);
    if (!prefill) return;
    sessionStorage.removeItem(STORAGE_KEYS.REGISTER_PREFILL_EMAIL);
    setFormData((prev) => ({ ...prev, email: prefill }));
  }, []);

  const handleChange = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors = validateRegisterForm(formData);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    try {
      const payload = {
        password: formData.password,
        confirm_password: formData.confirmPassword,
        user_name: formData.username,
        full_name: `${formData.lastName} ${formData.firstName}`.trim() || undefined,
      };
      // Q8-PG-01: email luôn cắt khoảng trắng + chữ thường (một địa chỉ = một tài khoản); trang OTP cũng hiện đúng bản đó.
      const email = normalizeEmail(formData.email);
      await registerRequest.mutateAsync({ email, ...payload });
      // Chỉ lưu email: "Gửi lại mã" không cần mật khẩu nữa (N-07).
      sessionStorage.setItem(STORAGE_KEYS.REGISTER_EMAIL, email);
      router.push(AUTH_ROUTES.OTP);
    } catch (err) {
      // Lỗi từ backend (email trùng, 429...) đã hiện trên form; chỉ log lỗi bất ngờ (Q6-PG-19).
      if (!(err instanceof ApiError)) console.error("Failed to request OTP:", err);
      // Hiện lý do thật (email đã đăng ký, tên đăng nhập trùng, rate-limit...) thay vì một câu chung.
      // Q8-PG-02/07: tên đăng nhập trùng và lỗi theo ô hiện ngay dưới ô nhập thay vì câu chung "Đăng ký thất bại".
      const mapped = mapRegisterServerError(err, (e) => authErrorMessage(e, "Đăng ký thất bại. Vui lòng thử lại."));
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  if (redirecting) return <AuthPendingCard text="Đang kiểm tra phiên đăng nhập…" />;

  return (
    <AuthCard>
      <h1 className="mb-1 text-center text-xl font-semibold text-foreground">
        Đăng ký tài khoản
      </h1>
      <p className="mb-6 text-center text-sm text-muted-foreground">Điền thông tin của bạn</p>

      {/* noValidate: để validate() tự chạy và hiện lỗi tiếng Việt thay vì
          tooltip validate mặc định tiếng Anh của trình duyệt cho input
          type="email"/required (QA khách P3, 260927). */}
      <form method="post" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Tên đăng nhập"
          placeholder="username"
          name="username"
          autoComplete="username"
          value={formData.username}
          onChange={handleChange("username")}
          error={fieldErrors.username}
          className="h-12"
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Họ"
            placeholder="Nguyễn"
            name="family-name"
            autoComplete="family-name"
            value={formData.lastName}
            onChange={handleChange("lastName")}
            error={fieldErrors.lastName}
            className="h-12"
            required
          />
          <Input
            label="Tên"
            placeholder="Văn A"
            name="given-name"
            autoComplete="given-name"
            value={formData.firstName}
            onChange={handleChange("firstName")}
            error={fieldErrors.firstName}
            className="h-12"
            required
          />
        </div>
        <Input
          type="email"
          label="Email"
          placeholder="example@email.com"
          name="email"
          autoComplete="email"
          value={formData.email}
          onChange={handleChange("email")}
          error={fieldErrors.email}
          className="h-12"
          required
        />
        <Input
          type="password"
          label="Mật khẩu"
          placeholder="Tạo mật khẩu"
          name="password"
          autoComplete="new-password"
          value={formData.password}
          onChange={handleChange("password")}
          error={fieldErrors.password}
          className="h-12"
          required
        />
        {/* N-01 (QA4 261123): luật mật khẩu hiện ngay khi gõ, như đặt lại / đổi mật khẩu. */}
        <PasswordChecklist password={formData.password} />
        <Input
          type="password"
          label="Xác nhận mật khẩu"
          placeholder="Nhập lại mật khẩu"
          name="confirm-password"
          autoComplete="new-password"
          value={formData.confirmPassword}
          onChange={handleChange("confirmPassword")}
          error={fieldErrors.confirmPassword}
          className="h-12"
          required
        />

        {formError && <p className="text-sm text-red-500">{formError}</p>}

        <Button
          type="submit"
          className="h-12 w-full"
          isLoading={registerRequest.isPending}
          loadingText="Đang gửi mã..."
        >
          Tiếp tục
        </Button>
      </form>

      <AuthFooterLink
        text="Bạn đã có tài khoản?"
        linkText="Đăng nhập"
        href={AUTH_ROUTES.LOGIN}
        className="mt-6"
      />
    </AuthCard>
  );
}
