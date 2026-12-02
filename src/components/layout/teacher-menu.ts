import type { LucideIcon } from "lucide-react";
import {
  Calendar,
  CalendarX,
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

export interface TeacherMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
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
  // QA-B-16: menu ghi "học sinh" trong khi tiêu đề trang và các nơi khác ghi "học viên".
  { label: "Quản lý học viên", href: "/teacher/students", icon: Users },
  { label: "Quản lý bài tập", href: "/teacher/assignments", icon: ClipboardList },
  { label: "Cuộc thi", href: "/teacher/contests", icon: Trophy },
  { label: "Tin nhắn", href: "/messages", icon: MessageSquare },
  { label: "Thống kê", href: "/teacher/analytics", icon: BarChart3 },
  { label: "Ví", href: "/teacher/wallet", icon: Wallet },
  // Phí sàn theo kỳ (backend #204): mức phí, hạn, hoá đơn và thanh toán; vẫn mở được khi tài khoản bị khoá.
  { label: "Phí sàn", href: "/teacher/platform-fee", icon: Receipt },
];
