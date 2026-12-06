"use client";

import { PageSkeleton } from "@/components/ui/page-skeletons";
import { Suspense } from "react";
import { AuditLogView } from "@/components/audit-logs/audit-log-view";
import { ADMIN_AUDIT_SCOPE } from "@/services/audit-log.service";

export default function AdminAuditLogsPage() {
  // useSearchParams cần Suspense boundary khi Next prerender trang client.
  return (
    <Suspense fallback={<PageSkeleton kind="table" label="Đang tải danh sách" className="p-0 md:p-0" />}>
      <AuditLogView
        scope={ADMIN_AUDIT_SCOPE}
        title="Nhật ký hoạt động"
        description="Theo dõi các thao tác quản trị để kiểm soát thay đổi hệ thống."
        emptyDescription="Không có thao tác quản trị nào khớp bộ lọc hiện tại."
      />
    </Suspense>
  );
}
