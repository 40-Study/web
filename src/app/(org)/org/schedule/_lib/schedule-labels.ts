/** Nhãn của lịch tổng (GD1 W1d). */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import { shortSessionRef } from "@/lib/org-rooms";
import type { OrgScheduleEntry, OrgScheduleRoom, OrgScheduleTeacher } from "@/services/org-branch.service";
import { shortDay } from "./schedule-range";

export const ymdOf = (date: string) => date.slice(0, 10);
const hm = (time: string) => time.slice(0, 5);

export function timeRange(entry: Pick<OrgScheduleEntry, "start_time" | "end_time">): string {
  return `${hm(entry.start_time)}–${hm(entry.end_time)}`;
}

export function roomText(room: OrgScheduleRoom | null): string {
  if (!room) return "Chưa gắn phòng";
  const name = room.branch_name ? `${room.branch_name} · ${room.name}` : room.name;
  const notes = [room.source === "class" ? "phòng của lớp" : null, room.deleted ? "phòng đã xoá" : null].filter(Boolean);
  return notes.length > 0 ? `${name} (${notes.join(", ")})` : name;
}

const TEACHER_ROLE: Record<string, string> = { assistant: "trợ giảng", substitute: "dạy thay" };

export function teacherText(t: OrgScheduleTeacher): string {
  const role = TEACHER_ROLE[t.role];
  const name = t.name || "Giảng viên";
  if (t.absent) return `${name} (đã duyệt nghỉ)`;
  return role ? `${name} (${role})` : name;
}

export const SESSION_STATUS_LABEL: Record<string, string> = {
  in_progress: "Đang diễn ra",
  completed: "Đã kết thúc",
};

/** "Toán 6A · Buổi 3 · 07/12 08:00–09:30" */
export function sessionRefText(entry: OrgScheduleEntry): string {
  return `${entry.class_name || "Lớp không tên"} · Buổi ${entry.session_number} · ${shortDay(ymdOf(entry.date))} ${timeRange(entry)}`;
}

/** Buổi ngoài danh sách đang xem (bị bộ lọc ẩn): chỉ có mã. */
export function unknownSessionText(id: string): string {
  return `buổi khác ngoài bộ lọc (mã ${shortSessionRef(id)})`;
}

export function hasRoomConflict(entry: OrgScheduleEntry): boolean {
  return entry.conflicts.room.length > 0;
}

export function hasTeacherConflict(entry: OrgScheduleEntry): boolean {
  return entry.conflicts.teacher.some((t) => t.session_ids.length > 0 || t.other_org_session_ids.length > 0);
}

const SCHEDULE_ERROR_MESSAGES: Record<string, string> = {
  ERR_SCHEDULE_RANGE_INVALID: "Khoảng ngày không hợp lệ (tối đa 62 ngày, Từ ngày không sau Đến ngày).",
  ERR_INVALID_ID: "Bộ lọc không hợp lệ. Hãy bỏ bộ lọc rồi chọn lại.",
  ERR_FORBIDDEN: "Vai trò hiện tại không có quyền xem lịch tổng của tổ chức này.",
};

export function describeScheduleLoadError(error: unknown): string {
  if (error instanceof ApiError && SCHEDULE_ERROR_MESSAGES[error.code]) return SCHEDULE_ERROR_MESSAGES[error.code];
  return getErrorMessage(error, "Không tải được lịch tổng.");
}
