/**
 * Vai trò của tổ chức đang chọn (/org/roles): danh sách, quyền của từng vai, tạo/sửa/xoá. Backend cần ORG_ROLES_MANAGE
 * trong tổ chức đang active (API_DOCUMENTATION §2.2a); vai ORG_OWNER bị khoá với người không phải quản trị hệ thống.
 * Lỗi được trang hiện tại chỗ (câu tiếng Việt riêng), nên các mutation ở đây tắt toast mặc định của app.
 */

import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authService } from "@/services/auth.service";
import { roleService } from "@/services/role.service";
import { useAuthStore } from "@/stores/auth.store";

export const orgRoleKeys = {
  all: ["org-roles"] as const,
  list: (orgId: string) => [...orgRoleKeys.all, "list", orgId] as const,
  permissions: (roleId: string) => [...orgRoleKeys.all, "permissions", roleId] as const,
  access: (userId: string, roleId: string, orgId: string) =>
    [...orgRoleKeys.all, "access", userId, roleId, orgId] as const,
};

export const ORG_ROLES_MANAGE = "ORG_ROLES_MANAGE";

export type OrgRolesAccess = "loading" | "error" | "allowed" | "denied";

/**
 * Cổng của trang: người dùng có ORG_ROLES_MANAGE trong tổ chức đang chọn không, đọc từ GET /auth/me/permissions (quyền
 * server thật sự áp dụng). Phiên đang kiểm, đang tải hay lỗi thì chưa mở (thất bại đóng). Khoá cache theo người dùng + vai
 * đang dùng + tổ chức để đổi vai không dùng nhầm quyền cũ. Backend vẫn tự kiểm từng API.
 */
export function useOrgRolesAccess(orgId: string) {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const roleId = useAuthStore((s) => s.activeUnifiedRole?.id ?? s.activeRole) ?? "";
  const enabled = sessionStatus === "authenticated" && !!orgId;
  const query = useQuery({
    queryKey: orgRoleKeys.access(userId, roleId, orgId),
    queryFn: () => authService.getMyPermissions(),
    enabled,
    staleTime: 60_000,
  });
  const access: OrgRolesAccess =
    sessionStatus === "checking"
      ? "loading"
      : !enabled
        ? "denied"
        : query.data
          ? query.data.includes(ORG_ROLES_MANAGE)
            ? "allowed"
            : "denied"
          : query.isError
            ? "error"
            : "loading";
  return { access, refetch: query.refetch };
}

export function useOrgRoles(orgId: string, enabled = true) {
  return useQuery({
    queryKey: orgRoleKeys.list(orgId),
    queryFn: () => roleService.listOrgRoles(orgId),
    enabled: enabled && !!orgId,
  });
}

export function useOrgRolePermissions(roleId: string | null) {
  return useQuery({
    queryKey: orgRoleKeys.permissions(roleId ?? ""),
    queryFn: async () => (await roleService.getOrgRolePermissions(roleId!)) ?? [],
    enabled: !!roleId,
  });
}

export interface SaveOrgRoleInput {
  orgId: string;
  /** Có: sửa vai này. Không: tạo vai mới. */
  roleId?: string;
  /** Tên mới; bỏ trống khi không đổi tên (vai mặc định, hoặc giữ tên cũ). */
  name?: string;
  description?: string;
  /** Gửi PUT /org-roles/:id khi có thay đổi tên/mô tả (sửa) — tạo mới luôn gửi. */
  infoChanged: boolean;
  /**
   * id quyền muốn có sau khi lưu; `undefined` = quyền không đổi, không gửi gì. Danh sách rỗng = gỡ hết (DELETE
   * `currentPermissionIds`, vì PUT không nhận danh sách rỗng). Nơi gọi tự quyết có đổi hay không.
   */
  permissionIds?: string[];
  /** id quyền vai đang có. */
  currentPermissionIds: string[];
}

/**
 * Đã lưu phần thông tin (tạo vai mới: `created`, hoặc đổi tên/mô tả) nhưng phần quyền lỗi. Vai đã ở trạng thái mới
 * (`roleId`), người dùng sửa tiếp quyền từ đó.
 */
export class OrgRolePartialSaveError extends Error {
  constructor(
    public roleId: string,
    public cause: unknown,
    public created: boolean
  ) {
    super("Lưu quyền của vai trò thất bại");
    this.name = "OrgRolePartialSaveError";
  }
}

async function saveOrgRole(input: SaveOrgRoleInput): Promise<string> {
  let roleId = input.roleId;
  let infoSaved = false;
  if (!roleId) {
    const created = await roleService.createOrgRole({
      name: input.name ?? "",
      organization_id: input.orgId,
      description: input.description || undefined,
    });
    roleId = created.id;
    infoSaved = true;
  } else if (input.infoChanged) {
    await roleService.updateOrgRole(roleId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      description: input.description ?? "",
    });
    infoSaved = true;
  }

  const ids = input.permissionIds;
  if (!ids) return roleId;
  try {
    if (ids.length > 0) await roleService.setOrgRolePermissions(roleId, ids);
    else if (input.currentPermissionIds.length > 0)
      await roleService.removeOrgRolePermissions(roleId, input.currentPermissionIds);
  } catch (error) {
    // Phần thông tin chưa đổi gì: lỗi quyền là lỗi thường. Đã tạo vai / đã đổi tên-mô tả: báo riêng để trang nói rõ.
    if (!infoSaved) throw error;
    throw new OrgRolePartialSaveError(roleId, error, !input.roleId);
  }
  return roleId;
}

function invalidateRoles(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: [...orgRoleKeys.all, "list"] });
  qc.invalidateQueries({ queryKey: [...orgRoleKeys.all, "permissions"] });
  // Người dùng có thể vừa sửa chính vai mình đang giữ: tải lại quyền của cổng trang.
  qc.invalidateQueries({ queryKey: [...orgRoleKeys.all, "access"] });
}

export function useSaveOrgRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: saveOrgRole,
    onSuccess: (_roleId, input) =>
      toast.success(input.roleId ? "Đã lưu vai trò" : "Đã tạo vai trò"),
    onSettled: () => invalidateRoles(qc),
    // Trang hiện lỗi tại chỗ.
    onError: () => undefined,
  });
}

export function useDeleteOrgRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => roleService.deleteOrgRole(roleId),
    onSuccess: () => toast.success("Đã xoá vai trò"),
    onSettled: () => invalidateRoles(qc),
    onError: () => undefined,
  });
}
