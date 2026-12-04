/**
 * Quyền phạm vi tổ chức (GD0). SSOT là backend `data/permissions/org_owner_permissions.json` (30 quyền); danh sách ở
 * đây chỉ để web biết tên nào là quyền tổ chức khi đọc GET /auth/me/permissions. Quyền MANAGE bao hàm VIEW: nơi kiểm
 * truyền cả hai (any-of), không suy ở client.
 */

export const ORG_PERMISSIONS = [
  // core
  "ORG_MEMBERS_MANAGE",
  "ORG_ROLES_MANAGE",
  "ORG_PROFILE_MANAGE",
  "ORG_AUDIT_VIEW",
  "ORG_INVITATIONS_MANAGE",
  "ORG_DASHBOARD_VIEW",
  // courses
  "ORG_COURSES_VIEW",
  "ORG_COURSES_MANAGE",
  "COURSES_APPROVE_OWN_ORG",
  "COURSES_DELETE_ORG",
  "ORG_CATEGORIES_MANAGE",
  // classes
  "ORG_CLASSES_VIEW",
  "ORG_CLASSES_MANAGE",
  "ORG_ASSIGNMENTS_MANAGE",
  "ORG_SCHEDULE_MANAGE",
  "ORG_BRANCHES_MANAGE",
  // students
  "ORG_STUDENTS_VIEW",
  "ORG_STUDENTS_MANAGE",
  "TRACKING_VIEW_ORG_STUDENTS",
  "ORG_STUDENT_ALERTS_MANAGE",
  // staff
  "ORG_STAFF_VIEW",
  "ORG_STAFF_MANAGE",
  "ORG_CONTRACTS_VIEW",
  "ORG_CONTRACTS_MANAGE",
  "ORG_TIMESHEETS_VIEW",
  "ORG_TIMESHEETS_APPROVE",
  "ORG_LEAVE_APPROVE",
  // finance
  "ORG_FINANCE_VIEW",
  "ORG_PLATFORM_FEE_MANAGE",
  "REPORTS_VIEW_ORG",
] as const;

export type OrgPermission = (typeof ORG_PERMISSIONS)[number];

const ORG_PERMISSION_SET: ReadonlySet<string> = new Set(ORG_PERMISSIONS);

export function isOrgPermission(name: string): name is OrgPermission {
  return ORG_PERMISSION_SET.has(name);
}

/** Lọc danh sách quyền server trả về, chỉ giữ quyền tổ chức. */
export function pickOrgPermissions(names: readonly string[]): OrgPermission[] {
  return names.filter(isOrgPermission);
}

/**
 * Vai làm việc trong khu /org: chủ tổ chức + 3 vai mặc định mới của GD0. Khu /org chỉ mở cho các vai này (kèm ít nhất một
 * quyền tổ chức, xem useOrgAreaAccess); vai tổ chức tuỳ biến chưa được hỗ trợ ở khu này.
 */
export const ORG_WORKING_ROLES = ["ORG_OWNER", "ORG_ADMIN", "ORG_ACADEMIC", "ORG_ACCOUNTANT"] as const;

const ORG_WORKING_ROLE_SET: ReadonlySet<string> = new Set(ORG_WORKING_ROLES);

/** Vai (đã chuẩn hoá chữ hoa) có phải vai làm việc của khu /org không. */
export function isOrgWorkingRole(role: string | null | undefined): boolean {
  return !!role && ORG_WORKING_ROLE_SET.has(role);
}
