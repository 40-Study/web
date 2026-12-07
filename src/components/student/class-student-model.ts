/**
 * Mô hình thuần cho trang "Lớp của tôi" (học viên, chỉ đọc). Dựng từ API sẵn có:
 * `GET /me/classes` (mọi lớp của học viên, kể cả lớp không gắn khoá) + khoá đã ghi danh (để hiện khoá/giảng viên), thời khoá biểu `/me/timetable`,
 * `/me/assignments` (có `class_id`), `/livestream` (có `class_id`) và `/me/attendances` (có `class_name`).
 */
import { formatStartsIn, classRoomEntry, type LiveRoomEntry } from "@/lib/live-session-countdown";
import { classifyAssignment } from "@/lib/assignment-status";
import { hasSubmitted } from "@/lib/assignment-submission";
import { dueAssignments, todayClassItems, upcomingClassItems } from "@/lib/student-today-items";
import type { Assignment } from "@/services/livestream-classroom.service";
import type { LiveSession } from "@/services/live-session.service";
import type { MyClassListItem } from "@/services/my-class.service";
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
  /** Khoá đã ghi danh của lớp (tên, slug, giảng viên). Vắng khi lớp không gắn khoá hoặc học viên không còn ghi danh khoá. */
  course?: EnrolledCourse;
  /** Tên khoá theo backend, dùng khi không có `course`; vắng với lớp không gắn khoá. */
  courseTitle?: string;
}

/** Tên khoá để hiển thị: khoá đã ghi danh, không thì tên khoá backend trả; lớp không gắn khoá thì không có. */
export const classCourseTitle = (ref: Pick<StudentClassRef, "course" | "courseTitle">) => ref.course?.title ?? ref.courseTitle;

/** Mọi lớp học viên đang học (kể cả lớp không gắn khoá, nhiều lớp cùng khoá); lớp đang học trước, lớp đã kết thúc sau, trong nhóm theo tên. */
export function buildStudentClassRefs(items: MyClassListItem[], courses: EnrolledCourse[]): StudentClassRef[] {
  const courseById = new Map(courses.map((c) => [String(c.id), c]));
  const refs: StudentClassRef[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.class_id)) continue;
    seen.add(item.class_id);
    const course = item.course_id ? courseById.get(String(item.course_id)) : undefined;
    refs.push({
      classId: item.class_id,
      className: item.class_name?.trim() || course?.title || item.course_title?.trim() || "Lớp học",
      isEnded: item.is_ended,
      partnerLocked: item.partner_locked === true,
      course,
      courseTitle: item.course_title?.trim() || undefined,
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
  // `upcomingClassItems` đã gồm buổi tối nay; ở đây buổi hôm nay lấy từ `today` (kèm phòng/trạng thái) nên chỉ nhận từ ngày mai.
  const tomorrow = new Date(vnNow.getFullYear(), vnNow.getMonth(), vnNow.getDate() + 1).getTime();
  return [...today, ...upcomingClassItems(mine, cancelled, vnNow).filter((s) => s.start.getTime() >= tomorrow)];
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

/**
 * Dòng thời gian của một buổi so với `now` (cùng "giờ tường" VN với `start`/`end`): "Đang diễn ra", đếm ngược trong 24 giờ tới
 * ("Bắt đầu sau 2 giờ 5 phút"), xa hơn là "Chưa tới giờ" (ngày giờ đã có ở dòng lịch riêng).
 */
export function sessionStartLabel(start: Date, end: Date, now: Date): string {
  const t = now.getTime();
  if (t >= end.getTime()) return "Buổi đã kết thúc";
  if (t >= start.getTime()) return "Đang diễn ra";
  const diff = start.getTime() - t;
  return diff <= 24 * 60 * 60_000 ? `Bắt đầu sau ${formatStartsIn(diff)}` : "Chưa tới giờ";
}

/** Lối vào phòng của buổi lớp (cùng quy tắc với trang chủ / lịch: `classRoomEntry`, backend gắn phòng từ T-15). */
export const sessionRoomEntry = (s: Pick<ClassSessionItem, "room" | "start" | "end">, vnNow: Date): LiveRoomEntry =>
  classRoomEntry(s.room, s.start, s.end, vnNow);
