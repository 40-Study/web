"use client";

import { useOrgPermissions } from "@/hooks/queries/use-org-permissions";
import type { OrgPermission } from "@/lib/org-permissions";

interface OrgCanProps {
  /** Một quyền hoặc danh sách any-of. Quyền MANAGE bao hàm VIEW: truyền cả hai, vd ["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"]. */
  perm: OrgPermission | readonly OrgPermission[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Hiện `children` khi người dùng giữ ít nhất một quyền trong `perm` ở tổ chức đang chọn. Đang tải, lỗi, hay vai không
 * gắn tổ chức đều hiện `fallback` (thất bại đóng). Chỉ là ẩn/hiện UI: backend vẫn kiểm từng API.
 */
export function OrgCan({ perm, fallback = null, children }: OrgCanProps) {
  const { hasAny } = useOrgPermissions();
  const perms: readonly OrgPermission[] = typeof perm === "string" ? [perm] : perm;
  return <>{hasAny(perms) ? children : fallback}</>;
}
