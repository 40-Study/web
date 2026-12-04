"use client";

import { Suspense } from "react";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { AuditLogView } from "@/components/audit-logs/audit-log-view";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgAuditAccess } from "@/hooks/queries/use-audit-logs";
import { describeOrgAuditError } from "./_lib/org-audit-errors";

/**
 * Nhật ký hoạt động của tổ chức đang chọn (GD0 W0b): cùng bảng/bộ lọc với /admin/audit-logs nhưng đọc
 * GET /organizations/:organization_id/audit-logs. Cổng trang: cần ORG_AUDIT_VIEW ở tổ chức đang chọn (GET /auth/me/permissions).
 */
export default function OrgAuditLogsPage() {
  const orgId = useActiveOrgId();
  const { access, refetch } = useOrgAuditAccess(orgId);

  if (access === "loading") {
    return (
      <div className="space-y-3" role="status">
        <span className="sr-only">Đang kiểm tra quyền</span>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={() => refetch()}>
        {null}
      </QueryState>
    );
  }
  if (access === "denied") {
    return (
      <EmptyState
        icon={ShieldOff}
        title="Bạn không có quyền xem nhật ký hoạt động"
        description="Trang này cần quyền xem nhật ký (ORG_AUDIT_VIEW) trong tổ chức đang chọn."
        action={
          <Button asChild variant="outline">
            <Link href="/org">Về trang tổng quan</Link>
          </Button>
        }
      />
    );
  }
  return (
    // useSearchParams cần Suspense boundary khi Next prerender trang client.
    <Suspense fallback={null}>
      <AuditLogView
        // Đổi tổ chức thì dựng lại từ đầu (ô lọc, dòng đang mở chi tiết không mang sang tổ chức khác).
        key={orgId}
        scope={{ kind: "org", orgId }}
        title="Nhật ký hoạt động"
        description="Theo dõi các thay đổi trong tổ chức: hồ sơ tổ chức, vai trò và phân quyền thành viên."
        emptyDescription="Không có thao tác nào của tổ chức khớp bộ lọc hiện tại."
        describeError={describeOrgAuditError}
        plainFilters
      />
    </Suspense>
  );
}
