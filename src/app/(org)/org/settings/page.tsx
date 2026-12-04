"use client";

import { Building2 } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import {
  useActiveOrgRole,
  useOrgPermissions,
  type OrgAreaAccess,
} from "@/hooks/queries/use-org-permissions";
import { useAuthStore } from "@/stores/auth.store";
import { OrgProfileSection } from "./_components/org-profile-section";
import { OwnershipTransferSection } from "./_components/ownership-transfer-section";

/**
 * Cài đặt tổ chức (GD0 W0d): hồ sơ tổ chức (sửa khi có ORG_PROFILE_MANAGE ở tổ chức đang chọn, đọc qua
 * useOrgPermissions; không có thì chỉ xem) và chuyển quyền sở hữu (chỉ khi vai đang dùng là Chủ tổ chức).
 */
export default function OrgSettingsPage() {
  const orgId = useActiveOrgId();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  // Chuyển quyền sở hữu theo TÊN vai ORG_OWNER (org role của đúng tổ chức đang chọn), như backend kiểm ORG_OWNER_ONLY:
  // Quản trị tổ chức có ORG_PROFILE_MANAGE nhưng không được chuyển quyền.
  const { isOwner } = useActiveOrgRole();
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : perms.status === "ready"
        ? perms.hasAny(["ORG_PROFILE_MANAGE"])
          ? "allowed"
          : "denied"
        : perms.status === "none"
          ? "denied"
          : perms.status;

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
        title="Hãy chọn tổ chức để xem cài đặt"
        description="Cài đặt thuộc về từng tổ chức. Chọn tổ chức đang làm việc rồi quay lại trang này."
      />
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={() => perms.refetch()}>
        {null}
      </QueryState>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Cài đặt tổ chức</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Thông tin chung của tổ chức và quyền sở hữu.
        </p>
      </div>
      {/* Đổi tổ chức thì dựng lại từ đầu: form và lựa chọn người nhận không mang sang tổ chức khác. */}
      <OrgProfileSection key={`profile-${orgId}`} orgId={orgId} canEdit={access === "allowed"} />
      {isOwner && <OwnershipTransferSection key={`ownership-${orgId}`} orgId={orgId} />}
    </div>
  );
}
