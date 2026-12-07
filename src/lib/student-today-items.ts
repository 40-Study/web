import { addDays, format } from "date-fns";
import { classifyAssignment, effectiveEndTime, isPastDue } from "@/lib/assignment-status";
import type { ClassSessionRoom } from "@/lib/class-session-room";
import { hasSubmitted } from "@/lib/assignment-submission";
import { liveSessionToEvent, timetableEntriesToEvents, toVnWallClock } from "@/lib/teacher-schedule-events";
import type { Assignment } from "@/services/livestream-classroom.service";
import type { LiveSession } from "@/services/live-session.service";
import type { TimetableEntry, TimetableOccurrence } from "@/types/class-schedule";

/**
 * Dữ liệu khối "Hôm nay" của học viên (trang chủ, lịch học): buổi lớp, buổi live và bài tập hạn trong ngày, sắp theo
 * giờ. Hàm thuần, nhận `now` là "giờ tường" VN (`toVnWallClock`) để test ghim được đồng hồ.
 */
export type StudentTodayItem =
  | {
      kind: "class";
      id: string;
      start: Date;
      end: Date;
      title: string;
      detail?: string;
      /** Có khi là buổi học cụ thể (điểm danh được); mục trải từ lịch lặp tuần thì vắng. */
      sessionId?: string;
      sessionStatus?: string;
      /** Phòng live của buổi (backend tự tạo từ T-15); vắng khi chưa có. */
      room?: ClassSessionRoom;
    }
  | { kind: "live"; id: string; start: Date; end: Date; title: string; detail?: string; liveStatus: LiveSession["status"] }
  | { kind: "assignment"; id: string; start: Date; end: Date; title: string; detail?: string; overdue: boolean };

/** `timetableEntriesToEvents` đặt id buổi học cụ thể là `class-session-<session_id>`. */
const CLASS_SESSION_PREFIX = "class-session-";

const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Buổi lớp hôm nay (gồm cả buổi đã qua trong ngày), từ thời khoá biểu đã tải cho khoảng chứa hôm nay. */
export function todayClassItems(
  entries: TimetableEntry[],
  cancelled: TimetableOccurrence[],
  now: Date,
): Extract<StudentTodayItem, { kind: "class" }>[] {
  const today = dayKey(now);
  const statusBySession = new Map(entries.filter((e) => e.session_id).map((e) => [e.session_id as string, e.status]));
  return timetableEntriesToEvents(entries, { range: { from: today, to: today }, cancelled, audience: "student" })
    .filter((ev) => dayKey(new Date(ev.startTime)) === today)
    .map((ev) => {
      const sessionId = ev.id.startsWith(CLASS_SESSION_PREFIX) ? ev.id.slice(CLASS_SESSION_PREFIX.length) : undefined;
      return {
        kind: "class" as const,
        id: ev.id,
        start: new Date(ev.startTime),
        end: new Date(ev.endTime),
        title: ev.title,
        // Phòng của lớp và ghi chú của buổi (vd "Địa điểm: Phòng A101" của buổi bù).
        detail: [ev.location, ev.description].filter(Boolean).join(" · ") || undefined,
        sessionId,
        sessionStatus: sessionId ? statusBySession.get(sessionId) : undefined,
        room: ev.room,
      };
    });
}

/** Cùng tham số cho trang Lịch học và khối "Hôm nay" để dùng chung cache danh sách buổi live. */
export const STUDENT_LIVE_PARAMS = { page_size: 100 } as const;

/** Số ngày widget "Buổi sắp tới" nhìn tới, tính từ hôm nay (buổi tối nay chưa kết thúc cũng là buổi sắp tới). */
export const UPCOMING_DAYS = 7;

/** Khoảng YYYY-MM-DD từ hôm nay tới hôm nay + `UPCOMING_DAYS`: một request phục vụ cả "Hôm nay" lẫn "Buổi sắp tới". */
export function upcomingRange(now: Date): { from: string; to: string } {
  return { from: dayKey(now), to: dayKey(addDays(now, UPCOMING_DAYS)) };
}

/** Buổi lớp chưa kết thúc từ bây giờ tới hết `UPCOMING_DAYS` ngày (gồm buổi tối nay), bỏ buổi đã xong, sắp theo giờ. */
export function upcomingClassItems(
  entries: TimetableEntry[],
  cancelled: TimetableOccurrence[],
  now: Date,
): Extract<StudentTodayItem, { kind: "class" }>[] {
  const from = dayKey(now);
  const to = dayKey(addDays(now, UPCOMING_DAYS));
  return timetableEntriesToEvents(entries, { range: { from, to }, cancelled, audience: "student" })
    .filter((ev) => ev.status !== "completed" && new Date(ev.endTime).getTime() > now.getTime())
    .filter((ev) => {
      const key = dayKey(new Date(ev.startTime));
      return key >= from && key <= to;
    })
    .map((ev) => ({
      kind: "class" as const,
      id: ev.id,
      start: new Date(ev.startTime),
      end: new Date(ev.endTime),
      title: ev.title,
      detail: ev.location,
    }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Buổi live hôm nay chưa bị huỷ. */
export function todayLiveItems(
  sessions: LiveSession[],
  now: Date,
  /** Phòng đã gắn vào một buổi lớp (`classRoomIds`): buổi lớp đã có nút "Vào phòng", không thêm dòng live thứ hai. */
  attachedRoomIds: ReadonlySet<string> = new Set(),
): Extract<StudentTodayItem, { kind: "live" }>[] {
  const today = dayKey(now);
  return sessions
    .filter((s) => s.status !== "cancelled" && !attachedRoomIds.has(s.id))
    .map((s) => ({ s, ev: liveSessionToEvent(s) }))
    .filter(({ ev }) => dayKey(new Date(ev.startTime)) === today)
    .map(({ s, ev }) => ({
      kind: "live" as const,
      id: `live-${s.id}`,
      start: new Date(ev.startTime),
      end: new Date(ev.endTime),
      title: s.title,
      // Tên lớp như dòng buổi học cùng khối (tiêu đề live như "test" không cho biết của lớp nào), kèm phòng nếu có.
      detail: [s.class_name?.trim(), s.location?.trim()].filter(Boolean).join(" · ") || undefined,
      liveStatus: s.status,
    }));
}

/**
 * Hạn nộp CỦA HỌC VIÊN (ms): hạn riêng đã được duyệt gia hạn (`effective_end_time`), không có thì `end_time`. `null` khi vắng
 * hay không đọc được: không để một mốc hỏng làm sập khối.
 */
export function dueTime(a: Pick<Assignment, "end_time" | "effective_end_time">): number | null {
  const end = effectiveEndTime(a);
  if (!end) return null;
  const t = Date.parse(end);
  return Number.isNaN(t) ? null : t;
}

/** Bài còn phải làm: đang mở (kể cả quá hạn còn nộp muộn), chưa nộp; sắp theo hạn, bài không có hạn xếp cuối. */
export function dueAssignments(assignments: Assignment[], now: Date): Assignment[] {
  return assignments
    .filter((a) => classifyAssignment(a, now) === "active" && !hasSubmitted(a))
    .sort((a, b) => {
      const da = dueTime(a) ?? Infinity;
      const db = dueTime(b) ?? Infinity;
      return da === db ? 0 : da - db;
    });
}

/**
 * Bài cần làm có hạn trong hôm nay hoặc đã quá hạn (còn nộp muộn), cho khối "Hôm nay". `realNow` là thời điểm thật
 * (so hạn ISO), `vnNow` là giờ tường VN (xếp vào ngày).
 */
export function todayAssignmentItems(
  assignments: Assignment[],
  realNow: Date,
  vnNow: Date,
): Extract<StudentTodayItem, { kind: "assignment" }>[] {
  const today = dayKey(vnNow);
  return dueAssignments(assignments, realNow).flatMap((a) => {
    const t = dueTime(a);
    if (t === null) return [];
    const due = toVnWallClock(new Date(t));
    const overdue = isPastDue(a, realNow);
    if (!overdue && dayKey(due) !== today) return [];
    return [{ kind: "assignment" as const, id: `assignment-${a.id}`, start: due, end: due, title: a.title, overdue }];
  });
}

/**
 * Ghép và sắp theo giờ: buổi học và bài đến hạn hôm nay trước, bài quá hạn (còn nộp muộn) xuống cuối để không che buổi
 * học trong khối có giới hạn số dòng.
 */
export function buildStudentTodayItems(parts: {
  classes: StudentTodayItem[];
  lives: StudentTodayItem[];
  assignments: StudentTodayItem[];
}): StudentTodayItem[] {
  const rank = (i: StudentTodayItem) => (i.kind === "assignment" && i.overdue ? 1 : 0);
  return [...parts.classes, ...parts.lives, ...parts.assignments].sort(
    (a, b) => rank(a) - rank(b) || a.start.getTime() - b.start.getTime(),
  );
}
