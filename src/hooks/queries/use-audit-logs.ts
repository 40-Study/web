/**
 * React Query hooks — nhật ký hoạt động (bộ lọc nằm trên URL của trang, hook chỉ nhận params).
 * `scope` chọn nguồn: quản trị (mặc định, GET /admin/audit-logs) hoặc một tổ chức (GET /organizations/:id/audit-logs).
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ADMIN_AUDIT_SCOPE,
  auditLogService,
  type AuditLogParams,
  type AuditLogScope,
} from "@/services/audit-log.service";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

export const auditLogKeys = {
  all: ["admin-audit-logs"] as const,
  list: (params?: AuditLogParams) => [...auditLogKeys.all, "list", params ?? {}] as const,
  actions: ["admin-audit-logs", "actions"] as const,
};

/** Khoá riêng theo tổ chức: đổi tổ chức không dùng nhầm cache của tổ chức trước hay của trang quản trị. */
export const orgAuditLogKeys = {
  all: ["org-audit-logs"] as const,
  list: (orgId: string, params?: AuditLogParams) =>
    [...orgAuditLogKeys.all, orgId, "list", params ?? {}] as const,
  actions: (orgId: string) => [...orgAuditLogKeys.all, orgId, "actions"] as const,
  access: (userId: string, roleId: string, orgId: string) =>
    [...orgAuditLogKeys.all, "access", userId, roleId, orgId] as const,
};

/**
 * Danh sách nhật ký — giữ trang cũ trên màn hình khi chuyển trang/đổi bộ lọc.
 * `enabled: false` khi bộ lọc chưa hợp lệ (vd khoảng ngày ngược) để không gọi API với tham số sai.
 */
export function useAuditLogs(
  params?: AuditLogParams,
  options: { enabled?: boolean; scope?: AuditLogScope } = {}
) {
  const scope = options.scope ?? ADMIN_AUDIT_SCOPE;
  const orgId = scope.kind === "org" ? scope.orgId : "";
  return useQuery({
    queryKey: scope.kind === "org" ? orgAuditLogKeys.list(orgId, params) : auditLogKeys.list(params),
    queryFn: () =>
      scope.kind === "org" ? auditLogService.listForOrg(orgId, params) : auditLogService.list(params),
    placeholderData: keepPreviousData,
    enabled: (options.enabled ?? true) && (scope.kind === "admin" || !!orgId),
  });
}

/** Mã hành động cho ô lọc — danh sách gần như tĩnh nên cache dài. */
export function useAuditLogActions(scope: AuditLogScope = ADMIN_AUDIT_SCOPE) {
  const orgId = scope.kind === "org" ? scope.orgId : "";
  return useQuery({
    queryKey: scope.kind === "org" ? orgAuditLogKeys.actions(orgId) : auditLogKeys.actions,
    queryFn: () =>
      scope.kind === "org" ? auditLogService.actionsForOrg(orgId) : auditLogService.actions(),
    staleTime: 10 * 60 * 1000,
    enabled: scope.kind === "admin" || !!orgId,
  });
}

export const ORG_AUDIT_VIEW = "ORG_AUDIT_VIEW";

export type OrgAuditAccess = "loading" | "error" | "allowed" | "denied";

/**
 * Cổng trang /org/audit-logs: người dùng có ORG_AUDIT_VIEW trong tổ chức đang chọn không, đọc từ GET /auth/me/permissions
 * (quyền server thật sự áp dụng). Phiên đang kiểm, đang tải hay lỗi thì chưa mở (thất bại đóng). Khoá cache theo người dùng
 * + vai đang dùng + tổ chức để đổi vai/tổ chức không dùng nhầm quyền cũ. Backend vẫn tự kiểm (RequireOrgPermission).
 */
export function useOrgAuditAccess(orgId: string) {
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const userId = useAuthStore((s) => s.user?.id) ?? "";
  const roleId = useAuthStore((s) => s.activeUnifiedRole?.id ?? s.activeRole) ?? "";
  const enabled = sessionStatus === "authenticated" && !!orgId;
  const query = useQuery({
    queryKey: orgAuditLogKeys.access(userId, roleId, orgId),
    queryFn: () => authService.getMyPermissions(),
    enabled,
    staleTime: 60_000,
  });
  const access: OrgAuditAccess =
    sessionStatus === "checking"
      ? "loading"
      : !enabled
        ? "denied"
        : query.data
          ? query.data.includes(ORG_AUDIT_VIEW)
            ? "allowed"
            : "denied"
          : query.isError
            ? "error"
            : "loading";
  return { access, refetch: query.refetch };
}
