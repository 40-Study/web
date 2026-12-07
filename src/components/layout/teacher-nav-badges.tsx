"use client";

import { useIsTeacherRole, useTeacherTodoCount } from "@/hooks/queries/use-assignment-manage";
import { MessagesNavBadge } from "./messages-nav-badge";
import type { TeacherMenuBadge } from "./teacher-menu";

// Cùng kiểu số đỏ với badge "Bài tập" của học viên (student-nav-badges.tsx): góc icon khi menu thu gọn, cuối dòng khi mở.
const CORNER_BADGE_CLASS =
  "absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white";
const INLINE_BADGE_CLASS =
  "ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white tabular-nums";

/**
 * Số việc bài tập cần giảng viên xử lý (GET /teacher/assignments/todo/count, `badge_count` cá nhân): gia hạn chờ duyệt + bài
 * chờ chốt + bài quá hạn còn người chưa nộp + bài có bài nộp kẹt / lỗi chấm. Không tính sắp hạn, nháp. Chỉ hỏi API khi vai
 * đang dùng là giảng viên; làm mới mỗi phút (bộ đếm giờ duy nhất cho dữ liệu này). Không có việc thì không hiện gì.
 */
export function AssignmentTodoNavBadge({ collapsed = false }: { collapsed?: boolean }) {
  const isTeacher = useIsTeacherRole();
  const { data } = useTeacherTodoCount(isTeacher);
  const count = isTeacher ? data?.badge_count ?? 0 : 0;
  if (count <= 0) return null;
  const text = count > 99 ? "99+" : String(count);
  // Số hiển thị ẩn với trình đọc màn hình; câu đầy đủ nằm trong tên của link menu (", 5 việc cần xử lý").
  return (
    <>
      <span className="sr-only">{`, ${count} việc cần xử lý`}</span>
      <span aria-hidden="true" data-testid="assignment-todo-badge" className={collapsed ? CORNER_BADGE_CLASS : INLINE_BADGE_CLASS}>
        {text}
      </span>
    </>
  );
}

/** Badge theo khoá khai báo trong `teacher-menu.ts`. */
export function TeacherMenuBadgeView({ badge, collapsed }: { badge?: TeacherMenuBadge; collapsed?: boolean }) {
  if (badge === "assignment-todo") return <AssignmentTodoNavBadge collapsed={collapsed} />;
  if (badge === "messages") return <MessagesNavBadge inline={!collapsed} />;
  return null;
}
