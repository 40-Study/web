import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { describeLeaveSubmitResult, describeMyLeaveError, myLeaveOutcome, myLeaveStatusLabel } from "./my-leave-labels";

describe("myLeaveOutcome", () => {
  it("chờ duyệt / đã rút: chưa có kết quả", () => {
    expect(myLeaveOutcome({ status: "pending" })).toBeNull();
    expect(myLeaveOutcome({ status: "cancelled" })).toBeNull();
  });

  it("đã duyệt có người dạy thay: nêu tên người dạy thay", () => {
    expect(myLeaveOutcome({ status: "approved", substitute_teacher_id: "t2", substitute_teacher_name: "Trần B" })).toBe(
      "Đã được duyệt. Trần B sẽ dạy thay buổi này."
    );
  });

  it("đã duyệt không người dạy thay: nói rõ chưa có người dạy", () => {
    expect(myLeaveOutcome({ status: "approved" })).toContain("chưa có người dạy thay");
  });

  it("bị từ chối: kèm ghi chú của người duyệt, thiếu ghi chú vẫn có câu", () => {
    expect(myLeaveOutcome({ status: "rejected", review_note: " Thiếu người " })).toBe("Đơn bị từ chối. Lý do: Thiếu người");
    expect(myLeaveOutcome({ status: "rejected" })).toContain("Bạn vẫn phụ trách buổi này");
  });
});

describe("describeLeaveSubmitResult", () => {
  it("đơn còn chờ: lớp tổ chức chờ tổ chức, lớp cá nhân chờ chủ lớp", () => {
    expect(describeLeaveSubmitResult({ status: "pending" }, false)).toContain("chờ tổ chức duyệt");
    expect(describeLeaveSubmitResult({ status: "pending" }, true)).toContain("chờ chủ lớp duyệt");
  });

  it("lớp cá nhân được duyệt ngay: nói đúng điều đã xảy ra với buổi", () => {
    expect(describeLeaveSubmitResult({ status: "approved", session_outcome: "session_cancelled" }, true)).toContain("Buổi học đã bị huỷ");
    expect(
      describeLeaveSubmitResult({ status: "approved", session_outcome: "substitute_assigned", substitute_teacher_name: "Trần B" }, true)
    ).toContain("Trần B sẽ dạy thay");
    expect(describeLeaveSubmitResult({ status: "approved", session_outcome: "session_unchanged" }, true)).toContain("giữ nguyên");
  });
});

describe("describeMyLeaveError", () => {
  it.each([
    ["ERR_LEAVE_REQUEST_DUPLICATE", 409, "đã có một đơn xin nghỉ còn hiệu lực"],
    ["ERR_LEAVE_REQUEST_NOT_PENDING", 409, "đã được xử lý hoặc đã rút"],
    ["ERR_SESSION_ALREADY_ENDED", 409, "đã kết thúc"],
    ["ERR_INVALID_SUBSTITUTE", 400, "giảng viên khác bạn"],
  ])("mã %s -> câu tiếng Việt riêng", (code, status, expected) => {
    expect(describeMyLeaveError(new ApiError(status, code, "english message"))).toContain(expected);
  });

  it("nhãn trạng thái", () => {
    expect(myLeaveStatusLabel("rejected")).toBe("Bị từ chối");
    expect(myLeaveStatusLabel("lạ")).toBe("lạ");
  });
});
