import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { describeScheduleError } from "./class-schedule-errors";

describe("describeScheduleError", () => {
  it("409 trùng giờ: câu tiếng Việt kèm chi tiết backend", () => {
    const err = new ApiError(409, "UNKNOWN", "buổi học trùng giờ với một buổi khác của lớp này hoặc của giảng viên lớp");
    const text = describeScheduleError(err, "session");
    expect(text).toMatch(/^Trùng lịch:/);
    expect(text).toContain("trùng giờ với một buổi khác");
  });

  it("409 với message tiếng Anh: câu trùng lịch tiếng Việt, không lộ tiếng Anh", () => {
    const text = describeScheduleError(new ApiError(409, "UNKNOWN", "conflict"), "schedule");
    expect(text).toMatch(/trùng/);
    expect(text).not.toContain("conflict");
  });

  it("409 khi sinh buổi: nói rõ không có buổi mới", () => {
    expect(describeScheduleError(new ApiError(409, "UNKNOWN", "buổi học trùng giờ"), "generate")).toMatch(/Không có buổi mới/);
  });

  it("409 CLASS_ARCHIVED không bị nhầm thành trùng lịch", () => {
    const err = new ApiError(409, "CLASS_ARCHIVED", "Lớp đã lưu trữ nên không thể chỉnh sửa");
    expect(describeScheduleError(err, "session")).toBe("Lớp đã lưu trữ nên không thể chỉnh sửa");
  });

  it("400 tiếng Anh của backend được dịch thành hướng dẫn", () => {
    expect(describeScheduleError(new ApiError(400, "UNKNOWN", "no recurring schedules found for this class"), "generate")).toMatch(/thêm lịch học/);
    expect(describeScheduleError(new ApiError(400, "UNKNOWN", "date range for generating sessions is too long"), "generate")).toMatch(/1 năm/);
  });

  it("GD1 W1d: lỗi phòng có câu riêng, 409 ERR_ROOM_BUSY không thành câu trùng giờ chung", () => {
    expect(describeScheduleError(new ApiError(409, "ERR_ROOM_BUSY", "room busy"), "schedule")).toMatch(/Phòng đã có buổi học của lớp khác/);
    expect(describeScheduleError(new ApiError(400, "ERR_ROOM_INVALID", "invalid"), "session")).toMatch(/Phòng đã chọn không dùng được/);
    expect(describeScheduleError(new ApiError(400, "ERR_ROOM_ORG_CLASS_ONLY", "x"), "session")).toBe("Chỉ lớp của tổ chức mới gắn được phòng học.");
  });

  it("lỗi khác đi qua bảng chung, không in tiếng Anh", () => {
    expect(describeScheduleError(new ApiError(403, "ERR_FORBIDDEN", "forbidden"))).toBe("Bạn không có quyền thực hiện thao tác này");
  });

  it("409 SCHEDULE_CHANGE_CONFLICT: giữ nguyên câu backend kèm ngày trùng, không bọc thêm", () => {
    const message = "Không thể đổi lịch vì các buổi ngày 16/12/2026 sẽ trùng giờ với một buổi khác của lớp này. Chưa có buổi nào bị thay đổi.";
    const err = new ApiError(409, "SCHEDULE_CHANGE_CONFLICT", "conflict");
    err.serverMessage = message;
    expect(describeScheduleError(err, "schedule")).toBe(message);
  });

  it("409 SCHEDULE_TEACHER_OVERLAP: nêu lớp và giờ trùng của backend", () => {
    const message = "Lịch trùng giờ với lịch tuần của lớp khác mà giảng viên cũng dạy: Lớp A (Thứ ba 18:30-19:30). Hãy chọn giờ khác.";
    expect(describeScheduleError(new ApiError(409, "SCHEDULE_TEACHER_OVERLAP", message), "schedule")).toBe(message);
  });

  it("409 SCHEDULE_CHANGE_CONFLICT không có câu tiếng Việt: dựng từ conflict_dates", () => {
    const err = new ApiError(409, "SCHEDULE_CHANGE_CONFLICT", "conflict", undefined, { conflict_dates: ["2026-12-16", "2026-12-23"] });
    expect(describeScheduleError(err, "schedule")).toContain("16/12/2026, 23/12/2026");
  });
});
