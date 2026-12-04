import type { PermissionMatrixGroup } from "@/components/roles/permission-matrix";
import { ApiError, ValidationError } from "@/lib/errors";
import { HAS_VIETNAMESE_DIACRITICS, getErrorMessage } from "@/lib/error-messages";
import { getOrgRoleLabel } from "@/lib/role-labels";

/**
 * Nhóm quyền tổ chức cho ô chọn quyền, theo đúng các nhóm của danh mục backend (`data/permissions/org_owner_permissions.json`,
 * API_DOCUMENTATION §2.2a: core, courses, classes, students, staff, finance). Danh mục thật (id + mô tả) lấy từ quyền của vai
 * ORG_OWNER (backend luôn giữ đủ 30 quyền cho vai này): GET /permissions chỉ dành cho quản trị hệ thống.
 */
export const ORG_PERMISSION_GROUPS: readonly PermissionMatrixGroup[] = [
  {
    label: "Chung",
    names: [
      "ORG_MEMBERS_MANAGE",
      "ORG_ROLES_MANAGE",
      "ORG_PROFILE_MANAGE",
      "ORG_AUDIT_VIEW",
      "ORG_INVITATIONS_MANAGE",
      "ORG_DASHBOARD_VIEW",
    ],
  },
  {
    label: "Khoá học",
    names: [
      "ORG_COURSES_VIEW",
      "ORG_COURSES_MANAGE",
      "COURSES_APPROVE_OWN_ORG",
      "COURSES_DELETE_ORG",
      "ORG_CATEGORIES_MANAGE",
    ],
  },
  {
    label: "Lớp & lịch",
    names: [
      "ORG_CLASSES_VIEW",
      "ORG_CLASSES_MANAGE",
      "ORG_ASSIGNMENTS_MANAGE",
      "ORG_SCHEDULE_MANAGE",
      "ORG_BRANCHES_MANAGE",
    ],
  },
  {
    label: "Học viên",
    names: [
      "ORG_STUDENTS_VIEW",
      "ORG_STUDENTS_MANAGE",
      "TRACKING_VIEW_ORG_STUDENTS",
      "ORG_STUDENT_ALERTS_MANAGE",
    ],
  },
  {
    label: "Nhân sự",
    names: [
      "ORG_STAFF_VIEW",
      "ORG_STAFF_MANAGE",
      "ORG_CONTRACTS_VIEW",
      "ORG_CONTRACTS_MANAGE",
      "ORG_TIMESHEETS_VIEW",
      "ORG_TIMESHEETS_APPROVE",
      "ORG_LEAVE_APPROVE",
    ],
  },
  {
    label: "Tài chính",
    names: ["ORG_FINANCE_VIEW", "ORG_PLATFORM_FEE_MANAGE", "REPORTS_VIEW_ORG"],
  },
];

export const ORG_OWNER_ROLE = "ORG_OWNER";

/** Tên mọi quyền ô chọn hiển thị. Quyền nằm ngoài danh sách này không hiện thành ô (xem `legacy` ở hộp thoại sửa vai). */
export const ORG_PERMISSION_NAMES: ReadonlySet<string> = new Set(
  ORG_PERMISSION_GROUPS.flatMap((g) => g.names)
);

export const CATALOG_MISSING_MESSAGE =
  "Tổ chức chưa có danh mục quyền (không tìm thấy quyền của vai Chủ tổ chức). Hãy liên hệ quản trị hệ thống.";

/**
 * 6 vai mặc định mỗi tổ chức (backend GD0). Backend chặn tạo/đổi tên vai sang các tên này (ROLE_NAME_RESERVED) và khoá vai
 * ORG_OWNER; việc ẩn nút đổi tên/xoá các vai mặc định còn lại chỉ là giới hạn ở web, không phải luật backend.
 */
const DEFAULT_ORG_ROLES: ReadonlySet<string> = new Set([
  "ORG_OWNER",
  "ORG_ADMIN",
  "ORG_ACADEMIC",
  "ORG_ACCOUNTANT",
  "ORG_TEACHER",
  "ORG_STUDENT",
]);

/** Backend so tên vai sau trim + viết hoa. */
export function normalizeOrgRoleName(name: string): string {
  return name.trim().toUpperCase();
}

export function isDefaultOrgRole(name: string): boolean {
  return DEFAULT_ORG_ROLES.has(normalizeOrgRoleName(name));
}

export function isOrgOwnerRole(name: string): boolean {
  return normalizeOrgRoleName(name) === ORG_OWNER_ROLE;
}

/** Vai mặc định: nhãn tiếng Việt (getOrgRoleLabel). Vai tự tạo: giữ nguyên tên người dùng đã đặt. */
export function orgRoleDisplayName(name: string): string {
  return isDefaultOrgRole(name) ? getOrgRoleLabel(normalizeOrgRoleName(name)) : name;
}

export const ORG_ROLE_NAME_MIN = 2;
export const ORG_ROLE_NAME_MAX = 100;
export const ORG_ROLE_DESCRIPTION_MAX = 500;

export const OWNER_ROLE_NOTE = "Vai Chủ tổ chức luôn có toàn bộ quyền";

const OWNER_LOCKED_MESSAGE =
  "Vai Chủ tổ chức do hệ thống quản lý: không thể đổi tên, xoá hay sửa quyền của vai này.";
const NAME_RESERVED_MESSAGE =
  "Tên này trùng tên vai hệ thống (SYSTEM_ADMIN, TEACHER, TEACHER_APPLICANT, STUDENT, PARENT) hoặc vai mặc định của tổ chức " +
  "(ORG_OWNER, ORG_ADMIN, ORG_ACADEMIC, ORG_ACCOUNTANT, ORG_TEACHER, ORG_STUDENT). Hãy chọn tên khác.";
const NAME_TAKEN_MESSAGE =
  "Tên vai trò đã tồn tại trong tổ chức (kể cả vai đã xoá). Hãy chọn tên khác.";
const ROLE_IN_USE_MESSAGE =
  "Vai trò này vẫn đang được gán cho thành viên. Hãy gỡ vai khỏi các thành viên trước khi xoá.";
const BAD_REQUEST_MESSAGE = "Yêu cầu không hợp lệ. Hãy kiểm tra lại thông tin vai trò rồi thử lại.";
const FORBIDDEN_MESSAGE =
  "Bạn không có quyền thực hiện thao tác này với vai trò trong tổ chức đang chọn.";
const VALIDATION_MESSAGE = `Thông tin vai trò chưa hợp lệ: tên ${ORG_ROLE_NAME_MIN}–${ORG_ROLE_NAME_MAX} ký tự, mô tả tối đa ${ORG_ROLE_DESCRIPTION_MAX} ký tự.`;

export interface OrgRoleErrorView {
  message: string;
  /** Lỗi thuộc ô tên vai (hiện ngay dưới ô tên). */
  field?: "name";
}

/**
 * Lỗi API của /org-roles thành câu tiếng Việt; lỗi khác rơi về getErrorMessage chung. 400/403 mà câu chung vẫn không phải
 * tiếng Việt (message thô của backend) thì dùng câu dự phòng theo mã HTTP.
 */
export function describeOrgRoleError(error: unknown): OrgRoleErrorView {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "ORG_OWNER_ROLE_LOCKED":
        return { message: OWNER_LOCKED_MESSAGE };
      case "ROLE_NAME_RESERVED":
        return { message: NAME_RESERVED_MESSAGE, field: "name" };
      case "ROLE_NAME_TAKEN":
        return { message: NAME_TAKEN_MESSAGE, field: "name" };
      case "ROLE_IN_USE":
        return { message: ROLE_IN_USE_MESSAGE };
    }
    if (error instanceof ValidationError || isBadRequestValidation(error))
      return { message: VALIDATION_MESSAGE };
    const message = getErrorMessage(error);
    if (!HAS_VIETNAMESE_DIACRITICS.test(message)) {
      if (error.status === 403) return { message: FORBIDDEN_MESSAGE };
      if (error.status === 400) return { message: BAD_REQUEST_MESSAGE };
    }
    return { message };
  }
  return { message: getErrorMessage(error) };
}

/** 400 do validator của backend (`{"message":"Validation failed","errors":[...]}`), không phải mọi 400. */
function isBadRequestValidation(error: ApiError): boolean {
  if (error.status !== 400) return false;
  if (error.code === "ERR_VALIDATION") return true;
  if (error.responseBody && "errors" in error.responseBody) return true;
  return /validation failed/i.test(error.serverMessage ?? error.message);
}
