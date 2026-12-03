/**
 * Nguồn dữ liệu cho hộp "Đính kèm" của trợ lý AI: chỉ dùng các API danh sách sẵn có của chính người dùng (khoá của
 * tôi, bài học trong khoá, buổi học gần đây, con đã liên kết, lớp đang phụ trách). Không có API riêng cho AI.
 */
import { normalizeRole } from "@/lib/routes";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { authService } from "@/services/auth.service";
import { classService } from "@/services/class.service";
import { courseService } from "@/services/course.service";
import { lessonService } from "@/services/lesson.service";
import { liveSessionService } from "@/services/live-session.service";
import { sectionService } from "@/services/section.service";
import type { AiAttachmentItem } from "./ai-attachments";

export type AttachSourceKey = "courses" | "lessons" | "sessions" | "children" | "classes";

/** Một dòng trong danh sách chọn: mục đính kèm + dòng phụ (lớp, chương, thời gian). */
export interface AttachOption extends AiAttachmentItem {
  subtitle?: string;
}

export const ATTACH_SOURCE_LABELS: Record<AttachSourceKey, string> = {
  courses: "Khoá học",
  lessons: "Bài học",
  sessions: "Buổi học",
  children: "Con của tôi",
  classes: "Lớp của tôi",
};

const RECENT_SESSION_LIMIT = 10;

/** Các nhóm đính kèm theo vai trò. Vai trò không có dữ liệu "của tôi" (quản trị, chủ tổ chức) không có nhóm nào. */
export function attachSourcesForRole(role: string | null | undefined): AttachSourceKey[] {
  switch (normalizeRole(role)) {
    case "STUDENT":
      return ["courses", "lessons", "sessions"];
    case "TEACHER":
      return ["courses", "lessons", "sessions", "classes"];
    case "PARENT":
      return ["children"];
    default:
      return [];
  }
}

/** Khoá học của tôi: giáo viên -> khoá đang dạy, còn lại -> khoá đã ghi danh. */
export async function fetchCourseOptions(role: string | null | undefined): Promise<AttachOption[]> {
  const courses =
    normalizeRole(role) === "TEACHER" ? await courseService.getMyCourses() : await courseService.getEnrolledCourses();
  return courses.map((c) => ({ kind: "course", id: c.id, title: c.title }));
}

/** Bài học của một khoá, theo đúng thứ tự chương. Chương lỗi (vd. bị khoá) thì bỏ qua chương đó. */
export async function fetchLessonOptions(courseId: string): Promise<AttachOption[]> {
  const sections = [...(await sectionService.getSections(courseId))].sort(
    (a, b) => a.display_order - b.display_order
  );
  const perSection = await Promise.all(
    sections.map((section) =>
      lessonService
        .getLessons(section.id)
        .then((lessons) =>
          [...lessons]
            .sort((a, b) => a.display_order - b.display_order)
            .map((l): AttachOption => ({ kind: "lesson", id: l.id, title: l.title, subtitle: section.title }))
        )
        .catch((): AttachOption[] => [])
    )
  );
  return perSection.flat();
}

/** Buổi học trực tuyến gần đây (đang diễn ra hoặc đã kết thúc) trong phạm vi quyền của người gọi. */
export async function fetchSessionOptions(): Promise<AttachOption[]> {
  const { sessions } = await liveSessionService.list({ status: "live,ended", page_size: RECENT_SESSION_LIMIT });
  return (sessions ?? []).map((s) => {
    const startedAt = s.started_at ?? s.scheduled_at;
    const when = startedAt ? formatVnDateTime(startedAt) : "";
    return {
      kind: "session",
      id: s.id,
      title: s.title,
      subtitle: [s.class_name, when].filter(Boolean).join(" · ") || undefined,
    };
  });
}

export async function fetchChildOptions(): Promise<AttachOption[]> {
  const { children } = await authService.getChildren();
  return (children ?? []).map((c) => ({ kind: "child", id: c.id, title: c.full_name || c.username }));
}

export async function fetchClassOptions(): Promise<AttachOption[]> {
  const classes = await classService.listMine();
  return classes.map((c) => ({ kind: "class", id: c.id, title: c.name }));
}
