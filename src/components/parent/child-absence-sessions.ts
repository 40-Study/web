/**
 * Buổi học để phụ huynh chọn khi xin phép vắng. Không có API riêng: ghép từ hai API lịch của con đã có:
 * - `GET /parent/children/:id/schedule` → `upcoming_sessions[]` (`id` là id buổi `class_sessions`, tối đa 20, sắp theo ngày giờ);
 * - `GET /parent/children/:id/timetable` → `entries[]` của tuần này, có `session_id` (để chọn cả buổi vừa diễn ra trong tuần).
 * Buổi đã huỷ bị bỏ (backend từ chối 409 ERR_SESSION_CANCELLED). Ngày/giờ là giờ Việt Nam, không qua `new Date(date)`.
 * Học sinh tự xin phép dùng cùng hàm với `GET /me/timetable` (khoảng ngày) làm nguồn `timetable`.
 * Chỉ xin được TRƯỚC giờ bắt đầu buổi (backend 422 ERR_SESSION_ALREADY_STARTED): form chỉ hiện buổi `!isPast`
 * (`requestableAbsenceSessions`).
 */

import type { ChildUpcomingSession, TimetableEntry } from "@/services/parent-dashboard.service";
import { formatVnDateOnly, hasVnSessionStarted } from "@/lib/vn-datetime";

export interface AbsenceSessionOption {
  id: string;
  classId: string;
  className: string;
  /** YYYY-MM-DD */
  date: string;
  startTime: string;
  endTime: string;
  sessionNumber?: number;
  isPast: boolean;
}

const dayPart = (value: string | undefined) => (value ?? "").slice(0, 10);
const hhmm = (value: string | undefined) => (value ?? "").slice(0, 5);

type TimetableSource = Pick<TimetableEntry, "session_id" | "class_id" | "class_name" | "date" | "start_time" | "end_time" | "status">;

export function buildAbsenceSessionOptions(
  upcoming: ChildUpcomingSession[] | undefined,
  timetable: TimetableSource[] | undefined,
  now: Date = new Date()
): AbsenceSessionOption[] {
  const byId = new Map<string, AbsenceSessionOption>();
  for (const s of upcoming ?? []) {
    byId.set(s.id, {
      id: s.id,
      classId: s.class_id,
      className: s.class_name,
      date: dayPart(s.date),
      startTime: hhmm(s.start_time),
      endTime: hhmm(s.end_time),
      sessionNumber: s.session_number,
      isPast: false,
    });
  }
  for (const e of timetable ?? []) {
    if (!e.session_id || !e.date || e.status === "cancelled" || byId.has(e.session_id)) continue;
    byId.set(e.session_id, {
      id: e.session_id,
      classId: e.class_id,
      className: e.class_name,
      date: dayPart(e.date),
      startTime: hhmm(e.start_time),
      endTime: hhmm(e.end_time),
      isPast: false,
    });
  }
  return [...byId.values()]
    .map((o) => ({ ...o, isPast: hasVnSessionStarted(o.date, o.startTime, now) }))
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
}

export function absenceSessionLabel(o: AbsenceSessionOption): string {
  const parts = [
    `${formatVnDateOnly(o.date)} · ${o.startTime}–${o.endTime}`,
    o.className,
    o.sessionNumber ? `Buổi ${o.sessionNumber}` : null,
    o.isPast ? "đã diễn ra" : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

/** Buổi còn xin phép được: chưa tới giờ bắt đầu (giờ VN). */
export function requestableAbsenceSessions(
  upcoming: ChildUpcomingSession[] | undefined,
  timetable: TimetableSource[] | undefined,
  now: Date = new Date()
): AbsenceSessionOption[] {
  return buildAbsenceSessionOptions(upcoming, timetable, now).filter((o) => !o.isPast);
}
