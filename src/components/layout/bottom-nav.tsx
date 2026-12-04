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
  MessageSquare,
  MoreHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth.store";
import { MoreSheet, getOverflowItems, type NavMenuItem } from "@/components/layout/more-sheet";
import { getTeacherOverflowItems } from "@/components/layout/teacher-more-sheet";
import { groupStudentMenuItems } from "@/components/layout/student-menu";
import { AssignmentsNavBadge, LiveNowDot, StudentMenuBadgeView } from "@/components/layout/student-nav-badges";
import { useVisibleStudentMenuItems } from "@/components/layout/use-student-menu";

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
  // 4 tab việc học hằng ngày + "Khác". Live, Điểm, Chuyên cần, Chứng chỉ, Khám phá, Xếp hạng, Bạn bè, Cá nhân... nằm
  // trong hộp "Khác", suy ra từ cùng menu sidebar (`student-menu.ts`) nên không trang nào bị mất đường vào ở 390px.
  student: [
    { icon: <Home className="w-5 h-5" />, label: "Trang chủ", href: "/home" },
    { icon: <GraduationCap className="w-5 h-5" />, label: "Học tập", href: "/my-courses" },
    { icon: <ClipboardList className="w-5 h-5" />, label: "Bài tập", href: "/my-assignments", badge: <AssignmentsNavBadge /> },
    { icon: <Calendar className="w-5 h-5" />, label: "Lịch", href: "/schedule", badge: <LiveNowDot /> },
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
  const { user } = useAuthStore();
  const profileHref = user?.id ? `/profile/${user.id}` : "/login";
  const { items: studentMenu } = useVisibleStudentMenuItems("STUDENT");
  const studentHrefs = new Set(studentMenu.map((item) => item.href));
  const tabs = navConfigs[role]
    // Tab học viên theo cùng quy tắc vai với menu sidebar (vd. vai thật là giảng viên thì không có trang học viên-only).
    .filter((tab) => role !== "student" || studentHrefs.has(tab.href))
    .map((tab) => (tab.href === "/profile" ? { ...tab, href: profileHref } : tab));
  const tabHrefs = tabs.map((tab) => tab.href);
  // Q3-11: 390px chỉ đủ vài tab nên các trang còn lại nằm trong tab "Khác", suy ra từ chính menu sidebar thay vì liệt
  // kê lại. Học viên thêm "Cá nhân" (hồ sơ nằm ở menu avatar trên desktop).
  const overflowItems: NavMenuItem[] =
    role === "teacher"
      ? getTeacherOverflowItems(tabHrefs)
      : role === "student"
        ? [
            ...groupStudentMenuItems(getOverflowItems(studentMenu, tabHrefs)).flatMap((g) => g.items).map((item) => ({
              ...item,
              badge: item.badge ? <StudentMenuBadgeView badge={item.badge} /> : undefined,
            })),
            { label: "Cá nhân", href: profileHref, icon: User },
          ]
        : [];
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
            <Button
              key={tab.href}
              asChild
              variant="ghost"
              className={cn(
                // flex-1 + min-w-0 (không còn min-w-[56px]): 7 tab × 56px = 392px tràn khung 390px.
                // Nav inset left-2/right-2 + nhãn 10px ở mobile: 7 tab × 53px, nhãn dài nhất ("Trang chủ") ~48px (F-15).
                "h-auto flex-1 min-w-0 flex-col items-center gap-1 px-1 py-2 font-normal",
                isActive
                  ? "text-primary-600 dark:text-primary-400 bg-primary-50 hover:bg-primary-50 dark:bg-primary-900/30 dark:hover:bg-primary-900/30"
                  : "text-muted-foreground hover:bg-transparent hover:text-foreground"
              )}
            >
            <Link href={tab.href}>
              <span className="relative">
                {tab.icon}
                {tab.badge}
              </span>
              <span className="whitespace-nowrap text-[10px] font-medium leading-none sm:text-[11px]">{tab.label}</span>
            </Link>
            </Button>
          );
        })}
        {overflowItems.length > 0 && (
          // ui-primitives-ignore: MoreSheet là Dialog điều khiển bằng state (không có DialogTrigger) nên nút phải tự khai aria-haspopup="dialog".
          <Button
            type="button"
            variant="ghost"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              "h-auto flex flex-1 min-w-0 flex-col items-center gap-1 px-1 py-2 text-[10px] font-medium",
              isMoreActive
                ? "text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30"
                : "text-muted-foreground hover:bg-transparent hover:text-foreground"
            )}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="whitespace-nowrap text-[10px] font-medium leading-none sm:text-[11px]">Khác</span>
          </Button>
        )}
      </div>
    </nav>
    {/* Ngoài <nav>: backdrop-blur của nav tạo containing block làm hộp thoại fixed bị kẹt trong thanh nav. */}
    {overflowItems.length > 0 && (
      <MoreSheet
        open={moreOpen}
        onOpenChange={setMoreOpen}
        items={overflowItems}
        navLabel={role === "teacher" ? "Trang giảng viên khác" : "Trang học tập khác"}
      />
    )}
    </>
  );
}
