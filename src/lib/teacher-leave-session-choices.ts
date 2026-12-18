import { toTimeOfDay } from "@/lib/class-schedule-validation";
import { vnToday } from "@/lib/class-session-paging";
import { formatVnDateOnly, isVnSessionUpcoming } from "@/lib/vn-datetime";
import type { LeaveSessionTarget } from "@/components/teacher-leave/teacher-leave-request-dialog";
import type { TimetableEntry } from "@/types/class-schedule";

/** Số ngày tới mà trang "Đơn xin nghỉ" cho chọn buổi (backend giới hạn khoảng lịch tối đa 120 ngày). */
export const LEAVE_CHOICE_WINDOW_DAYS = 90;

/** Khoảng [hôm nay, hôm nay + n ngày] theo giờ VN, dạng YYYY-MM-DD, để hỏi `GET /me/timetable`. */
export function leaveChoiceRange(now: Date = new Date()): { from: string; to: string } {
  const from = vnToday(now);
  const end = new Date(`${from}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + LEAVE_CHOICE_WINDOW_DAYS);
  return { from, to: end.toISOString().slice(0, 10) };
}

/**
 * Buổi học cụ thể CHƯA bắt đầu mà giảng viên có thể xin nghỉ, xếp theo giờ tăng dần. Chỉ lấy buổi `scheduled` có
 * `session_id` (lịch lặp tuần chưa thành buổi thì không xin nghỉ được); buổi đã bắt đầu / đã qua bị loại như backend
 * (409 ERR_SESSION_ALREADY_ENDED).
 */
export function upcomingLeaveChoices(entries: TimetableEntry[], now: Date = new Date()): LeaveSessionTarget[] {
  const rows: { sortKey: string; target: LeaveSessionTarget }[] = [];
  for (const e of entries) {
    if (!e.session_id || !e.date || e.status !== "scheduled" || !isVnSessionUpcoming(e.date, e.start_time, now)) continue;
    const day = e.date.slice(0, 10);
    rows.push({
      sortKey: `${day}T${toTimeOfDay(e.start_time)}`,
      target: {
        sessionId: e.session_id,
        classId: e.class_id,
        personalClass: !e.organization_id,
        label: `${e.class_name || "Lớp học"} · ${formatVnDateOnly(day)} · ${toTimeOfDay(e.start_time)}–${toTimeOfDay(e.end_time)}`,
      },
    });
  }
  return rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).map((r) => r.target);
}
