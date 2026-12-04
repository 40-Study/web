import { Building, CalendarDays, FileClock, GraduationCap, LayoutDashboard, Receipt, Users, type LucideIcon } from "lucide-react";

export interface OrgMenuItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** true: chỉ sáng khi đứng đúng href; false: sáng cả ở trang con. */
  exact: boolean;
  description: string;
  /** Từ khoá phụ cho bảng lệnh Ctrl+K, viết không dấu; không hiện ra UI. */
  keywords?: readonly string[];
}

/** SSOT menu khu /org: sidebar, thanh chip mobile, tiêu đề header và bảng lệnh Ctrl+K đều đọc từ đây. */
export const orgMenu: readonly OrgMenuItem[] = [
  { label: "Tổng quan", href: "/org", icon: LayoutDashboard, exact: true, description: "Số liệu chung của tổ chức", keywords: ["dashboard", "trang chu"] },
  { label: "Thành viên", href: "/org/members", icon: Users, exact: false, description: "Thêm, gỡ và đổi vai thành viên", keywords: ["member", "giang vien", "hoc vien", "moi"] },
  { label: "Lớp học", href: "/org/classes", icon: GraduationCap, exact: false, description: "Các lớp học của tổ chức", keywords: ["class", "lop"] },
  { label: "Lịch tổng", href: "/org/schedule", icon: CalendarDays, exact: false, description: "Lịch học của mọi lớp, xung đột giảng viên và phòng", keywords: ["schedule", "lich", "thoi khoa bieu", "xung dot"] },
  { label: "Đơn xin nghỉ", href: "/org/leave-requests", icon: FileClock, exact: false, description: "Duyệt đơn xin nghỉ của giảng viên và chọn người dạy thay", keywords: ["leave", "xin nghi", "day thay", "giang vien"] },
  { label: "Chi nhánh & phòng", href: "/org/branches", icon: Building, exact: false, description: "Chi nhánh và phòng học của tổ chức", keywords: ["branch", "room", "chi nhanh", "phong hoc", "co so"] },
  { label: "Phí sàn", href: "/org/platform-fee", icon: Receipt, exact: false, description: "Mức phí, hạn và thanh toán phí sàn của trung tâm", keywords: ["phi san", "platform fee", "gia han", "hoa don"] },
];
