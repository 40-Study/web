"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  BookOpen,
  Trophy,
  User,
  Calendar,
  GraduationCap,
  Users,
  Wallet,
  ClipboardList,
  UserCheck,
  Radio,
  MessageSquare,
  MoreHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { FriendsNavBadge } from "@/components/friends/friends-nav-badge";
import { canUseFriends } from "@/components/friends/friends-access";
import { normalizeRole } from "@/lib/routes";
import { TeacherMoreSheet, getTeacherOverflowItems } from "@/components/layout/teacher-more-sheet";

type UserRole = "student" | "teacher" | "parent" | "guest" | "admin";

interface NavItem {
  icon: React.ReactNode;
  label: string;
  href: string;
  /** Chấm số đặt góc trên phải icon (vd. lời mời kết bạn chờ). */
  badge?: React.ReactNode;
}

// Nhãn thống nhất tiếng Việt cho mọi vai trò (M-03); /children và /reports trỏ tới
// route thật (/settings/family) hoặc bị bỏ khi chưa có trang tương ứng (H-06).
const navConfigs: Record<UserRole, NavItem[]> = {
  student: [
    { icon: <Home className="w-5 h-5" />, label: "Trang chủ", href: "/home" },
    { icon: <Calendar className="w-5 h-5" />, label: "Lịch học", href: "/schedule" },
    // Nhãn ngắn "Live": bottom-nav học viên có 7 tab, "Livestream" không vừa 390px.
    { icon: <Radio className="w-5 h-5" />, label: "Live", href: "/livestream" },
    { icon: <BookOpen className="w-5 h-5" />, label: "Khoá học", href: "/courses" },
    { icon: <Trophy className="w-5 h-5" />, label: "Xếp hạng", href: "/leaderboard" },
    // Bạn bè chỉ dành cho học viên (Q1): các vai khác không có mục này.
    { icon: <UserCheck className="w-5 h-5" />, label: "Bạn bè", href: "/friends", badge: <FriendsNavBadge /> },
    { icon: <User className="w-5 h-5" />, label: "Cá nhân", href: "/profile" },
  ],
  teacher: [
    { icon: <Calendar className="w-5 h-5" />, label: "Lịch", href: "/teacher/schedule" },
    { icon: <BookOpen className="w-5 h-5" />, label: "Khoá học", href: "/teacher/courses" },
    { icon: <Users className="w-5 h-5" />, label: "Học viên", href: "/teacher/students" },
    // B-11: Tin nhắn là route dùng chung nhưng giảng viên cần vào được từ menu (trước chỉ gõ URL).
    { icon: <MessageSquare className="w-5 h-5" />, label: "Tin nhắn", href: "/messages" },
    // Lớp học là việc hằng ngày của GV nên lên tab; "Thống kê" xuống hộp "Khác" (tự suy ra từ menu sidebar).
    { icon: <GraduationCap className="w-5 h-5" />, label: "Lớp học", href: "/teacher/classes" },
    { icon: <Wallet className="w-5 h-5" />, label: "Ví", href: "/teacher/wallet" },
  ],
  parent: [
    { icon: <Home className="w-5 h-5" />, label: "Trang chủ", href: "/home" },
    { icon: <Users className="w-5 h-5" />, label: "Con của tôi", href: "/settings/family" },
    // Q5-PG-09: phụ huynh chỉ tới được trả lời của giảng viên qua chuông hoặc nút "Nhắn giảng viên" (sidebar 1280 đã có).
    { icon: <MessageSquare className="w-5 h-5" />, label: "Tin nhắn", href: "/messages" },
    { icon: <User className="w-5 h-5" />, label: "Cá nhân", href: "/profile" },
  ],
  // Khách chưa đăng nhập (QA guest P1): trước đây dùng chung bộ tab "student",
  // 3/5 mục (Trang chủ→/home, Lịch học, Xếp hạng) trỏ route cần đăng nhập nên
  // bấm là bị đá sang /login dù đang đứng ở trang public. Chỉ giữ mục thật sự
  // dùng được khi chưa đăng nhập.
  guest: [
    { icon: <Home className="w-5 h-5" />, label: "Trang chủ", href: "/" },
    { icon: <BookOpen className="w-5 h-5" />, label: "Khoá học", href: "/courses" },
    // Q5-PG-09: /contests là trang công khai (sidebar 1280 của khách có), bottom-nav 390 từng thiếu.
    { icon: <Trophy className="w-5 h-5" />, label: "Cuộc thi", href: "/contests" },
    { icon: <User className="w-5 h-5" />, label: "Đăng nhập", href: "/login" },
  ],
  // A-P2-4: admin chỉ ghé `(app)/**` cho vài trang tài khoản cá nhân
  // (`(app)/layout.tsx` § ADMIN_ALLOWED_EXACT_ROUTES) — không lộ menu học
  // sinh/game-hoá, chỉ để lại lối về hồ sơ của chính họ.
  admin: [
    { icon: <User className="w-5 h-5" />, label: "Cá nhân", href: "/profile" },
  ],
};

interface BottomNavProps {
  role?: UserRole;
  className?: string;
}

export function BottomNav({ role = "student", className }: BottomNavProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const { user, activeRole } = useAuthStore();
  const profileHref = user?.id ? `/profile/${user.id}` : "/login";
  const tabs = navConfigs[role]
    .filter((tab) => tab.href !== "/friends" || canUseFriends(activeRole))
    // Cùng nguyên tắc với Bạn bè: tab Live chỉ cho vai học viên THẬT (teacher rơi vào bộ tab student ở B-11).
    .filter((tab) => tab.href !== "/livestream" || normalizeRole(activeRole) === "STUDENT")
    .map((tab) => (tab.href === "/profile" ? { ...tab, href: profileHref } : tab));
  // Q3-11: 390px chỉ đủ ~7 tab nên các trang giảng viên còn lại (Thống kê, Bài tập, Cuộc thi, AI Studio...) nằm trong
  // tab "Khác", suy ra từ chính menu sidebar thay vì liệt kê lại.
  const overflowItems = role === "teacher" ? getTeacherOverflowItems(tabs.map((tab) => tab.href)) : [];
  const isMoreActive = overflowItems.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));

  return (
    <>
    {/* z-40, dưới hộp thoại (Dialog z-50, cùng render trong cây trang): backdrop phải phủ cả thanh này ở mobile. */}
    <nav
      aria-label="Điều hướng nhanh"
      className={cn(
        "fixed bottom-4 left-2 right-2 sm:left-4 sm:right-4 bg-card/95 backdrop-blur-md border border-border rounded-2xl shadow-raised lg:hidden z-40",
        className
      )}
    >
      <div className="flex justify-around py-2 safe-area-bottom">
        {tabs.map((tab) => {
          const isActive =
            pathname === tab.href ||
            (tab.href !== "/home" &&
              tab.href !== "/teacher/schedule" &&
              tab.href !== "/" && // guest "Trang chủ" -> "/"; startsWith("/") khớp MỌI route
              pathname.startsWith(tab.href));

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                // flex-1 + min-w-0 (không còn min-w-[56px]): 7 tab × 56px = 392px tràn khung 390px.
                // Nav inset left-2/right-2 + nhãn 10px ở mobile: 7 tab × 53px, nhãn dài nhất ("Trang chủ") ~48px (F-15).
                "flex flex-1 min-w-0 flex-col items-center gap-1 px-1 py-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                isActive
                  ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span className="relative">
                {tab.icon}
                {tab.badge}
              </span>
              <span className="whitespace-nowrap text-[10px] font-medium leading-none sm:text-[11px]">{tab.label}</span>
            </Link>
          );
        })}
        {overflowItems.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              "flex flex-1 min-w-0 flex-col items-center gap-1 px-1 py-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              isMoreActive
                ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="whitespace-nowrap text-[10px] font-medium leading-none sm:text-[11px]">Khác</span>
          </button>
        )}
      </div>
    </nav>
    {/* Ngoài <nav>: backdrop-blur của nav tạo containing block làm hộp thoại fixed bị kẹt trong thanh nav. */}
    {overflowItems.length > 0 && (
      <TeacherMoreSheet open={moreOpen} onOpenChange={setMoreOpen} items={overflowItems} />
    )}
    </>
  );
}
