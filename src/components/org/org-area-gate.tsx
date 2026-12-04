"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyRoles, useSwitchRole } from "@/hooks/queries/use-auth";
import { isOrgWorkingRole } from "@/lib/org-permissions";
import { getOrgRoleLabel, getSystemRoleLabel } from "@/lib/role-labels";
import { resolveHomeRoute } from "@/lib/role-resolution";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";

interface OrgAreaGateProps {
  /** "error": không kiểm tra được quyền (mạng/máy chủ). Vẫn đóng, nhưng nói rõ là lỗi và cho thử lại. */
  reason?: "denied" | "error";
  onRetry?: () => void;
}

/**
 * Lối vào khu /org cho người KHÔNG có quyền tổ chức ở vai/tổ chức đang dùng (QA-B-27, GD0). Có vai quản lý tổ chức
 * (chủ, quản trị, giáo vụ, kế toán) ở tổ chức nào thì chuyển vai ngay tại đây (token mới mang active_org_id mà mọi API
 * /org cần); chưa có thì nói rõ lý do và ai cấp.
 */
export function OrgAreaGate({ reason = "denied", onRetry }: OrgAreaGateProps) {
  const { activeRole, activeUnifiedRole, roles: storeRoles } = useAuthStore();
  const myRoles = useMyRoles();
  const switchRole = useSwitchRole();
  const isCurrent = (r: { id: string; organization_id?: string | null }) =>
    !!activeUnifiedRole && activeUnifiedRole.id === r.id && (activeUnifiedRole.organization_id ?? null) === (r.organization_id ?? null);
  const orgRoles = (myRoles.data?.roles ?? storeRoles ?? []).filter(
    (r) => !!r.organization_id && isOrgWorkingRole(normalizeRole(r.role_name)) && !isCurrent(r)
  );
  const currentLabel = getSystemRoleLabel(normalizeRole(activeRole) ?? "");
  const homeHref = resolveHomeRoute(activeRole, storeRoles);

  return (
    // QA8-A09: là landmark <main> duy nhất của trang chặn; id="main-content" là đích của skip link trong app/layout.tsx.
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <Building2 className="mx-auto h-10 w-10 text-primary-600 dark:text-primary-400" aria-hidden="true" />
        <h1 className="mt-3 font-heading text-xl font-semibold text-foreground">Khu quản lý tổ chức</h1>
        {reason === "error" ? (
          <div role="alert" className="mt-2 space-y-3">
            <p className="text-sm text-muted-foreground">Chưa kiểm tra được quyền của bạn trong tổ chức. Vui lòng thử lại.</p>
            {onRetry && (
              <Button variant="outline" onClick={onRetry}>
                Thử lại
              </Button>
            )}
          </div>
        ) : myRoles.isLoading && orgRoles.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Đang kiểm tra vai trò của bạn…</p>
        ) : orgRoles.length > 0 ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Bạn đang dùng vai <strong className="text-foreground">{currentLabel}</strong>, vai này không quản lý tổ chức.
              Chọn vai để chuyển.
            </p>
            <div className="mt-4 space-y-2">
              {orgRoles.map((role) => (
                <Button
                  key={`${role.id}-${role.organization_id ?? ""}`}
                  className="w-full"
                  disabled={switchRole.isPending}
                  isLoading={switchRole.isPending && switchRole.variables?.role_id === role.id}
                  onClick={() =>
                    switchRole.mutate({
                      role_id: role.id,
                      role_type: role.type,
                      organization_id: role.organization_id || undefined,
                    })
                  }
                >
                  {getOrgRoleLabel(normalizeRole(role.role_name) ?? role.role_name)} · {role.organization_name?.trim() || "Tổ chức"}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            Tài khoản của bạn chưa có vai quản lý ở tổ chức nào (chủ, quản trị, giáo vụ hoặc kế toán). Khi chủ tổ chức hoặc
            quản trị hệ thống cấp vai cho bạn, bạn sẽ vào được khu này.
          </p>
        )}
        <Link href={homeHref} className="mt-4 inline-block text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
