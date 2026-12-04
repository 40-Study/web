"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, ShieldOff } from "lucide-react";
import { AuditLogView } from "@/components/audit-logs/audit-log-view";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgPermissions, type OrgAreaAccess } from "@/hooks/queries/use-org-permissions";
import { useAuthStore } from "@/stores/auth.store";
import { describeOrgAuditError } from "./_lib/org-audit-errors";

/**
 * Nhật ký hoạt động của tổ chức đang chọn (GD0 W0b): cùng bảng/bộ lọc với /admin/audit-logs nhưng đọc
 * GET /organizations/:organization_id/audit-logs. Cổng trang: cần ORG_AUDIT_VIEW ở tổ chức đang chọn (useOrgPermissions).
 * Phiên đang kiểm, đang tải hay lỗi thì chưa mở (thất bại đóng).
 */
export default function OrgAuditLogsPage() {
  const orgId = useActiveOrgId();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : perms.status === "ready"
        ? perms.hasAny(["ORG_AUDIT_VIEW"])
          ? "allowed"
          : "denied"
        : perms.status === "none"
          ? "denied"
          : perms.status;
  const router = useRouter();
  const pathname = usePathname();

  // Đổi tổ chức: bộ lọc trên URL (action, actor_id, ngày, trang) thuộc tổ chức cũ nên xoá hết. Bỏ qua lần render đầu để
  // link chia sẻ có bộ lọc vẫn giữ nguyên.
  const prevOrgId = useRef(orgId);
  useEffect(() => {
    if (prevOrgId.current === orgId) return;
    prevOrgId.current = orgId;
    router.replace(pathname, { scroll: false });
  }, [orgId, pathname, router]);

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
  if (!orgId) {
    return (
      <EmptyState
        icon={Building2}
        title="Hãy chọn tổ chức để xem nhật ký"
        description="Nhật ký hoạt động thuộc về từng tổ chức. Chọn tổ chức đang làm việc rồi quay lại trang này."
      />
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={perms.refetch}>
        {null}
      </QueryState>
    );
  }
  if (access === "denied") {
    return (
      <EmptyState
        icon={ShieldOff}
        title="Bạn không có quyền xem nhật ký hoạt động"
        description="Trang này cần quyền xem nhật ký hoạt động trong tổ chức đang chọn."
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
        // Đổi tổ chức thì dựng lại từ đầu: ô nhập ID người thao tác và dòng đang mở chi tiết không mang sang tổ chức
        // khác (bộ lọc trên URL được effect phía trên xoá).
        key={orgId}
        scope={{ kind: "org", orgId }}
        title="Nhật ký hoạt động"
        description="Theo dõi các thay đổi trong tổ chức: hồ sơ tổ chức, vai trò và phân quyền thành viên."
        emptyDescription="Nhật ký ghi lại thay đổi hồ sơ tổ chức, vai trò và vai trò của thành viên kể từ khi tính năng ra mắt; thao tác trước đó không có ở đây. Hiện không có thao tác nào khớp bộ lọc."
        describeError={describeOrgAuditError}
        plainFilters
      />
    </Suspense>
  );
}
