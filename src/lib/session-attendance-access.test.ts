import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_CANCELLED_NOTE,
  ATTENDANCE_NOT_STARTED_NOTE,
  ATTENDANCE_VIEW_ONLY_NOTE,
  sessionAttendanceAccess,
} from "./session-attendance-access";

// 12:00 giờ VN = 05:00 UTC.
const now = new Date("2026-11-24T05:00:00Z");
const session = (over: Record<string, unknown> = {}) =>
  ({ date: "2026-11-24", start_time: "09:00", viewer: undefined, ...over }) as Parameters<typeof sessionAttendanceAccess>[0];

describe("sessionAttendanceAccess", () => {
  it("không có buổi nào được chọn: không khoá", () => {
    expect(sessionAttendanceAccess(undefined, now).canMark).toBe(true);
  });

  it("không có viewer (backend cũ): ghi được khi buổi đã bắt đầu", () => {
    expect(sessionAttendanceAccess(session(), now)).toEqual({ canMark: true, reason: null, note: null });
  });

  it("can_mark_attendance=false: chỉ xem", () => {
    const a = sessionAttendanceAccess(
      session({ viewer: { teacher_role: "assistant", can_read_attendance: true, can_mark_attendance: false } }),
      now
    );
    expect(a).toEqual({ canMark: false, reason: "view-only", note: ATTENDANCE_VIEW_ONLY_NOTE });
  });

  it("can_mark_attendance=true: ghi được", () => {
    const a = sessionAttendanceAccess(session({ viewer: { can_read_attendance: true, can_mark_attendance: true } }), now);
    expect(a.canMark).toBe(true);
  });

  it("chưa tới giờ bắt đầu (cùng ngày, giờ VN): khoá dù viewer cho ghi", () => {
    const a = sessionAttendanceAccess(
      session({ start_time: "18:00", viewer: { can_read_attendance: true, can_mark_attendance: true } }),
      now
    );
    expect(a).toEqual({ canMark: false, reason: "not-started", note: ATTENDANCE_NOT_STARTED_NOTE });
  });

  it("đúng giờ bắt đầu trở đi: ghi được", () => {
    expect(sessionAttendanceAccess(session({ start_time: "12:00" }), now).canMark).toBe(true);
  });

  it("buổi ngày mai: chưa tới giờ", () => {
    expect(sessionAttendanceAccess(session({ date: "2026-11-25", start_time: "08:00" }), now).reason).toBe("not-started");
  });

  it("chỉ xem được ưu tiên hơn chưa tới giờ", () => {
    const a = sessionAttendanceAccess(
      session({ date: "2099-01-01", viewer: { can_read_attendance: true, can_mark_attendance: false } }),
      now
    );
    expect(a.reason).toBe("view-only");
  });

  it("thiếu giờ bắt đầu: không bịa 'chưa tới giờ', để backend quyết (422)", () => {
    expect(sessionAttendanceAccess(session({ start_time: undefined }), now).canMark).toBe(true);
  });

  it("buổi đã huỷ chưa tới giờ: 'cancelled', không bao giờ 'chưa tới giờ'", () => {
    const a = sessionAttendanceAccess(session({ date: "2099-01-01", start_time: "18:00", status: "cancelled" }), now);
    expect(a).toEqual({ canMark: false, reason: "cancelled", note: ATTENDANCE_CANCELLED_NOTE });
  });

  it("chỉ xem vẫn ưu tiên hơn đã huỷ", () => {
    const a = sessionAttendanceAccess(
      session({ status: "cancelled", viewer: { can_read_attendance: true, can_mark_attendance: false } }),
      now
    );
    expect(a.reason).toBe("view-only");
  });
});
