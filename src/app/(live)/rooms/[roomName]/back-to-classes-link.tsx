"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRoleAwareHref } from "@/hooks/use-role-aware-href";

/**
 * Lối về từ màn "không vào được buổi học": trang page.tsx là server component nên không đọc được vai, tách ra đây.
 * `to="schedule"` (buổi chưa bắt đầu / đã huỷ) dẫn về lịch học; mặc định về danh sách lớp học.
 */
export function BackToClassesLink({ to = "courses" }: { to?: "courses" | "schedule" }) {
  const roleAwareHref = useRoleAwareHref();
  return (
    <Button asChild className="mt-6 h-auto min-h-11 px-6 py-2 text-sm sm:min-h-0">
      <Link href={roleAwareHref(to === "schedule" ? "/schedule" : "/my-courses")}>
        {to === "schedule" ? "Về lịch học" : "Quay lại danh sách lớp học"}
      </Link>
    </Button>
  );
}
