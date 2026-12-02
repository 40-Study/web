import { isVnSessionUpcoming } from "@/lib/vn-datetime";
import type { ClassSession } from "@/services/session.service";

export const ATTENDANCE_VIEW_ONLY_NOTE = "Bạn chỉ có quyền xem điểm danh buổi này";
export const ATTENDANCE_NOT_STARTED_NOTE = "Chưa tới giờ bắt đầu buổi học";
export const ATTENDANCE_CANCELLED_NOTE = "Buổi học đã huỷ nên không điểm danh được";

export type AttendanceAccess =
  | { canMark: true; reason: null; note: null }
  | { canMark: false; reason: "view-only" | "not-started" | "cancelled"; note: string };

/**
 * Người đang xem có ghi được điểm danh buổi này không. Backend chỉ chặn ghi trước GIỜ BẮT ĐẦU (422 ERR_SESSION_NOT_STARTED)
 * chứ `viewer.can_mark_attendance` vẫn true trong lúc đó, nên "chưa tới giờ" được suy từ ngày và giờ bắt đầu theo giờ VN.
 * - Không có `viewer` (backend cũ): giữ cách cũ, coi như ghi được và để backend từ chối nếu không.
 * - Buổi đã huỷ: khoá với lý do "cancelled", không bao giờ nói "chưa tới giờ" (buổi huỷ không bao giờ diễn ra).
 * - Chỉ có quyền xem (trợ giảng, người tạo lớp, chủ khoá): "view-only", ưu tiên hơn "chưa tới giờ" vì dù tới giờ họ vẫn không ghi được.
 */
export function sessionAttendanceAccess(
  session: Pick<ClassSession, "date" | "start_time" | "viewer" | "status"> | undefined,
  now: Date = new Date()
): AttendanceAccess {
  if (!session) return { canMark: true, reason: null, note: null };
  if (session.viewer && !session.viewer.can_mark_attendance) {
    return { canMark: false, reason: "view-only", note: ATTENDANCE_VIEW_ONLY_NOTE };
  }
  if (session.status === "cancelled") {
    return { canMark: false, reason: "cancelled", note: ATTENDANCE_CANCELLED_NOTE };
  }
  if (isVnSessionUpcoming(session.date, session.start_time, now)) {
    return { canMark: false, reason: "not-started", note: ATTENDANCE_NOT_STARTED_NOTE };
  }
  return { canMark: true, reason: null, note: null };
}
