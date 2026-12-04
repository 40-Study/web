import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { pickOrgPermissions, type OrgPermission } from "@/lib/org-permissions";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

export const orgPermissionKeys = {
  all: ["auth", "org-permissions"] as const,
  scope: (userId: string, role: string, orgId: string) => [...orgPermissionKeys.all, userId, role, orgId] as const,
};

/**
 * - `none`: chưa đăng nhập hoặc vai đang dùng không gắn tổ chức (không có quyền tổ chức nào để hỏi).
 * - `loading` / `error`: chưa biết. Nơi gác phải ĐÓNG (không hiện nội dung, không hiện nút).
 * - `ready`: đã có tập quyền tổ chức của vai đang dùng trong tổ chức đang chọn.
 */
export type OrgPermissionStatus = "none" | "loading" | "error" | "ready";

export interface OrgPermissionsState {
  status: OrgPermissionStatus;
  permissions: readonly OrgPermission[];
  /** Có ÍT NHẤT một quyền trong danh sách (any-of). Ngoài trạng thái `ready` luôn false. */
  hasAny: (perms: readonly OrgPermission[]) => boolean;
  refetch: () => void;
}

const EMPTY: readonly OrgPermission[] = [];

/**
 * Quyền tổ chức THỰC TẾ của người gọi trong tổ chức đang chọn, đọc từ GET /auth/me/permissions (backend gộp quyền
 * system role của vai đang chọn với mọi org role còn hiệu lực trong active_org_id). Khoá cache theo người dùng + vai +
 * tổ chức nên đổi vai/tổ chức không dùng nhầm quyền cũ. `enabled: false` để nơi chỉ cần quyền trong vài vai bỏ qua lời gọi.
 */
export function useOrgPermissions(options: { enabled?: boolean } = {}): OrgPermissionsState {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const activeRole = useAuthStore((s) => s.activeRole) ?? "";
  const orgId = useAuthStore((s) => s.activeOrg?.id) ?? "";
  const scoped = sessionStatus === "authenticated" && !!orgId && (options.enabled ?? true);

  const query = useQuery({
    queryKey: orgPermissionKeys.scope(userId, activeRole, orgId),
    queryFn: async () => pickOrgPermissions(await authService.getMyPermissions()),
    enabled: scoped,
    staleTime: 60_000,
    retry: 1,
  });

  const status: OrgPermissionStatus = !scoped
    ? "none"
    : query.isError
      ? "error"
      : query.data
        ? "ready"
        : "loading";
  const permissions = status === "ready" && query.data ? query.data : EMPTY;
  const hasAny = useCallback((perms: readonly OrgPermission[]) => perms.some((p) => permissions.includes(p)), [permissions]);
  const { refetch } = query;
  const doRefetch = useCallback(() => void refetch(), [refetch]);

  return useMemo(() => ({ status, permissions, hasAny, refetch: doRefetch }), [status, permissions, hasAny, doRefetch]);
}

export type OrgAreaAccess = "loading" | "error" | "allowed" | "denied";

/**
 * Được vào khu /org không: đã chọn tổ chức VÀ giữ ít nhất một quyền tổ chức ở đó. Đang tải hoặc lỗi thì chưa cho vào
 * (thất bại đóng). Backend vẫn tự kiểm từng API; đây chỉ quyết định có dựng khung /org hay không.
 */
export function useOrgAreaAccess(): { access: OrgAreaAccess; perms: OrgPermissionsState } {
  const perms = useOrgPermissions();
  const access: OrgAreaAccess =
    perms.status === "ready"
      ? perms.permissions.length > 0
        ? "allowed"
        : "denied"
      : perms.status === "none"
        ? "denied"
        : perms.status;
  return { access, perms };
}
