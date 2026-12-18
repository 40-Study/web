/**
 * /teacher/leave-requests: giảng viên tự xin nghỉ một buổi dạy (POST /me/leave-requests) kèm đề xuất người dạy thay trong số
 * giảng viên khác của lớp, xem trạng thái/kết quả từng đơn, rút đơn chờ duyệt và đọc lỗi nghiệp vụ bằng tiếng Việt.
 */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/services/class.service", () => ({
  classService: {
    listTeachersByClassId: vi.fn().mockResolvedValue([
      { teacher_id: "t-me", role: "primary", name: "Tôi" },
      { teacher_id: "t-2", role: "assistant", name: "Trần Bình" },
    ]),
  },
}));
const timetable = vi.hoisted(() => ({ entries: [] as unknown[] }));
vi.mock("@/hooks/queries/use-class-schedule", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-class-schedule")>()),
  useMyTimetableEntries: (range?: unknown) => ({ data: range ? { entries: timetable.entries, cancelled: [] } : undefined }),
}));

import TeacherLeaveRequestsPage from "./page";
import { renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";

type Req = { url: string; method: string; data?: Record<string, unknown>; params?: Record<string, unknown> };
const ok = (data: unknown) => ({ status: 200, data: { message: "success", data }, headers: {} });
const fail = (status: number, code: string, message: string) => ({ status, data: { code, message }, headers: {} });

const base = {
  id: "l1", teacher_id: "t-me", session_id: "s1", class_id: "c1", class_name: "Toán 9A", session_number: 4,
  session_date: "2026-12-16", start_time: "18:00", end_time: "19:30", reason: "Đi khám bệnh", status: "pending",
  created_at: "2026-12-07T03:00:00Z", updated_at: "2026-12-07T03:00:00Z",
};
let items: unknown[];
let createResult: unknown;
let cancelResult: unknown;

const calls = (url: RegExp, method: string) =>
  api.request.mock.calls.map(([c]) => c as Req).filter((c) => c.method === method && url.test(c.url));

beforeEach(() => {
  api.request.mockReset();
  Object.values(toast).forEach((f) => f.mockReset());
  useAuthStore.setState({ user: { id: "t-me", name: "Tôi" } as never });
  items = [base];
  createResult = ok({ ...base, id: "l2" });
  cancelResult = ok({ ...base, status: "cancelled" });
  timetable.entries = [
    { session_id: "s9", class_id: "c1", class_name: "Toán 9A", day_of_week: 1, date: "2999-01-05", start_time: "18:00", end_time: "19:30", status: "scheduled" },
  ];
  api.request.mockImplementation(async (c: Req) => {
    if (c.method === "POST" && c.url === "/me/leave-requests") return createResult;
    if (c.method === "POST" && c.url.endsWith("/cancel")) return cancelResult;
    return ok({ items, total: items.length, page: 1, page_size: 20 });
  });
});

describe("TeacherLeaveRequestsPage", () => {
  it("liệt kê đơn của mình (mặc định lọc chờ duyệt) kèm buổi, lý do, đề xuất người dạy thay", async () => {
    items = [{ ...base, substitute_teacher_id: "t-2", substitute_teacher_name: "Trần Bình" }];
    renderWithProviders(<TeacherLeaveRequestsPage />);
    expect(await screen.findByText("Toán 9A · Buổi 4")).toBeTruthy();
    expect(screen.getByText("16/12/2026 · 18:00–19:30")).toBeTruthy();
    expect(screen.getByText("Đi khám bệnh")).toBeTruthy();
    expect(screen.getByText("Bạn đề xuất Trần Bình dạy thay.")).toBeTruthy();
    expect(calls(/^\/me\/leave-requests$/, "GET")[0].params).toMatchObject({ status: "pending", page: 1, page_size: 20 });
  });

  it("hiện kết quả: có người dạy thay, buổi đã huỷ (kèm buổi bù), buổi không đổi, từ chối kèm ghi chú; chỉ đơn chờ có nút Rút đơn", async () => {
    items = [
      { ...base, id: "a", status: "approved", session_outcome: "substitute_assigned", substitute_teacher_id: "t-2", substitute_teacher_name: "Trần Bình" },
      { ...base, id: "b", status: "approved", session_outcome: "session_cancelled", makeup_session_date: "2026-12-30" },
      { ...base, id: "d", status: "approved", session_outcome: "session_unchanged" },
      { ...base, id: "c", status: "rejected", review_note: "Thiếu người dạy thay" },
    ];
    renderWithProviders(<TeacherLeaveRequestsPage />);
    const outcomes = (await screen.findAllByTestId("leave-outcome")).map((n) => n.textContent);
    expect(outcomes).toEqual([
      "Đã được duyệt. Người dạy thay: Trần Bình.",
      "Đã được duyệt. Buổi học đã huỷ, bài được dồn sang buổi sau. Buổi bù: 30/12/2026.",
      "Đã được duyệt. Buổi vẫn diễn ra với giảng viên chính.",
      "Đơn bị từ chối. Lý do: Thiếu người dạy thay",
    ]);
    expect(screen.queryByRole("button", { name: "Rút đơn" })).toBeNull();
  });

  it("rút đơn chờ duyệt: xác nhận rồi gọi POST /me/leave-requests/:id/cancel", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeacherLeaveRequestsPage />);
    await user.click(await screen.findByRole("button", { name: "Rút đơn" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Rút đơn" }));
    await waitFor(() => expect(calls(/\/cancel$/, "POST")).toHaveLength(1));
    expect(calls(/\/cancel$/, "POST")[0].url).toBe("/me/leave-requests/l1/cancel");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã rút đơn xin nghỉ."));
  });

  it("rút đơn đã được xử lý (409 ERR_LEAVE_REQUEST_NOT_PENDING): báo tiếng Việt", async () => {
    cancelResult = fail(409, "ERR_LEAVE_REQUEST_NOT_PENDING", "Đơn xin nghỉ này đã được xử lý hoặc đã rút.");
    const user = userEvent.setup();
    renderWithProviders(<TeacherLeaveRequestsPage />);
    await user.click(await screen.findByRole("button", { name: "Rút đơn" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Rút đơn" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(String(toast.error.mock.calls[0][0])).toContain("đã được xử lý hoặc đã rút");
  });

  it("xin nghỉ: chọn buổi sắp tới, nhập lý do, đề xuất người dạy thay (không có chính mình trong danh sách) rồi gửi", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeacherLeaveRequestsPage />);
    await user.click(await screen.findByRole("button", { name: /Xin nghỉ buổi dạy/ }));
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: "Gửi đơn xin nghỉ" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);

    await user.click(within(dialog).getByRole("combobox", { name: "Buổi dạy" }));
    await user.click(await screen.findByRole("option", { name: /Toán 9A · 05\/01\/2999 · 18:00–19:30/ }));
    await user.type(within(dialog).getByRole("textbox"), "  Việc gia đình  ");
    await user.click(within(dialog).getByRole("combobox", { name: "Người dạy thay đề xuất" }));
    expect(screen.queryByRole("option", { name: "Tôi" })).toBeNull();
    await user.click(await screen.findByRole("option", { name: "Trần Bình" }));
    await user.click(within(dialog).getByRole("button", { name: "Gửi đơn xin nghỉ" }));

    await waitFor(() => expect(calls(/^\/me\/leave-requests$/, "POST")).toHaveLength(1));
    expect(calls(/^\/me\/leave-requests$/, "POST")[0].data).toEqual({
      session_id: "s9",
      reason: "Việc gia đình",
      substitute_teacher_id: "t-2",
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  const personalEntry = { session_id: "s9", class_id: "c1", class_name: "Toán 9A", day_of_week: 1, date: "2999-01-05", start_time: "18:00", end_time: "19:30", status: "scheduled" };

  async function openLeaveDialog(user: ReturnType<typeof userEvent.setup>) {
    renderWithProviders(<TeacherLeaveRequestsPage />);
    await user.click(await screen.findByRole("button", { name: /Xin nghỉ buổi dạy/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("combobox", { name: "Buổi dạy" }));
    await user.click(await screen.findByRole("option", { name: /Toán 9A · 05\/01\/2999/ }));
    return dialog;
  }

  it("lớp cá nhân: cảnh báo trước khi gửi rằng đơn được duyệt ngay và buổi sẽ bị huỷ; chọn người dạy thay thì cảnh báo đổi sang giao buổi", async () => {
    timetable.entries = [personalEntry];
    const user = userEvent.setup();
    const dialog = await openLeaveDialog(user);
    const warning = await within(dialog).findByTestId("leave-personal-warning");
    expect(warning.textContent).toContain("được duyệt ngay khi gửi");
    expect(warning.textContent).toContain("buổi này sẽ bị huỷ ngay");
    expect(within(dialog).queryByText(/quản lý tổ chức sẽ chọn/)).toBeNull();
    await user.click(within(dialog).getByRole("combobox", { name: "Người dạy thay đề xuất" }));
    await user.click(await screen.findByRole("option", { name: "Trần Bình" }));
    expect(within(dialog).getByTestId("leave-personal-warning").textContent).toContain("giao cho người dạy thay đã chọn");
    expect(within(dialog).getByTestId("leave-personal-warning").textContent).not.toContain("bị huỷ");
  });

  it("lớp tổ chức: không có cảnh báo lớp cá nhân, vẫn nói quản lý tổ chức chọn người dạy thay", async () => {
    timetable.entries = [{ ...personalEntry, organization_id: "o1", organization_name: "Trung tâm A" }];
    const user = userEvent.setup();
    const dialog = await openLeaveDialog(user);
    expect(within(dialog).queryByTestId("leave-personal-warning")).toBeNull();
    expect(within(dialog).getByText(/quản lý tổ chức sẽ chọn người dạy thay/)).toBeTruthy();
  });

  it("lớp cá nhân, bạn là trợ giảng: báo đơn chờ chủ lớp duyệt, không cảnh báo huỷ buổi", async () => {
    const { classService } = await import("@/services/class.service");
    const listTeachers = vi.mocked(classService.listTeachersByClassId);
    listTeachers.mockResolvedValueOnce([
      { teacher_id: "t-me", role: "assistant", name: "Tôi" },
      { teacher_id: "t-2", role: "primary", name: "Trần Bình" },
    ]);
    timetable.entries = [personalEntry];
    const user = userEvent.setup();
    const dialog = await openLeaveDialog(user);
    await waitFor(() => expect(within(dialog).getByTestId("leave-personal-warning").textContent).toContain("trợ giảng"));
    expect(within(dialog).getByTestId("leave-personal-warning").textContent).not.toContain("bị huỷ");
  });

  it("lớp cá nhân được duyệt ngay và buổi bị huỷ: toast nói đúng điều đã xảy ra, không còn câu chờ tổ chức duyệt", async () => {
    timetable.entries = [personalEntry];
    createResult = ok({ ...base, id: "l2", status: "approved", session_outcome: "session_cancelled" });
    const user = userEvent.setup();
    const dialog = await openLeaveDialog(user);
    await user.type(within(dialog).getByRole("textbox"), "Việc gia đình");
    await user.click(within(dialog).getByRole("button", { name: "Gửi đơn xin nghỉ" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    const message = String(toast.success.mock.calls[0][0]);
    expect(message).toContain("được duyệt ngay");
    expect(message).toContain("Buổi học đã bị huỷ");
    expect(message).not.toContain("chờ tổ chức duyệt");
  });

  it("gửi bị 409 ERR_LEAVE_REQUEST_DUPLICATE: báo ngay trong hộp, không đóng hộp", async () => {
    createResult = fail(409, "ERR_LEAVE_REQUEST_DUPLICATE", "Bạn đã có một đơn xin nghỉ còn hiệu lực cho buổi học này.");
    const user = userEvent.setup();
    renderWithProviders(<TeacherLeaveRequestsPage />);
    await user.click(await screen.findByRole("button", { name: /Xin nghỉ buổi dạy/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("combobox", { name: "Buổi dạy" }));
    await user.click(await screen.findByRole("option", { name: /Toán 9A/ }));
    await user.type(within(dialog).getByRole("textbox"), "Ốm");
    await user.click(within(dialog).getByRole("button", { name: "Gửi đơn xin nghỉ" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("đã có một đơn xin nghỉ còn hiệu lực");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("không có đơn: trạng thái rỗng", async () => {
    items = [];
    renderWithProviders(<TeacherLeaveRequestsPage />);
    expect(await screen.findByText("Không có đơn nào đang chờ duyệt")).toBeTruthy();
  });
});
