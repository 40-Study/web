import type { Class } from "@/services/class.service";

/** Giá trị "buổi học" đặc biệt: bài giao cho cả lớp, không gắn buổi nào (bài về nhà / dự án). */
export const CLASS_WIDE_SESSION = "__class_wide__";

/**
 * Lớp của khoá đang chọn mà giảng viên giao bài được: backend báo `can_manage` (vắng = không có quyền), bỏ dòng dạy thay
 * tối giản chưa mở cửa sổ truy cập (`access_opens_at`) vì lớp đó còn 404 với người gọi.
 */
export function manageableClassesForCourse<T extends Pick<Class, "course_id" | "can_manage" | "access_opens_at">>(
  classes: T[],
  courseId: string
): T[] {
  if (!courseId) return [];
  return classes.filter((c) => c.course_id === courseId && c.can_manage === true && !c.access_opens_at);
}

/** Chỉ các buổi thuộc lớp đang chọn; chưa chọn lớp thì không có buổi nào để giao nhầm. */
export function sessionsOfClass<T extends { class_id?: string | null }>(sessions: T[], classId: string): T[] {
  if (!classId) return [];
  return sessions.filter((s) => s.class_id === classId);
}
