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
