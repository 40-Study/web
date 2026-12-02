"use client";

import { canUseFriends } from "@/components/friends/friends-access";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { canAccessStudentOnlyRoute, getRoleHomeRoute, normalizeRole, resolveNavRole, type NavRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import { buildStudentMenuItems, type StudentMenuItem } from "./student-menu";

/**
 * Mục menu khung dùng chung mà người dùng hiện tại được thấy. Sidebar và hộp "Khác" của tab dưới gọi chung hook này
 * nên hai nơi không lệch nhau.
 *
 * `frameRole`: khung đã chọn sẵn bộ học viên (BottomNav role="student", AppShellLayout chỉ chọn khi đã đăng nhập) thì
 * menu dựng theo vai đó thay vì suy lại từ trạng thái đăng nhập.
 */
export function useVisibleStudentMenuItems(frameRole?: "STUDENT"): { items: StudentMenuItem[]; navRole: NavRole } {
  const { isAuthenticated, activeRole, roles } = useAuthStore();
  const normalizedRole = normalizeRole(activeRole);
  // Q6 #130 M1: guard đọc vai đã quy về vai hệ thống (QA3_STUDENT -> STUDENT); menu phải dùng cùng vai.
  const guardRole = mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole;
  const currentRole = frameRole ?? resolveNavRole(isAuthenticated, normalizedRole);
  const homeHref = frameRole ? "/home" : isAuthenticated ? getRoleHomeRoute(normalizedRole) : "/";
  const familyLabel = normalizedRole === "PARENT" ? "Con của tôi" : "Gia đình";

  const items = buildStudentMenuItems(homeHref, familyLabel).filter(
    (item) =>
      item.roles.includes(currentRole) &&
      (item.href !== "/friends" || canUseFriends(activeRole)) &&
      // Mục học viên-only khoá theo vai THẬT (cùng hàm với route guard).
      canAccessStudentOnlyRoute(item.href, guardRole)
  );
  return { items, navRole: currentRole };
}
