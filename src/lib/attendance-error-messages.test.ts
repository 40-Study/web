import { describe, expect, it } from "vitest";
import { ApiError, ForbiddenError, ValidationError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";

describe("ForbiddenError code", () => {
  it("mang mã ổn định của backend, mặc định vẫn là FORBIDDEN", () => {
    expect(new ForbiddenError("x", "ATTENDANCE_WRITE_FORBIDDEN").code).toBe("ATTENDANCE_WRITE_FORBIDDEN");
    expect(new ForbiddenError("x").code).toBe("FORBIDDEN");
    expect(new ForbiddenError("x", undefined).code).toBe("FORBIDDEN");
  });
});

describe("lỗi điểm danh theo quyền", () => {
  it("403 ATTENDANCE_WRITE_FORBIDDEN -> chỉ có quyền xem, kể cả khi backend trả tiếng Anh", () => {
    const err = new ForbiddenError("forbidden: read-only access", "ATTENDANCE_WRITE_FORBIDDEN");
    expect(getErrorMessage(err)).toBe("Bạn chỉ có quyền xem điểm danh buổi này.");
  });

  it("403 ATTENDANCE_READ_FORBIDDEN -> không có quyền xem điểm danh", () => {
    const err = new ForbiddenError("forbidden", "ATTENDANCE_READ_FORBIDDEN");
    expect(getErrorMessage(err)).toBe("Bạn không có quyền xem điểm danh của buổi học này.");
  });

  it("403 không có mã điểm danh -> câu quyền chung", () => {
    expect(getErrorMessage(new ForbiddenError("Insufficient permissions"))).toBe("Bạn không có quyền thực hiện thao tác này");
  });

  it("422 ERR_SESSION_NOT_STARTED -> chưa tới giờ bắt đầu", () => {
    const err = new ValidationError({}, { code: "ERR_SESSION_NOT_STARTED", message: "session has not started", payload: {} });
    expect(getErrorMessage(err)).toBe("Chưa tới giờ bắt đầu buổi học nên chưa thể điểm danh.");
    expect(getErrorMessage(new ApiError(422, "ERR_SESSION_NOT_STARTED", "x"))).toContain("Chưa tới giờ bắt đầu buổi học");
  });
});
