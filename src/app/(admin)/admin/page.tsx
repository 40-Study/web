"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";
import { useOrganizationsPage, usePermissions, useSystemRolesWithUserCounts } from "@/hooks/queries/use-admin";
import { useAuditLogs } from "@/hooks/queries/use-audit-logs";
import { Can } from "@/components/guards";
import { QueryState } from "@/components/common/query-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton, StatCardsSkeleton } from "@/components/ui/page-skeletons";
import { EmptyState } from "@/components/ui/empty-state";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { getSystemRoleLabel } from "@/lib/role-labels";
import { PERMISSIONS } from "@/lib/permissions";
import { auditActionLabel } from "@/services/audit-log.service";
import { auditContextText, auditTargetText } from "@/lib/audit-log-target";
import { roleUserCountLabel } from "./_lib/org-scoped-role";
import { Badge } from "@/components/ui/badge";

const RECENT_ACTIVITY_SIZE = 5;

/**
 * "Hoạt động gần đây": 5 dòng nhật ký mới nhất. Có QueryState riêng (không dùng chung với các số liệu
 * phía trên) để lỗi tạm thời chỉ làm khối này báo lỗi. API cần SYSTEM_SETTINGS_MANAGE nên cả khối được
 * ẩn với admin thiếu quyền (QA 261009 L6) — component này chỉ mount, và chỉ gọi API, khi đã có quyền.
 */
function RecentActivity() {
  const { data, isLoading, isError, error, refetch } = useAuditLogs({ page_size: RECENT_ACTIVITY_SIZE });
  const items = data?.items ?? [];
  return (
    <>
      <div className="mt-4">
        <QueryState
          hasData={data !== undefined}
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={() => refetch()}
          loadingFallback={<ListSkeleton rows={RECENT_ACTIVITY_SIZE} withAvatar={false} />}
        >
          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border">
              <EmptyState
                icon={Activity}
                title="Chưa có nhật ký hoạt động"
                description="Nhật ký thao tác quản trị sẽ hiển thị tại đây khi hệ thống bắt đầu ghi nhận."
              />
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id} className="rounded-lg bg-muted/50 px-3 py-2 dark:bg-gray-900">
                  <p className="text-sm font-medium text-foreground dark:text-gray-100">{auditActionLabel(item.action)}</p>
                  {item.target_type && (
                    <p className="break-words text-xs text-muted-foreground dark:text-gray-300">
                      {[auditTargetText(item), auditContextText(item)].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {item.actor?.name ?? "—"} · {formatVnDateTime(item.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
      <Link href="/admin/audit-logs" className="mt-3 inline-block text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
        Xem tất cả
      </Link>
    </>
  );
}

export default function AdminIndexPage() {
  // QA-C-06: đếm theo `total` của API; độ dài danh sách chỉ ra tối đa một trang (20).
  const {
    data: orgPage,
    isLoading: orgLoading,
    isError: orgError,
    refetch: refetchOrgs,
  } = useOrganizationsPage({ keyword: "", page: 1, pageSize: 1 });
  const {
    roles,
    totalAssignedUsers,
    totalAssignedUsersError,
    countsRefetchFailed,
    refetchFailedCounts,
    isLoading: rolesLoading,
    isError: rolesError,
    hasRolesData,
    refetch: refetchRoles,
  } = useSystemRolesWithUserCounts();
  const {
    data: permissionsData,
    isLoading: permsLoading,
    isError: permsError,
    refetch: refetchPerms,
  } = usePermissions();
  const permissions = permissionsData ?? [];

  // A-P2-2: sắp xếp GIẢM DẦN theo userCount thật trước khi lấy top 4 — trước đây chỉ
  // `roles.slice(0, 4)` (thứ tự ngẫu nhiên theo API) nên nhãn "Top" sai.
  const topRoles = useMemo(() => {
    return [...roles]
      .sort((a, b) => (b.userCount ?? -1) - (a.userCount ?? -1))
      .slice(0, 4);
  }, [roles]);

  const loading = orgLoading || rolesLoading || permsLoading;
  // Q11-ADMIN-02: đếm người dùng theo vai trò refetch lỗi nhưng còn số cache cũng là "dữ liệu cũ" (thông báo cấp trang, giữ số).
  const hasError = orgError || rolesError || permsError || countsRefetchFailed;

  return (
    <div className="space-y-6">
      <section>
        {/* QA5-A01: 17 trang admin khác đều có đúng một h1; dashboard từng là h2 nên không có h1 nào. */}
        <h1 className="text-2xl font-bold text-foreground dark:text-gray-100">Tổng quan vận hành</h1>
        <p className="mt-1 text-sm text-muted-foreground dark:text-gray-400">
          Số tổ chức, vai trò, quyền và các thao tác quản trị gần đây.
        </p>
      </section>

      <QueryState
        // Q10 #148 L1: "còn dữ liệu" khi MỌI query đang lỗi đều còn cache; query lỗi lần đầu (chưa có data) vẫn hiện hộp lỗi,
        // và thông báo "dữ liệu cũ" chỉ hiện khi thật sự có dữ liệu cũ (không còn bị OR bởi query khác).
        hasData={
          (!orgError || orgPage !== undefined) &&
          (!rolesError || hasRolesData) &&
          (!permsError || permissionsData !== undefined)
        }
        isLoading={loading}
        isError={hasError}
        loadingFallback={
          <>
            <StatCardsSkeleton />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Skeleton className="h-56 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
            </div>
          </>
        }
        // Chỉ làm mới query đang lỗi, trả Promise để nút "Thử lại" hiện trạng thái bận (Q10 #148 L3).
        onRetry={() =>
          Promise.all([
            orgError && refetchOrgs(),
            rolesError && refetchRoles(),
            permsError && refetchPerms(),
            countsRefetchFailed && refetchFailedCounts(),
          ])
        }
      >
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">Tổng tổ chức</p>
            <p className="mt-2 text-3xl font-bold text-foreground dark:text-gray-100">
              {orgPage?.total ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">Vai trò hệ thống</p>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {roles.length}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">Quyền hệ thống</p>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {permissions.length}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-4 shadow-card">
            <p className="text-sm text-muted-foreground">Tổng lượt gán vai trò</p>
            <p className="mt-2 text-3xl font-bold text-foreground">
              {totalAssignedUsersError ? "lỗi" : totalAssignedUsers === null ? "…" : totalAssignedUsers}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground dark:text-gray-400">
              {totalAssignedUsersError
                ? "Không tải được số người dùng theo vai trò — có thể thiếu quyền hoặc hệ thống đang lỗi."
                : "Tổng số lượt gán vai trò: một người giữ 2 vai trò sẽ được tính 2 lần."}
            </p>
          </div>
        </section>

        {/* QA6-A04: cột `auto` giãn theo tên tổ chức dài trong "Hoạt động gần đây" (597px ở 390); cần cột `minmax(0,…)` + `min-w-0`. */}
        <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-2xl border bg-card p-5 shadow-card">
            <h2 className="text-base font-semibold text-foreground">Vai trò có nhiều người dùng nhất</h2>
            <div className="mt-4 space-y-3">
              {topRoles.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có dữ liệu vai trò</p>
              ) : (
                topRoles.map((role) => (
                  <div key={role.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{getSystemRoleLabel(role.name)}</p>
                      <p className="text-xs text-muted-foreground">{role.description || "Không có mô tả"}</p>
                    </div>
                    <Badge
                      variant={role.userCountError ? "warning" : "default"}
                      className="shrink-0 whitespace-nowrap"
                      title={role.userCountError ? "Không tải được số người dùng (có thể thiếu quyền hoặc hệ thống đang lỗi)" : undefined}
                    >
                      {roleUserCountLabel(role)}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </div>

          <Can permission={PERMISSIONS.SYSTEM_SETTINGS_MANAGE}>
            <div className="min-w-0 rounded-2xl border bg-card p-5 shadow-card">
              <h2 className="text-base font-semibold text-foreground">Hoạt động gần đây</h2>
              <RecentActivity />
            </div>
          </Can>
        </section>
      </QueryState>
    </div>
  );
}
