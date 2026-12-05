import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { isOrgWorkingRole, pickOrgPermissions, type OrgPermission } from "@/lib/org-permissions";
import { normalizeRole } from "@/lib/routes";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

export const orgPermissionKeys = {
  all: ["auth", "org-permissions"] as const,
  scope: (userId: string, roleId: string, orgId: string) => [...orgPermissionKeys.all, userId, roleId, orgId] as const,
};

export interface ActiveOrgRole {
  /** id tổ chức của vai đang dùng (activeUnifiedRole.organization_id); rỗng khi vai không gắn tổ chức. */
  orgId: string;
  /** id của phân công vai đang dùng (khoá cache quyền). */
  roleId: string;
  /** Tên vai đã chuẩn hoá chữ hoa. */
  roleName: string | null;
  /** Vai đang dùng là org role (type organization) của một tổ chức. */
  isOrgRole: boolean;
  /** Org role là một trong 4 vai làm việc của khu /org (chủ, quản trị, giáo vụ, kế toán). */
  isWorkingRole: boolean;
  /** Org role ORG_OWNER của đúng tổ chức đang chọn (không tính system role ORG_OWNER). */
  isOwner: boolean;
}

/**
 * Vai tổ chức đang dùng, đọc từ MỘT nguồn: `activeUnifiedRole` (vai đã chọn, kèm type + organization_id). Khoá cache
 * quyền, cổng /org, "chủ tổ chức thấy hết" và phạm vi "toàn tổ chức" đều đọc từ đây để không lệch nhau.
 */
export function useActiveOrgRole(): ActiveOrgRole {
  const unified = useAuthStore((s) => s.activeUnifiedRole);
  const activeOrgId = useAuthStore((s) => s.activeOrg?.id);
  const orgId = unified?.organization_id ?? "";
  const roleName = normalizeRole(unified?.role_name);
  const isOrgRole = unified?.type === "organization" && !!orgId;
  return {
    orgId,
    roleId: unified?.id ?? "",
    roleName,
    isOrgRole,
    isWorkingRole: isOrgRole && isOrgWorkingRole(roleName),
    isOwner: isOrgRole && roleName === "ORG_OWNER" && activeOrgId === orgId,
  };
}

/**
 * - `none`: chưa đăng nhập, vai đang dùng không gắn tổ chức, hoặc nơi gọi tắt (`enabled: false`).
 * - `loading` / `error`: chưa biết. Nơi gác phải ĐÓNG (không hiện nội dung, không hiện nút).
 * - `ready`: đã có tập quyền tổ chức (kể cả khi một lần tải lại sau đó lỗi: giữ tập quyền đã có).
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
 * Quyền tổ chức THỰC TẾ của người gọi trong tổ chức của vai đang dùng, đọc từ GET /auth/me/permissions (backend gộp quyền
 * system role của vai đang chọn với mọi org role còn hiệu lực trong active_org_id). Khoá cache theo người dùng + vai +
 * tổ chức nên đổi vai/tổ chức không dùng nhầm quyền cũ. `enabled: false` để nơi chỉ cần quyền trong vài vai bỏ qua lời gọi.
 */
export function useOrgPermissions(options: { enabled?: boolean } = {}): OrgPermissionsState {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const { orgId, roleId } = useActiveOrgRole();
  const scoped = sessionStatus === "authenticated" && !!orgId && (options.enabled ?? true);

  const query = useQuery({
    queryKey: orgPermissionKeys.scope(userId, roleId, orgId),
    queryFn: async () => pickOrgPermissions(await authService.getMyPermissions()),
    enabled: scoped,
    staleTime: 60_000,
  });

  const status: OrgPermissionStatus = !scoped ? "none" : query.data ? "ready" : query.isError ? "error" : "loading";
  const permissions = status === "ready" && query.data ? query.data : EMPTY;
  const hasAny = useCallback((perms: readonly OrgPermission[]) => perms.some((p) => permissions.includes(p)), [permissions]);
  const { refetch } = query;
  const doRefetch = useCallback(() => void refetch(), [refetch]);

  return useMemo(() => ({ status, permissions, hasAny, refetch: doRefetch }), [status, permissions, hasAny, doRefetch]);
}

export type OrgAreaAccess = "loading" | "error" | "allowed" | "denied";

/**
 * Được vào khu /org không: vai đang dùng là một trong 4 vai làm việc của tổ chức (chủ, quản trị, giáo vụ, kế toán) VÀ giữ
 * ít nhất một quyền tổ chức ở đó. Vai tổ chức tuỳ biến chưa được hỗ trợ ở khu này. Đang tải hoặc lỗi thì chưa cho vào
 * (thất bại đóng). Backend vẫn tự kiểm từng API; đây chỉ quyết định có dựng khung /org hay không.
 */
export function useOrgAreaAccess(): { access: OrgAreaAccess; perms: OrgPermissionsState; role: ActiveOrgRole } {
  const role = useActiveOrgRole();
  const perms = useOrgPermissions({ enabled: role.isWorkingRole });
  const access: OrgAreaAccess = !role.isWorkingRole
    ? "denied"
    : perms.status === "ready"
      ? perms.permissions.length > 0
        ? "allowed"
        : "denied"
      : perms.status === "none"
        ? "denied"
        : perms.status;
  return { access, perms, role };
}

/**
 * Cổng một trang trong khu /org: chủ tổ chức (vai ORG_OWNER của tổ chức đang chọn) hoặc giữ ít nhất một quyền trong
 * `required` (any-of). Phiên đang kiểm / quyền đang tải hay lỗi thì chưa mở (thất bại đóng). `can(perms)` dùng cùng luật
 * cho từng nút ghi trong trang.
 */
export function useOrgPageAccess(required: readonly OrgPermission[]): {
  access: OrgAreaAccess;
  role: ActiveOrgRole;
  perms: OrgPermissionsState;
  can: (perms: readonly OrgPermission[]) => boolean;
} {
  const role = useActiveOrgRole();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  const { hasAny } = perms;
  const can = useCallback(
    (list: readonly OrgPermission[]) => role.isOwner || hasAny(list),
    [role.isOwner, hasAny]
  );
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : role.isOwner
        ? "allowed"
        : perms.status === "ready"
          ? hasAny(required)
            ? "allowed"
            : "denied"
          : perms.status === "none"
            ? "denied"
            : perms.status;
  return { access, role, perms, can };
}
