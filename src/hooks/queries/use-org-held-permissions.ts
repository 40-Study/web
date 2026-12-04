"use client";

import { useQuery } from "@tanstack/react-query";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

export type OrgPermissionStatus = "loading" | "ready" | "error";

/**
 * Quyền thực tế của người dùng trong tổ chức đang chọn (GET /auth/me/permissions: quyền server thật sự áp dụng cho vai đang
 * dùng). Các trang /org gate nút và mục theo đây; backend vẫn tự kiểm từng route. Phiên đang kiểm, đang tải hay lỗi thì
 * `has` luôn false (thất bại đóng). Khoá cache theo người dùng + vai + tổ chức để đổi vai không dùng nhầm quyền cũ.
 */
export function useOrgHeldPermissions(orgId: string) {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const roleId = useAuthStore((s) => s.activeUnifiedRole?.id ?? s.activeRole) ?? "";
  const enabled = sessionStatus === "authenticated" && !!orgId;
  const query = useQuery({
    queryKey: ["org-held-permissions", userId, roleId, orgId],
    queryFn: () => authService.getMyPermissions(),
    enabled,
    staleTime: 60_000,
  });
  const granted = enabled && query.data ? query.data : [];
  const status: OrgPermissionStatus = query.data ? "ready" : query.isError ? "error" : "loading";
  return {
    status,
    has: (...permissions: string[]) => permissions.some((p) => granted.includes(p)),
    refetch: query.refetch,
  };
}
