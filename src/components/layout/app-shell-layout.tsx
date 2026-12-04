"use client";

import { usePathname } from "next/navigation";
import { Header } from "./header";
import { Sidebar } from "./sidebar";
import { Footer } from "./footer";
import { BottomNav } from "./bottom-nav";
import { TeacherFrame } from "./teacher-frame";
import { useSidebarStore } from "@/stores/sidebar.store";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { cn } from "@/lib/utils";

interface AppShellLayoutProps {
  children: React.ReactNode;
  /**
   * Chỉ layout của trang ứng dụng đã đăng nhập ((app), (dashboard)) bật cờ này. Trang công khai ((main): /courses,
   * /help, /terms, /privacy, /teachers, /discussions...) giữ khung chung + Footer (liên kết pháp lý) cho cả giảng viên.
   */
  allowTeacherFrame?: boolean;
}

export function AppShellLayout({ children, allowTeacherFrame = false }: AppShellLayoutProps) {
  const pathname = usePathname();
  const contestFocus = /^\/contests\/[^/]+\/(play|result)$/.test(pathname);
  // Đang làm bài quiz: thanh tab dưới đè lên "Câu trước / Tiếp theo" ở mobile (QA4 S18). Trang kết quả giữ thanh tab.
  const hideBottomNav = contestFocus || /^\/quizzes\/[^/]+$/.test(pathname);
  const { isCollapsed } = useSidebarStore();
  const isExpanded = !isCollapsed; // sidebar.store.ts dùng chung 1 API isCollapsed (mục 14)
  const { activeRole, isAuthenticated } = useAuthStore();
  const normalizedRole = normalizeRole(activeRole);
  const isAdminRole = normalizedRole === "SYSTEM_ADMIN" || normalizedRole === "ORG_OWNER";
  // Học sinh, phụ huynh, khách VÀ admin (A-P2-4: admin ghé vài trang tài khoản
  // cá nhân qua layout này) dùng chung AppShellLayout — chọn đúng bộ tab cho
  // BottomNav (M-19 + QA guest P1: khách chưa đăng nhập trước đây rơi vào bộ
  // tab "student", 3/5 mục dẫn thẳng vào tường đăng nhập).
  const bottomNavRole = !isAuthenticated
    ? "guest"
    : isAdminRole
      ? "admin"
      : normalizedRole === "PARENT"
        ? "parent"
        : normalizedRole === "TEACHER"
          ? "teacher" // B-11: giảng viên ghé trang dùng chung vẫn thấy tab giảng viên
          : "student";

  // Q4-T19: giảng viên ghé trang dùng chung (thông báo, tin nhắn, hồ sơ) vẫn ở trong khung giảng viên.
  if (allowTeacherFrame && isAuthenticated && normalizedRole === "TEACHER" && !contestFocus) {
    return <TeacherFrame>{children}</TeacherFrame>;
  }

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <Header />
      <div className="flex flex-1 pt-16 min-h-0">
        {!contestFocus && <Sidebar />}
        <div
          className={cn(
            "flex-1 w-full flex flex-col overflow-x-hidden min-h-[calc(100dvh-4rem)] transition-all duration-200",
            !contestFocus && (isExpanded ? "lg:pl-48" : "lg:pl-[60px]")
          )}
        >
          {/* id="main-content": đích của skip link trong layout.tsx (H-04) */}
          <main
            id="main-content"
            className={cn(
              "flex-1",
              // --app-main-h: chiều cao còn lại cho trang lấp đầy màn hình (h-app-main); trừ BottomNav khi nó hiện.
              hideBottomNav
                ? "[--app-main-h:calc(100dvh-4rem)]"
                : "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0 [--app-main-h:calc(100dvh-10rem-env(safe-area-inset-bottom))] lg:[--app-main-h:calc(100dvh-4rem)]"
            )}
          >
            {children}
          </main>
          {!contestFocus && <Footer />}
          {!hideBottomNav && <BottomNav role={bottomNavRole} />}
        </div>
      </div>
    </div>
  );
}
