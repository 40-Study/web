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

describe("điểm danh trùng (409 ATTENDANCE_ALREADY_RECORDED)", () => {
  const vi = "Học viên này đã được điểm danh ở buổi học này. Hãy sửa bản điểm danh đã có thay vì tạo mới.";

  it("dịch theo mã dù `error` của backend là câu tiếng Anh kèm id", () => {
    const err = new ApiError(409, "ATTENDANCE_ALREADY_RECORDED", "attendance already recorded for student 6f1c2d3e-0000-4000-8000-000000000001");
    expect(getErrorMessage(err)).toBe(vi);
  });

  it("không lẫn với 409 CLASS_ARCHIVED", () => {
    expect(getErrorMessage(new ApiError(409, "CLASS_ARCHIVED", "class is archived"))).toBe(
      "Lớp đã lưu trữ nên chỉ xem được. Hãy mở lại lớp để chỉnh sửa."
    );
  });
});

describe("mã chung theo status của backend", () => {
  it("ERR_UPGRADE_REQUIRED/ERR_METHOD_NOT_ALLOWED không có câu backend -> câu theo mã, không phải câu lỗi chung", () => {
    expect(getErrorMessage(new ApiError(426, "ERR_UPGRADE_REQUIRED", "Upgrade Required"))).toBe(
      "Địa chỉ này chỉ nhận kết nối thời gian thực (WebSocket)."
    );
    expect(getErrorMessage(new ApiError(405, "ERR_METHOD_NOT_ALLOWED", ""))).toBe("Thao tác này không được hỗ trợ.");
  });

  it("câu tiếng Việt cụ thể của backend vẫn được ưu tiên hơn câu theo mã", () => {
    expect(getErrorMessage(new ApiError(426, "ERR_UPGRADE_REQUIRED", "Hãy mở lại phòng học."))).toBe("Hãy mở lại phòng học.");
  });
});
