import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { describeLeaveSubmitResult, describeMyLeaveError, myLeaveOutcome, myLeaveStatusLabel } from "./my-leave-labels";

describe("myLeaveOutcome", () => {
  it("chờ duyệt / đã rút: chưa có kết quả", () => {
    expect(myLeaveOutcome({ status: "pending" })).toBeNull();
    expect(myLeaveOutcome({ status: "cancelled" })).toBeNull();
  });

  it("đã duyệt, đã giao người dạy thay: nêu tên người dạy thay", () => {
    expect(
      myLeaveOutcome({ status: "approved", session_outcome: "substitute_assigned", substitute_teacher_id: "t2", substitute_teacher_name: "Trần B" })
    ).toBe("Đã được duyệt. Người dạy thay: Trần B.");
    expect(myLeaveOutcome({ status: "approved", session_outcome: "substitute_assigned", substitute_teacher_id: "t2" })).toBe(
      "Đã được duyệt. Đã có người dạy thay buổi này."
    );
  });

  it("đã duyệt, buổi đã huỷ: nói buổi huỷ và bài dồn; có ngày buổi bù thì nêu", () => {
    expect(myLeaveOutcome({ status: "approved", session_outcome: "session_cancelled" })).toBe(
      "Đã được duyệt. Buổi học đã huỷ, bài được dồn sang buổi sau."
    );
    expect(myLeaveOutcome({ status: "approved", session_outcome: "session_cancelled", makeup_session_date: "2026-12-30" })).toBe(
      "Đã được duyệt. Buổi học đã huỷ, bài được dồn sang buổi sau. Buổi bù: 30/12/2026."
    );
  });

  it("đã duyệt, buổi không đổi (trợ giảng nghỉ): buổi vẫn diễn ra, không hứa tổ chức sắp xếp", () => {
    const text = myLeaveOutcome({ status: "approved", session_outcome: "session_unchanged" });
    expect(text).toBe("Đã được duyệt. Buổi vẫn diễn ra với giảng viên chính.");
    expect(text).not.toContain("Tổ chức");
  });

  it("đã duyệt nhưng backend chưa trả kết quả với buổi: chỉ nói điều chắc chắn", () => {
    expect(myLeaveOutcome({ status: "approved" })).toBe("Đã được duyệt.");
    expect(myLeaveOutcome({ status: "approved", substitute_teacher_name: "Trần B" })).toBe("Đã được duyệt. Người dạy thay: Trần B.");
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
