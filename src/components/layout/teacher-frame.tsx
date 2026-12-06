"use client";

import { usePathname } from "next/navigation";
import { BottomNav } from "./bottom-nav";
import { Header } from "./header";
import { TeacherMain } from "./teacher-main";
import { TeacherSidebar } from "./teacher-sidebar";
import { isTeacherStudioPath } from "./teacher-studio-route";
import { PlatformFeeLockGuard } from "@/components/platform-fee/platform-fee-lock-guard";

/**
 * Khung giao diện giảng viên: header, sidebar giảng viên, BottomNav giảng viên. Dùng cho mọi trang /teacher/** và
 * (Q4-T19) cho trang dùng chung (/notifications, /messages, /profile) khi vai đang dùng là giảng viên, để giảng viên
 * không bị đổi sang sidebar thu gọn và footer của trang học viên khi bấm chuông hay tin nhắn.
 *
 * AI Studio (/teacher/ai) là ngoại lệ: không có Header chung. Thanh điều hướng giảng viên chạy từ đỉnh màn hình, còn
 * hành động của Header (Dạy ngay, chuông, menu tài khoản) và banner phí sàn do chính Studio đặt trong thanh trên của nó.
 */
export function TeacherFrame({ children }: { children: React.ReactNode }) {
  const studio = isTeacherStudioPath(usePathname() ?? "");
  return (
    <div className="min-h-dvh bg-background">
      {!studio && <Header />}
      <div className={studio ? "flex flex-1" : "flex flex-1 pt-16"}>
        <TeacherSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          {/* Đệm dưới (pb-32 ở mobile) chừa chỗ cho BottomNav thật (cao ~90px + cách đáy 16px); chi tiết trong TeacherMain. */}
          <TeacherMain>
            {/* Phí sàn: banner nhắc hạn / khoá, và chuyển về trang Phí sàn khi hết hạn. Studio tự đặt banner dưới thanh trên. */}
            {!studio && <PlatformFeeLockGuard feeHref="/teacher/platform-fee" />}
            {children}
          </TeacherMain>
          <BottomNav role="teacher" />
        </div>
      </div>
    </div>
  );
}
