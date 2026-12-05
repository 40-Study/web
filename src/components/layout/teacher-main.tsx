"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Không gian làm việc tràn sát mép khung (không đệm của trang thường): AI Studio và Tin nhắn (danh sách + hội thoại). */
const FULL_BLEED_ROOTS = ["/teacher/ai", "/messages"];
const isFullBleed = (pathname: string) => FULL_BLEED_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`));

/**
 * Vùng nội dung của khung giảng viên. Đặt `--app-main-h` (chiều cao còn lại cho trang lấp đầy màn hình, `h-app-main`)
 * = 100dvh - header - đệm của vùng này - banner phí sàn (khi hiện). Trang thường có đệm p-4/md:p-6 và chừa chỗ cho
 * BottomNav ở mobile; không gian làm việc (AI Studio, Tin nhắn) bỏ đệm, chỉ còn chừa BottomNav ở mobile (7rem) nên cao đúng phần còn lại.
 */
export function TeacherMain({ children }: { children: React.ReactNode }) {
  const fullBleed = isFullBleed(usePathname() ?? "");
  return (
    <main
      id="main-content"
      className={cn(
        "w-full flex-1",
        fullBleed
          ? "p-0 pb-28 md:pb-0 [--app-main-h:calc(100dvh-11rem-var(--app-banner-h,0px))] md:[--app-main-h:calc(100dvh-4rem-var(--app-banner-h,0px))]"
          : "p-4 md:p-6 pb-32 md:pb-6 [--app-main-h:calc(100dvh-13rem-var(--app-banner-h,0px))] md:[--app-main-h:calc(100dvh-7rem-var(--app-banner-h,0px))]"
      )}
    >
      {children}
    </main>
  );
}
