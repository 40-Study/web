"use client";

import { FriendsNavBadge } from "@/components/friends/friends-nav-badge";
import { useDueAssignmentCount, useHasLiveSessionNow } from "@/hooks/queries/use-student-nav-badges";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MessagesNavBadge } from "./messages-nav-badge";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import type { StudentMenuBadge } from "./student-menu";

const COUNT_BADGE_CLASS =
  "absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white";

/** Vai học viên THẬT, cùng cách quy vai tổ chức (QA3_STUDENT -> STUDENT) với menu và route guard. */
function useIsRealStudent() {
  const activeRole = useAuthStore((s) => s.activeRole);
  const roles = useAuthStore((s) => s.roles);
  return normalizeRole(mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole) === "STUDENT";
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
  // Chấm chỉ nằm trên tab dưới (ẩn từ lg): màn rộng không hỏi API mỗi phút cho một chấm không ai thấy.
  const bottomNavVisible = useMediaQuery("(max-width: 1023px)");
  const isStudent = useIsRealStudent();
  const live = useHasLiveSessionNow(isStudent && bottomNavVisible);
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
  if (badge === "messages") return <MessagesNavBadge />;
  return null;
}
