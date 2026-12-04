import {
  BookOpen,
  Building,
  CalendarDays,
  CalendarX,
  ClipboardList,
  Contact,
  FileSignature,
  FolderTree,
  GraduationCap,
  History,
  LayoutDashboard,
  Receipt,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { OrgPermission } from "@/lib/org-permissions";

export type OrgMenuGroup = "overview" | "training" | "people" | "finance" | "admin";

/** Thứ tự và tiêu đề nhóm ở sidebar. Nhóm "overview" không có tiêu đề. */
export const ORG_MENU_GROUPS: readonly { id: OrgMenuGroup; label: string | null }[] = [
  { id: "overview", label: null },
  { id: "training", label: "Đào tạo" },
  { id: "people", label: "Nhân sự" },
  { id: "finance", label: "Tài chính" },
  { id: "admin", label: "Quản trị" },
];

export interface OrgMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** true: chỉ sáng khi đứng đúng href; false: sáng cả ở trang con. */
  exact: boolean;
  description: string;
  group: OrgMenuGroup;
  /** Cần ít nhất một quyền trong danh sách (any-of) ở tổ chức đang chọn. MANAGE bao hàm VIEW: liệt kê cả hai. */
  requires: readonly OrgPermission[];
  /** Mục đã khai báo trước cho GD1/GD2 nhưng trang chưa có: PR làm trang đó chỉ cần bỏ cờ này. */
  hidden?: true;
  /** Từ khoá phụ cho bảng lệnh Ctrl+K, viết không dấu; không hiện ra UI. */
  keywords?: readonly string[];
}

/**
 * SSOT menu khu /org, kể cả mục chưa mở (hidden). Thêm mục mới thì nối vào cuối (PR song song chỉ sửa đúng dòng của mình).
 * Sidebar, thanh chip mobile, tiêu đề header và bảng lệnh Ctrl+K đều đọc qua `visibleOrgMenu`.
 */
export const ORG_MENU_ITEMS: readonly OrgMenuItem[] = [
  { label: "Tổng quan", href: "/org", icon: LayoutDashboard, exact: true, group: "overview", requires: ["ORG_DASHBOARD_VIEW", "ORG_MEMBERS_MANAGE"], description: "Số liệu chung của tổ chức", keywords: ["dashboard", "trang chu"] },
  { label: "Thành viên", href: "/org/members", icon: Users, exact: false, group: "people", requires: ["ORG_MEMBERS_MANAGE"], description: "Thêm, gỡ và đổi vai thành viên", keywords: ["member", "giang vien", "hoc vien", "moi"] },
  { label: "Lớp học", href: "/org/classes", icon: GraduationCap, exact: false, group: "training", requires: ["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"], description: "Các lớp học của tổ chức", keywords: ["class", "lop"] },
  { label: "Phí sàn", href: "/org/platform-fee", icon: Receipt, exact: false, group: "finance", requires: ["ORG_PLATFORM_FEE_MANAGE", "ORG_FINANCE_VIEW"], description: "Mức phí, hạn và thanh toán phí sàn của trung tâm", keywords: ["phi san", "platform fee", "gia han", "hoa don"] },
  // GD1/GD2: khai báo trước, ẩn tới khi có trang.
  { label: "Khoá học", href: "/org/courses", icon: BookOpen, exact: false, group: "training", requires: ["ORG_COURSES_VIEW", "ORG_COURSES_MANAGE", "COURSES_APPROVE_OWN_ORG"], hidden: true, description: "Khoá học của tổ chức và duyệt khoá học", keywords: ["course", "khoa hoc", "duyet"] },
  { label: "Danh mục", href: "/org/categories", icon: FolderTree, exact: false, group: "training", requires: ["ORG_CATEGORIES_MANAGE"], hidden: true, description: "Danh mục khoá học của tổ chức", keywords: ["category", "danh muc"] },
  { label: "Lịch tổng", href: "/org/schedule", icon: CalendarDays, exact: false, group: "training", requires: ["ORG_SCHEDULE_MANAGE", "ORG_CLASSES_VIEW"], hidden: true, description: "Lịch học của mọi lớp trong tổ chức", keywords: ["schedule", "lich"] },
  { label: "Chi nhánh & phòng", href: "/org/branches", icon: Building, exact: false, group: "training", requires: ["ORG_BRANCHES_MANAGE"], hidden: true, description: "Chi nhánh và phòng học", keywords: ["branch", "chi nhanh", "phong"] },
  { label: "Học viên", href: "/org/students", icon: UserRound, exact: false, group: "training", requires: ["ORG_STUDENTS_VIEW", "ORG_STUDENTS_MANAGE"], hidden: true, description: "Học viên của tổ chức và cảnh báo học tập", keywords: ["student", "hoc vien", "canh bao"] },
  { label: "Đơn nghỉ GV", href: "/org/teacher-leaves", icon: CalendarX, exact: false, group: "people", requires: ["ORG_LEAVE_APPROVE"], hidden: true, description: "Duyệt đơn xin nghỉ của giảng viên", keywords: ["nghi phep", "don nghi", "leave"] },
  { label: "Nhân sự", href: "/org/staff", icon: Contact, exact: false, group: "people", requires: ["ORG_STAFF_VIEW", "ORG_STAFF_MANAGE"], hidden: true, description: "Hồ sơ nhân sự của tổ chức", keywords: ["staff", "nhan su"] },
  { label: "Hợp đồng", href: "/org/contracts", icon: FileSignature, exact: false, group: "people", requires: ["ORG_CONTRACTS_VIEW", "ORG_CONTRACTS_MANAGE"], hidden: true, description: "Hợp đồng với giảng viên và nhân sự", keywords: ["contract", "hop dong"] },
  { label: "Bảng công", href: "/org/timesheets", icon: ClipboardList, exact: false, group: "people", requires: ["ORG_TIMESHEETS_VIEW", "ORG_TIMESHEETS_APPROVE"], hidden: true, description: "Bảng công giảng dạy và duyệt công", keywords: ["timesheet", "bang cong", "cham cong"] },
  { label: "Nhật ký", href: "/org/audit-logs", icon: History, exact: false, group: "admin", requires: ["ORG_AUDIT_VIEW"], hidden: true, description: "Nhật ký thao tác trong tổ chức", keywords: ["audit", "nhat ky", "log"] },
  { label: "Vai trò", href: "/org/roles", icon: ShieldCheck, exact: false, group: "admin", requires: ["ORG_ROLES_MANAGE"], hidden: true, description: "Vai trò và quyền trong tổ chức", keywords: ["role", "vai tro", "quyen"] },
  { label: "Cài đặt", href: "/org/settings", icon: Settings, exact: false, group: "admin", requires: ["ORG_PROFILE_MANAGE"], hidden: true, description: "Thông tin tổ chức và chuyển quyền sở hữu", keywords: ["settings", "cai dat", "chuyen quyen"] },
];

/** Các mục đã có trang (không hidden). Tiêu đề tab (area-metadata) đọc từ đây. */
export const orgMenu: readonly OrgMenuItem[] = ORG_MENU_ITEMS.filter((item) => !item.hidden);

export interface OrgMenuAccess {
  /** Vai đang dùng là ORG_OWNER: chủ tổ chức thấy mọi mục (backend luôn giữ đủ quyền tổ chức cho vai này). */
  isOwner: boolean;
  hasAny: (perms: readonly OrgPermission[]) => boolean;
}

export function canSeeOrgMenuItem(item: OrgMenuItem, access: OrgMenuAccess): boolean {
  if (item.hidden) return false;
  return access.isOwner || access.hasAny(item.requires);
}

/** Menu theo quyền của người đang dùng, giữ thứ tự khai báo. */
export function visibleOrgMenu(access: OrgMenuAccess, items: readonly OrgMenuItem[] = ORG_MENU_ITEMS): OrgMenuItem[] {
  return items.filter((item) => canSeeOrgMenuItem(item, access));
}

/** Gom menu đã lọc theo nhóm (thứ tự ORG_MENU_GROUPS), bỏ nhóm rỗng. */
export function groupOrgMenu(items: readonly OrgMenuItem[]): { id: OrgMenuGroup; label: string | null; items: OrgMenuItem[] }[] {
  return ORG_MENU_GROUPS.map((g) => ({ ...g, items: items.filter((item) => item.group === g.id) })).filter((g) => g.items.length > 0);
}
