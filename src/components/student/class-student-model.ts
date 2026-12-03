/**
 * Mô hình thuần cho trang "Lớp của tôi" (học viên, chỉ đọc). Dựng từ API sẵn có, không gọi thêm backend:
 * khoá đã ghi danh + `GET /courses/:id/my-class` (lớp của học viên trong khoá), thời khoá biểu `/me/timetable`,
 * `/me/assignments` (có `class_id`), `/livestream` (có `class_id`) và `/me/attendances` (có `class_name`).
 */
import { classifyAssignment } from "@/lib/assignment-status";
import { hasSubmitted } from "@/lib/assignment-submission";
import { dueAssignments, todayClassItems, upcomingClassItems } from "@/lib/student-today-items";
import type { Assignment } from "@/services/livestream-classroom.service";
import type { LiveSession } from "@/services/live-session.service";
import type { MyClassResult } from "@/services/my-class.service";
import type { SessionAttendance } from "@/services/session.service";
import type { EnrolledCourse } from "@/types/course";
import type { TimetableEntry, TimetableOccurrence } from "@/types/class-schedule";

export interface StudentClassRef {
  classId: string;
  className: string;
  /** Lớp đã qua ngày kết thúc (vẫn xem lại được bài tập, bản ghi, chuyên cần). */
  isEnded: boolean;
  /** Trung tâm của lớp hết hạn phí sàn: trang lớp hiện thông báo tạm khoá thay cho nội dung. */
  partnerLocked: boolean;
  course: EnrolledCourse;
}

/** Khoá có thể có lớp: theo lớp, hoặc backend cũ chưa trả hình thức học (để `/my-class` trả lời). Khoá tự học thì không. */
export const mayHaveClass = (course: Pick<EnrolledCourse, "deliveryMode">) => course.deliveryMode !== "self_paced";

/** Lớp của học viên, một lớp mỗi khoá; lớp đang học trước, lớp đã kết thúc sau, trong nhóm theo tên. */
export function buildStudentClassRefs(
  courses: EnrolledCourse[],
  myClassByCourse: Record<string, MyClassResult | undefined>,
): StudentClassRef[] {
  const refs: StudentClassRef[] = [];
  const seen = new Set<string>();
  for (const course of courses) {
    const result = myClassByCourse[String(course.id)];
    if (!result?.supported || !result.myClass || seen.has(result.myClass.class_id)) continue;
    seen.add(result.myClass.class_id);
    refs.push({
      classId: result.myClass.class_id,
      className: result.myClass.class_name?.trim() || course.title,
      isEnded: result.myClass.is_ended,
      partnerLocked: result.myClass.partner_locked === true,
      course,
    });
  }
  return refs.sort((a, b) => Number(a.isEnded) - Number(b.isEnded) || a.className.localeCompare(b.className, "vi"));
}

export type ClassSessionItem = ReturnType<typeof upcomingClassItems>[number];

/**
 * Buổi sắp tới của MỘT lớp trong khoảng thời khoá biểu đã tải (hôm nay..+7, cùng khoá cache với trang chủ):
 * buổi hôm nay chưa kết thúc rồi các ngày sau, theo giờ.
 */
export function classUpcomingSessions(
  entries: TimetableEntry[],
  cancelled: TimetableOccurrence[],
  classId: string,
  vnNow: Date,
): ClassSessionItem[] {
  const mine = entries.filter((e) => e.class_id === classId);
  const today = todayClassItems(mine, cancelled, vnNow)
    .filter((s) => s.end.getTime() > vnNow.getTime() && s.sessionStatus !== "completed" && s.sessionStatus !== "cancelled")
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return [...today, ...upcomingClassItems(mine, cancelled, vnNow)];
}

/** Tiêu đề buổi trong trang của chính lớp đó: bỏ tiền tố "Tên lớp: " (đã có ở tiêu đề trang), còn lại chủ đề buổi. */
export function sessionTitleInClass(title: string, className: string): string {
  const prefix = `${className.trim()}: `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

/** Bài của lớp chia theo việc cần làm: còn phải làm (kể cả quá hạn còn nộp muộn), đã nộp, chưa mở, đã đóng. */
export function groupClassAssignments(assignments: Assignment[], classId: string, now: Date) {
  const mine = assignments.filter((a) => a.class_id === classId);
  const todo = dueAssignments(mine, now);
  const todoIds = new Set(todo.map((a) => a.id));
  const rest = mine.filter((a) => !todoIds.has(a.id));
  return {
    todo,
    submitted: rest.filter((a) => hasSubmitted(a)),
    upcoming: rest.filter((a) => !hasSubmitted(a) && classifyAssignment(a, now) === "upcoming" && a.is_published),
    closed: rest.filter((a) => !hasSubmitted(a) && classifyAssignment(a, now) === "ended"),
  };
}

/** Buổi live của lớp: đang diễn ra và sắp tới (theo giờ bắt đầu); buổi đã kết thúc nằm ở danh sách bản ghi. */
export function classActiveLives(sessions: LiveSession[], classId: string): LiveSession[] {
  const at = (s: LiveSession) => Date.parse(s.scheduled_at ?? s.started_at ?? s.created_at) || 0;
  return (sessions ?? [])
    .filter((s) => s.class_id === classId && (s.status === "live" || s.status === "scheduled"))
    .sort((a, b) => Number(b.status === "live") - Number(a.status === "live") || at(a) - at(b));
}

/**
 * Điểm danh của lớp: khớp theo `class_id` khi bản ghi có (hai lớp trùng tên không lẫn nhau). Backend cũ chỉ trả
 * `class_name` thì mới khớp theo tên; bản ghi không có cả hai thì không gán được cho lớp nào.
 */
export function classAttendances(attendances: SessionAttendance[], cls: { classId: string; className: string }): SessionAttendance[] {
  const name = cls.className.trim();
  return attendances.filter((a) => (a.class_id ? a.class_id === cls.classId : a.class_name?.trim() === name));
}
