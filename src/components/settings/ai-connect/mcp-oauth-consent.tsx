"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bot, ExternalLink, Loader2, ShieldAlert } from "lucide-react";
import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-messages";
import { loginHref } from "@/lib/login-redirect";
import { mcpAccessService, type McpAuthorizeParams } from "@/services/mcp-access.service";
import { useAuthStore } from "@/stores/auth.store";
import { McpScopePicker } from "./mcp-scope-picker";

const ROLE_LABEL: Record<string, string> = { STUDENT: "học sinh", PARENT: "phụ huynh", TEACHER: "giáo viên" };
const PARAM_KEYS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

/** Nội dung trang /oauth/authorize: ai đang xin quyền, quyền gì (chỉ thu hẹp được), Cho phép / Từ chối. */
export function McpOAuthConsent() {
  // Lớp phòng thủ thứ hai sau header X-Frame-Options/frame-ancestors: không vẽ nút đồng ý khi bị nhúng trong khung.
  const [framed, setFramed] = useState(false);
  useEffect(() => {
    try {
      setFramed(window.top !== window.self);
    } catch {
      setFramed(true);
    }
  }, []);
  const search = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const activeRole = useAuthStore((s) => s.activeRole);
  const params = useMemo(
    () => Object.fromEntries(PARAM_KEYS.map((k) => [k, search.get(k) ?? ""])) as unknown as McpAuthorizeParams,
    [search],
  );

  useEffect(() => {
    if (sessionStatus === "anonymous") router.replace(loginHref(`${pathname}?${search.toString()}`));
  }, [sessionStatus, pathname, search, router]);

  const info = useQuery({
    queryKey: ["mcp-oauth-authorize", activeRole, search.toString()],
    queryFn: () => mcpAccessService.authorizeInfo(params),
    enabled: sessionStatus === "authenticated",
    retry: false,
  });
  const [selected, setSelected] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scopes = selected ?? info.data?.requested_scopes ?? [];

  const decide = async (approve: boolean) => {
    setSubmitting(approve ? "approve" : "deny");
    setError(null);
    try {
      const { redirect_to } = await mcpAccessService.authorizeDecision(params, approve, approve ? scopes : [], info.data?.role ?? "");
      window.location.assign(redirect_to); // về ứng dụng AI (https hoặc scheme riêng của ứng dụng)
    } catch (e) {
      setError(getErrorMessage(e, "Không gửi được lựa chọn, bạn thử lại nhé."));
      setSubmitting(null);
    }
  };

  if (framed) {
    return (
      <AuthCard>
        <p className="text-center text-sm text-muted-foreground">Trang cấp quyền phải được mở trực tiếp, không trong khung của trang khác.</p>
      </AuthCard>
    );
  }

  if (sessionStatus !== "authenticated" || info.isLoading) {
    return (
      <AuthCard>
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Đang tải" />
        </div>
      </AuthCard>
    );
  }

  if (info.isError || !info.data) {
    return (
      <AuthCard>
        <div className="space-y-3 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-destructive" aria-hidden />
          <h1 className="text-lg font-semibold text-foreground">Yêu cầu kết nối không hợp lệ</h1>
          <p className="text-sm text-muted-foreground">
            {getErrorMessage(info.error, "Liên kết đã hết hạn hoặc bị sửa. Hãy thử kết nối lại từ ứng dụng AI.")}
          </p>
        </div>
      </AuthCard>
    );
  }

  const d = info.data;
  return (
    <AuthCard className="sm:max-w-lg">
      <div className="space-y-5">
        <div className="space-y-2 text-center">
          <Bot className="mx-auto h-9 w-9 text-primary" aria-hidden />
          <h1 className="text-lg font-semibold text-foreground">
            “{d.client_name}” muốn kết nối với tài khoản của bạn
          </h1>
          <p className="text-sm text-muted-foreground">
            Sau khi cho phép, bạn sẽ quay về <span className="font-medium text-foreground">{d.redirect_host}</span>. Tên ứng dụng do
            chính ứng dụng tự khai, chỉ cho phép nếu bạn vừa bấm kết nối từ ứng dụng đó.
          </p>
        </div>

        {!d.role_allowed ? (
          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
            <p>Vai trò hiện tại không dùng được kết nối AI. Hãy chuyển sang vai trò học sinh, phụ huynh hoặc giáo viên rồi mở lại liên kết này.</p>
            <Link href="/settings" className="inline-flex items-center gap-1 font-medium underline">
              Mở Cài đặt <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              AI sẽ dùng quyền <strong className="text-foreground">{ROLE_LABEL[d.role] ?? d.role}</strong> của bạn, chỉ để{" "}
              <strong className="text-foreground">đọc</strong> những mục bạn chọn. Bạn có thể ngắt kết nối bất cứ lúc nào trong Cài đặt
              &gt; Kết nối AI.
            </p>
            <McpScopePicker scopes={d.scopes} selected={scopes} onChange={setSelected} idPrefix="mcp-consent" />
          </>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={submitting !== null} onClick={() => decide(false)} className="rounded-xl">
            {submitting === "deny" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
            Từ chối
          </Button>
          {d.role_allowed && (
            <Button type="button" disabled={submitting !== null || scopes.length === 0} onClick={() => decide(true)} className="rounded-xl">
              {submitting === "approve" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
              Cho phép
            </Button>
          )}
        </div>
      </div>
    </AuthCard>
  );
}
