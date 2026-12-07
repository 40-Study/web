import type { LucideIcon } from "lucide-react";
import {
  Home, BookOpen, MessageSquare, Calendar, Award, Users, Trophy, Coins, UsersRound, GraduationCap, MessageSquareText,
  CalendarCheck, CalendarX, ScrollText, UserCheck, Radio, Bot, ClipboardList, BarChart3, School,
  MessagesSquare,
} from "lucide-react";
import { ROLE_SCOPED_ROUTES, type NavRole } from "@/lib/routes";

export type StudentMenuGroup = "learn" | "social" | "more";

/** Thứ tự và tiêu đề nhóm của sidebar học viên. */
export const STUDENT_MENU_GROUPS: { key: StudentMenuGroup; label: string }[] = [
  { key: "learn", label: "Học tập" },
  { key: "social", label: "Giao lưu" },
  { key: "more", label: "Khác" },
];

/** Badge cắm vào mục menu; component thật nằm ở `student-nav-badges.tsx` (file này không chứa JSX). */
export type StudentMenuBadge = "friends" | "assignments" | "messages";

export interface StudentMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Vai trò được thấy mục này; thiếu role hiện tại (kể cả GUEST) thì ẩn. */
  roles: NavRole[];
  group: StudentMenuGroup;
  badge?: StudentMenuBadge;
}

/**
 * Route tĩnh có mặt trong `ROLE_SCOPED_ROUTES` (`lib/routes.ts`) thì menu LẤY NGUYÊN `roles` từ đó, không khai báo lại:
 * menu ẩn mục mà route guard đọc danh sách khác thì gõ thẳng URL vẫn vào được (review PR #26 MAJOR #1). Route không nằm
 * trong bảng (Trang chủ, Khám phá, Trợ lý AI) giữ mảng roles khai báo tại chỗ.
 */
function rolesFromRouteTable(href: string): NavRole[] {
  const entry = ROLE_SCOPED_ROUTES.find((r) => r.href === href);
  if (!entry) {
    throw new Error(
      `student-menu.ts: route "${href}" không có entry trong ROLE_SCOPED_ROUTES (lib/routes.ts): ` +
        `thêm vào đó trước, đừng khai báo roles rời ở đây (tránh lệch menu/route).`
    );
  }
  return entry.roles;
}

/**
 * NGUỒN DUY NHẤT cho menu khung dùng chung `(app)/**` (học viên, phụ huynh, khách): sidebar desktop, tab dưới và hộp
 * "Khác" của học viên đều đọc từ đây, nên thêm trang mới là có ở cả desktop lẫn mobile.
 *
 * Thứ tự mảng là thứ tự phẳng mà khách/phụ huynh thấy (không đổi so với trước); học viên thấy chia nhóm theo
 * `STUDENT_MENU_GROUPS`, trong nhóm giữ thứ tự mảng.
 * - Phụ huynh không có mục game-hoá (Nhóm, Xu, Bạn bè...); "Gia đình" đổi nhãn "Con của tôi" khi xem bằng vai phụ huynh.
 * - "Cuộc thi": phụ huynh THẤY (chỉ đọc, contract cuộc thi §7).
 * - Admin: không mục nào khai báo vai này nên sidebar rỗng ở vài trang tài khoản được phép.
 * - "Trợ lý AI": /ai-chat không nằm trong ROLE_SCOPED_ROUTES (mọi vai đăng nhập vào được) nên roles khai báo tại chỗ;
 *   giảng viên đã có AI Studio trong menu riêng.
 */
export function buildStudentMenuItems(homeHref: string, familyLabel: string): StudentMenuItem[] {
  return [
    { label: "Trang chủ", href: homeHref, icon: Home, roles: ["GUEST", "STUDENT", "PARENT"], group: "learn" },
    { label: "Khám phá", href: "/courses", icon: BookOpen, roles: ["GUEST", "STUDENT", "PARENT"], group: "more" },
    { label: "Cuộc thi", href: "/contests", icon: Trophy, roles: rolesFromRouteTable("/contests"), group: "social" },
    { label: "Khoá học của tôi", href: "/my-courses", icon: GraduationCap, roles: rolesFromRouteTable("/my-courses"), group: "learn" },
    { label: "Lớp của tôi", href: "/my-classes", icon: School, roles: rolesFromRouteTable("/my-classes"), group: "learn" },
    { label: "Bài tập", href: "/my-assignments", icon: ClipboardList, roles: rolesFromRouteTable("/my-assignments"), group: "learn", badge: "assignments" },
    { label: "Lịch học", href: "/schedule", icon: Calendar, roles: rolesFromRouteTable("/schedule"), group: "learn" },
    { label: "Livestream", href: "/livestream", icon: Radio, roles: rolesFromRouteTable("/livestream"), group: "learn" },
    { label: "Điểm của tôi", href: "/my-grades", icon: Award, roles: rolesFromRouteTable("/my-grades"), group: "learn" },
    { label: "Nhận xét buổi học", href: "/my-evaluations", icon: MessageSquareText, roles: rolesFromRouteTable("/my-evaluations"), group: "learn" },
    { label: "Chuyên cần", href: "/my-attendance", icon: CalendarCheck, roles: rolesFromRouteTable("/my-attendance"), group: "learn" },
    { label: "Xin nghỉ", href: "/my-absence-requests", icon: CalendarX, roles: rolesFromRouteTable("/my-absence-requests"), group: "learn" },
    { label: "Chứng chỉ", href: "/certificates", icon: ScrollText, roles: rolesFromRouteTable("/certificates"), group: "learn" },
    { label: "Tin nhắn", href: "/messages", icon: MessageSquare, roles: rolesFromRouteTable("/messages"), group: "social", badge: "messages" },
    { label: "Nhóm", href: "/groups", icon: UsersRound, roles: rolesFromRouteTable("/groups"), group: "social" },
    { label: "Bạn bè", href: "/friends", icon: UserCheck, roles: rolesFromRouteTable("/friends"), group: "social", badge: "friends" },
    // Diễn đàn là trang công khai (không có trong ROLE_SCOPED_ROUTES) nên khai vai trực tiếp; trước đây chỉ có link ở footer.
    { label: "Thảo luận", href: "/discussions", icon: MessagesSquare, roles: ["STUDENT"], group: "social" },
    { label: "Xếp hạng", href: "/leaderboard", icon: BarChart3, roles: rolesFromRouteTable("/leaderboard"), group: "social" },
    { label: "Trợ lý AI", href: "/ai-chat", icon: Bot, roles: ["STUDENT"], group: "more" },
    { label: "Xu", href: "/coins", icon: Coins, roles: rolesFromRouteTable("/coins"), group: "more" },
    { label: "Thành tích", href: "/achievements", icon: Award, roles: rolesFromRouteTable("/achievements"), group: "more" },
    { label: familyLabel, href: "/settings/family", icon: Users, roles: rolesFromRouteTable("/settings/family"), group: "more" },
  ];
}

/** Chia mục theo nhóm (thứ tự `STUDENT_MENU_GROUPS`), bỏ nhóm rỗng. */
export function groupStudentMenuItems<T extends Pick<StudentMenuItem, "group">>(items: readonly T[]) {
  return STUDENT_MENU_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter(
    (g) => g.items.length > 0
  );
}
