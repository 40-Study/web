"use client";

import Link from "next/link";
import { ChevronLeft, Focus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth.store";
import { resolveRoleAwareHref } from "@/lib/routes";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { ReportContentButton } from "@/components/report/report-content-button";

interface PlayerHeaderProps {
  courseTitle?: string;
  courseSlug: string;
  exerciseCount?: number;
  /** Bật chế độ tập trung (G28) — header bị ẩn khi đang tập trung nên chỉ cần nút BẬT. */
  onEnterFocusMode?: () => void;
  /** Khoá đang học: có thì hiện nút "Báo cáo" (báo cáo khoá học, backend không nhận báo cáo riêng từng bài). */
  courseId?: string;
  /** Giảng viên của khoá: không tự báo cáo khoá của mình. */
  instructorId?: string;
}

/** Light minimal header for course player */
export function PlayerHeader({ courseTitle, courseSlug, exerciseCount = 0, onEnterFocusMode, courseId, instructorId }: PlayerHeaderProps) {
  // A8 (QA vòng 2, N8): avatar trước đây ghi cứng "TK" cho mọi người học.
  const user = useAuthStore((s) => s.user);
  // Q5-T15 (L2): giảng viên xem thử khoá (player) bấm "Khoá học của tôi" phải tới /teacher/courses, không bị guard đá lại.
  // (lesson) không chạy useSystemRoleRemap nên tự quy vai tuỳ biến của tổ chức về vai hệ thống.
  const activeRole = useAuthStore((s) => s.activeRole);
  const roles = useAuthStore((s) => s.roles);
  const role = mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole;

  return (
    <header className="h-14 bg-card border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 z-20">
      {/* Left: Back arrow */}
      <div className="flex items-center">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
        >
          <Link href="/home" aria-label="Về trang chủ">
            <ChevronLeft className="w-6 h-6" />
          </Link>
        </Button>
      </div>

      {/* Right: My courses link + Exercises + avatar */}
      <div className="flex items-center gap-4 sm:gap-5">
        {onEnterFocusMode && (
          <Button
            type="button"
            variant="ghost"
            onClick={onEnterFocusMode}
            title="Chế độ tập trung (phím T)"
            aria-label="Bật chế độ tập trung (phím T)"
            className="h-auto gap-1.5 rounded-full px-2 py-1 text-sm font-normal text-foreground/85 hover:text-foreground"
          >
            <Focus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Tập trung</span>
          </Button>
        )}
        <Link
          href={resolveRoleAwareHref("/my-courses", role)}
          className="text-sm text-foreground/85 hover:text-foreground transition-colors whitespace-nowrap"
        >
          Khoá học của tôi
        </Link>

        <Link
          href={`/courses/${courseSlug}/exercises`}
          className="relative text-sm text-foreground hover:text-foreground transition-colors"
        >
          Bài tập
          {exerciseCount > 0 && (
            <span className="absolute -top-2 -right-4 bg-red-500 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center font-medium">
              {exerciseCount}
            </span>
          )}
        </Link>

        {courseId && (
          <ReportContentButton
            targetType="course"
            targetId={courseId}
            targetLabel={courseTitle}
            ownerId={instructorId}
            className="h-auto px-2 py-1 font-normal text-foreground/85 hover:text-foreground"
          />
        )}

        <Link
          href={user?.id ? `/profile/${user.id}` : "/login"}
          aria-label="Trang cá nhân"
          className="p-0.5 rounded-full hover:ring-2 hover:ring-border transition-all"
        >
          <Avatar src={user?.avatar} fallback={user?.name || "U"} size="sm" />
        </Link>
      </div>
    </header>
  );
}
