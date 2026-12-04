import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import type { OrgLeaveRequest } from "@/services/org-leave-request.service";
import { OrgLeaveRequestCard } from "./org-leave-request-card";

const REQUEST: OrgLeaveRequest = {
  id: "r1", teacher_id: "t1", teacher_name: "Cô Lan", session_id: "s1", class_id: "c1", class_name: "Toán 10A", session_number: 3,
  session_date: "2027-03-02", start_time: "09:00:00", end_time: "10:00:00", reason: "Việc gia đình", status: "pending",
  substitute_teacher_id: "t3", created_at: "2027-02-28T03:00:00Z",
};
const TEACHERS = [{ id: "t1", user_name: "lan", full_name: "Cô Lan" }, { id: "t2", user_name: "minh", full_name: "Thầy Minh" }, { id: "t3", user_name: "hoa", full_name: "Cô Hoa" }];

beforeEach(() => {
  resetMockApi();
  mockApi.post.mockResolvedValue(envelope({ id: "r1" }));
});

describe("OrgLeaveRequestCard", () => {
  it("hiện buổi, người xin và lý do; người xin nghỉ không có trong danh sách người dạy thay", async () => {
    renderWithQuery(<OrgLeaveRequestCard request={REQUEST} teachers={TEACHERS} />);
    expect(screen.getByText(/Cô Lan · Toán 10A · Buổi 3/)).toBeTruthy();
    expect(screen.getByText("Lý do: Việc gia đình")).toBeTruthy();
    await userEvent.click(screen.getByRole("combobox", { name: "Người dạy thay" }));
    expect(screen.queryByRole("option", { name: "Cô Lan" })).toBeNull();
    expect(screen.getByRole("option", { name: "Thầy Minh" })).toBeTruthy();
  });

  it("duyệt gửi người dạy thay đã chọn và ghi chú tới /leave-requests/:id/approve", async () => {
    renderWithQuery(<OrgLeaveRequestCard request={REQUEST} teachers={TEACHERS} />);
    await userEvent.click(screen.getByRole("combobox", { name: "Người dạy thay" }));
    await userEvent.click(screen.getByRole("option", { name: "Thầy Minh" }));
    await userEvent.type(screen.getByRole("textbox"), "Ok");
    await userEvent.click(screen.getByRole("button", { name: "Duyệt" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith("/leave-requests/r1/approve", { substitute_teacher_id: "t2", note: "Ok" }));
  });

  it("không chọn lại người dạy thay: gửi người giảng viên đã đề xuất", async () => {
    renderWithQuery(<OrgLeaveRequestCard request={REQUEST} teachers={TEACHERS} />);
    await userEvent.click(screen.getByRole("button", { name: "Duyệt" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith("/leave-requests/r1/approve", { substitute_teacher_id: "t3" }));
  });

  it("từ chối bị khoá tới khi có ghi chú, rồi gửi note", async () => {
    renderWithQuery(<OrgLeaveRequestCard request={REQUEST} teachers={TEACHERS} />);
    const reject = screen.getByRole("button", { name: "Từ chối" }) as HTMLButtonElement;
    expect(reject.disabled).toBe(true);
    await userEvent.type(screen.getByRole("textbox"), "Trùng kỳ thi");
    expect(reject.disabled).toBe(false);
    await userEvent.click(reject);
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith("/leave-requests/r1/reject", { note: "Trùng kỳ thi" }));
  });

  it("đơn đã xử lý không có nút duyệt/từ chối, hiện người dạy thay và ghi chú", () => {
    renderWithQuery(<OrgLeaveRequestCard request={{ ...REQUEST, status: "approved", substitute_teacher_name: "Cô Hoa", review_note: "Đã duyệt" }} teachers={TEACHERS} />);
    expect(screen.queryByRole("button", { name: "Duyệt" })).toBeNull();
    expect(screen.getByText("Người dạy thay: Cô Hoa")).toBeTruthy();
    expect(screen.getByText("Ghi chú: Đã duyệt")).toBeTruthy();
  });
});
