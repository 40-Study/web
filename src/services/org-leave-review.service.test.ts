import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("./business-request", () => ({ businessRequest: request }));

// eslint-disable-next-line import/first
import { orgLeaveReviewService } from "./org-leave-review.service";

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ items: [] });
});

describe("orgLeaveReviewService", () => {
  it("danh sách luôn gắn organization_id, bỏ bộ lọc rỗng", async () => {
    await orgLeaveReviewService.list("org-1", { status: "", teacher_id: "", from: "2026-12-01", to: "", page: 2, page_size: 20 });
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/leave-requests",
      params: { organization_id: "org-1", from: "2026-12-01", page: 2, page_size: 20 },
    });
  });

  it("duyệt chỉ gửi người dạy thay / ghi chú khi có; từ chối gửi lý do đã trim", async () => {
    await orgLeaveReviewService.approve("l1", { substitute_teacher_id: undefined, note: "  " });
    expect(request).toHaveBeenLastCalledWith({ method: "POST", url: "/leave-requests/l1/approve", data: {} });
    await orgLeaveReviewService.approve("l1", { substitute_teacher_id: "t2", note: " Đã báo lớp " });
    expect(request).toHaveBeenLastCalledWith({
      method: "POST",
      url: "/leave-requests/l1/approve",
      data: { substitute_teacher_id: "t2", note: "Đã báo lớp" },
    });
    await orgLeaveReviewService.reject("l1", " Thiếu người ");
    expect(request).toHaveBeenLastCalledWith({ method: "POST", url: "/leave-requests/l1/reject", data: { note: "Thiếu người" } });
  });

  it("ứng viên dạy thay theo từ khoá", async () => {
    request.mockResolvedValue({ items: [{ id: "t2", user_name: "b", busy: false }] });
    await expect(orgLeaveReviewService.substituteCandidates("l1", " lan ")).resolves.toHaveLength(1);
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/leave-requests/l1/substitute-candidates",
      params: { keyword: "lan" },
    });
  });
});
