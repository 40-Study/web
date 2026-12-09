import type { LucideIcon } from "lucide-react";
import {
  Calendar,
  CalendarX,
  CalendarOff,
  BookOpen,
  Users,
  ClipboardList,
  BarChart3,
  Wallet,
  Trophy,
  MessageSquare,
  GraduationCap,
  Sparkles,
  Receipt,
} from "lucide-react";

/** Badge cắm vào mục menu; component thật nằm ở `teacher-nav-badges.tsx` (file này không chứa JSX). */
export type TeacherMenuBadge = "assignment-todo" | "messages";

export interface TeacherMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Khoá badge (không đặt tên `badge`: `NavMenuItem.badge` của hộp "Khác" là ReactNode). */
  badgeKey?: TeacherMenuBadge;
}

/**
 * Menu khu giảng viên — NGUỒN DUY NHẤT cho `TeacherSidebar` (route `/teacher/**`) và `Sidebar` (khung dùng chung
 * `(app)/**` khi vai đang dùng là TEACHER). Trước đây khung dùng chung dựng menu học viên cho giảng viên nên đứng ở
 * /messages, /notifications, /settings là mất đường quay về khu giảng viên (QA B-11).
 * "Tin nhắn" trỏ route `(app)/messages`: giảng viên trả lời học viên ở đó, trước đây chỉ vào được bằng gõ URL.
 */
export const TEACHER_MENU_ITEMS: TeacherMenuItem[] = [
  { label: "AI Studio", href: "/teacher/ai", icon: Sparkles },
  { label: "Lịch giảng dạy", href: "/teacher/schedule", icon: Calendar },
  { label: "Quản lý khoá học", href: "/teacher/courses", icon: BookOpen },
  { label: "Lớp học", href: "/teacher/classes", icon: GraduationCap },
  // Backend #164: đơn xin phép vắng của phụ huynh cho các lớp giảng viên được phân công.
  { label: "Đơn xin vắng", href: "/teacher/absence-requests", icon: CalendarX },
  // Giảng viên tự xin nghỉ một buổi dạy và đề xuất người dạy thay (backend /me/leave-requests); tổ chức duyệt ở /org/leave-requests.
  { label: "Xin nghỉ dạy", href: "/teacher/leave-requests", icon: CalendarOff },
  { label: "Bảng công", href: "/teacher/timesheets", icon: ClipboardList },
  // QA-B-16: menu ghi "học sinh" trong khi tiêu đề trang và các nơi khác ghi "học viên".
  { label: "Quản lý học viên", href: "/teacher/students", icon: Users },
  // Badge = số việc bài tập cần xử lý (backend #251, GET /teacher/assignments/todo/count).
  { label: "Quản lý bài tập", href: "/teacher/assignments", icon: ClipboardList, badgeKey: "assignment-todo" },
  { label: "Cuộc thi", href: "/teacher/contests", icon: Trophy },
  { label: "Tin nhắn", href: "/messages", icon: MessageSquare, badgeKey: "messages" },
  { label: "Thống kê", href: "/teacher/analytics", icon: BarChart3 },
  { label: "Ví", href: "/teacher/wallet", icon: Wallet },
  // Phí sàn theo kỳ (backend #204): mức phí, hạn, hoá đơn và thanh toán; vẫn mở được khi tài khoản bị khoá.
  { label: "Phí sàn", href: "/teacher/platform-fee", icon: Receipt },
];
