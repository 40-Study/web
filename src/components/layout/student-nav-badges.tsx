"use client";

import { FriendsNavBadge } from "@/components/friends/friends-nav-badge";
import { useDueAssignmentCount, useHasLiveSessionNow } from "@/hooks/queries/use-student-nav-badges";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import type { StudentMenuBadge } from "./student-menu";

const COUNT_BADGE_CLASS =
  "absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white";

function useIsRealStudent() {
  return normalizeRole(useAuthStore((s) => s.activeRole)) === "STUDENT";
}

/** Số bài đang mở chưa nộp, góc trên phải icon "Bài tập". Không có bài thì không hiện gì. */
export function AssignmentsNavBadge() {
  const count = useDueAssignmentCount(useIsRealStudent());
  if (count <= 0) return null;
  return (
    <span role="status" aria-label={`${count} bài tập cần làm`} className={COUNT_BADGE_CLASS}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Chấm đỏ trên tab Lịch khi có buổi livestream đang diễn ra. */
export function LiveNowDot() {
  const live = useHasLiveSessionNow(useIsRealStudent());
  if (!live) return null;
  return (
    <span
      role="status"
      aria-label="Có buổi học đang live"
      className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-card"
    />
  );
}

/** Badge theo khoá khai báo trong `student-menu.ts`. */
export function StudentMenuBadgeView({ badge }: { badge?: StudentMenuBadge }) {
  if (badge === "friends") return <FriendsNavBadge />;
  if (badge === "assignments") return <AssignmentsNavBadge />;
  return null;
}
