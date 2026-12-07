import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("./business-request", () => ({ businessRequest: request }));

// eslint-disable-next-line import/first
import { teacherLeaveRequestService } from "./teacher-leave-request.service";

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ items: [] });
});

describe("teacherLeaveRequestService", () => {
  it("gửi đơn: lý do đã trim, chỉ gửi người dạy thay khi có", async () => {
    await teacherLeaveRequestService.create({ session_id: "s1", reason: "  Việc gia đình  ", substitute_teacher_id: "" });
    expect(request).toHaveBeenLastCalledWith({
      method: "POST",
      url: "/me/leave-requests",
      data: { session_id: "s1", reason: "Việc gia đình" },
    });
    await teacherLeaveRequestService.create({ session_id: "s1", reason: "Ốm", substitute_teacher_id: "t2" });
    expect(request).toHaveBeenLastCalledWith({
      method: "POST",
      url: "/me/leave-requests",
      data: { session_id: "s1", reason: "Ốm", substitute_teacher_id: "t2" },
    });
  });

  it("danh sách: bỏ bộ lọc rỗng", async () => {
    await teacherLeaveRequestService.list({ status: "", page: 2, page_size: 20 });
    expect(request).toHaveBeenLastCalledWith({ method: "GET", url: "/me/leave-requests", params: { page: 2, page_size: 20 } });
    await teacherLeaveRequestService.list({ status: "pending" });
    expect(request).toHaveBeenLastCalledWith({ method: "GET", url: "/me/leave-requests", params: { status: "pending" } });
  });

  it("rút đơn gọi POST /me/leave-requests/:id/cancel", async () => {
    await teacherLeaveRequestService.cancel("l1");
    expect(request).toHaveBeenLastCalledWith({ method: "POST", url: "/me/leave-requests/l1/cancel" });
  });
});
