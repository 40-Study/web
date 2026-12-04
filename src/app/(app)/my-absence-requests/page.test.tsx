/**
 * Trang học sinh "Xin nghỉ": chỉ chọn buổi chưa bắt đầu (lấy từ /me/timetable), xem trước cảnh báo nghỉ nhiều rồi xác nhận,
 * 409 ERR_ABSENCE_CONFIRM_REQUIRED từ backend mở lại hộp xác nhận, 422 buổi đã bắt đầu hiện tiếng Việt, huỷ đơn mình gửi.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import MyAbsenceRequestsPage from "./page";
import { renderWithProviders } from "@/test/utils";
import { ValidationError } from "@/lib/errors";

const ok = (data: unknown, status = 200) => ({ status, data: { message: "success", data }, headers: {} });
const stats = (warnings: { code: string; message: string }[] = []) => ({
  month: "2099-12", month_absences: 3, class_sessions: 10, class_absences: 3, class_absence_rate: 0.3, consecutive_absences: 1, warnings,
});
const WARN = [{ code: "MONTHLY_ABSENCES", message: "Đây sẽ là buổi vắng thứ 3 trong tháng 12/2099." }];
const request = (over: Record<string, unknown> = {}) => ({
  id: "r1", student_id: "me", student_name: "An", parent_name: "", requester_role: "STUDENT", session_id: "s2", class_id: "k1",
  class_name: "Toán 9A", session_number: 4, session_date: "2099-12-02", start_time: "08:00", end_time: "09:30",
  reason: "Em ốm", status: "pending", created_at: "2099-11-29T03:00:00Z", ...over,
});

let previewResponse: unknown;
let createResponses: unknown[];
let listItems: unknown[];

beforeEach(() => {
  api.get.mockReset();
  api.request.mockReset();
  Object.values(toast).forEach((f) => f.mockReset());
  previewResponse = ok({ session_id: "s2", absence_stats: stats() });
  createResponses = [ok(request(), 201)];
  // Đơn sẵn có thuộc buổi khác (s9, s8) để không chặn buổi s2 trong danh sách chọn.
  listItems = [request({ session_id: "s9" }), request({ id: "r2", session_id: "s8", requester_role: "PARENT", parent_name: "Bình" })];
  api.get.mockResolvedValue({
    data: {
      message: "success",
      data: {
        entries: [
          { session_id: "s2", class_id: "k1", class_name: "Toán 9A", day_of_week: 3, date: "2099-12-02", start_time: "08:00", end_time: "09:30", status: "scheduled" },
          { session_id: "past", class_id: "k1", class_name: "Toán 9A", day_of_week: 1, date: "2001-01-01", start_time: "08:00", end_time: "09:30", status: "scheduled" },
          { session_id: "cx", class_id: "k1", class_name: "Toán 9A", day_of_week: 4, date: "2099-12-03", start_time: "08:00", end_time: "09:30", status: "cancelled" },
        ],
      },
    },
  });
  api.request.mockImplementation(async (c: { method: string; url: string }) => {
    if (c.url.endsWith("/preview")) return previewResponse;
    if (c.url.endsWith("/cancel")) return ok(request({ status: "cancelled" }));
    if (c.method === "POST") {
      const next = createResponses.shift();
      if (next instanceof Error) throw next;
      return next;
    }
    return ok({ items: listItems, total: listItems.length, page: 1, page_size: 50 });
  });
});

async function fillAndSubmit() {
  renderWithProviders(<MyAbsenceRequestsPage />);
  const form = within(await screen.findByRole("form", { name: "Gửi đơn xin nghỉ" }));
  await userEvent.click(await form.findByLabelText("Buổi học"));
  await userEvent.click(await screen.findByRole("option", { name: /Toán 9A/ }));
  fireEvent.change(form.getByLabelText("Lý do"), { target: { value: " Em ốm " } });
  fireEvent.click(form.getByRole("button", { name: "Gửi đơn" }));
}

const posts = () => api.request.mock.calls.filter(([c]) => c.method === "POST" && c.url === "/student/absence-requests");

describe("MyAbsenceRequestsPage", () => {
  it("chỉ liệt kê buổi chưa bắt đầu, chưa huỷ; lấy lịch theo khoảng ngày", async () => {
    renderWithProviders(<MyAbsenceRequestsPage />);
    await userEvent.click(await screen.findByLabelText("Buổi học"));
    // Radix chỉ dựng mục khi danh sách mở: chỉ còn đúng buổi s2 (08:00, 02/12/2099).
    expect(await screen.findAllByRole("option")).toHaveLength(1);
    expect(api.get).toHaveBeenCalledWith("/me/timetable", expect.objectContaining({ params: expect.objectContaining({ sessions_from: expect.any(String) }) }));
  });

  it("buổi đã có đơn chờ duyệt/đã cho phép không hiện trong danh sách chọn; đang tải có role=status", async () => {
    api.get.mockResolvedValue({
      data: { message: "success", data: { entries: [
        { session_id: "s2", class_id: "k1", class_name: "Toán 9A", day_of_week: 3, date: "2099-12-02", start_time: "08:00", end_time: "09:30", status: "scheduled" },
        { session_id: "s3", class_id: "k1", class_name: "Toán 9A", day_of_week: 3, date: "2099-12-09", start_time: "08:00", end_time: "09:30", status: "scheduled" },
        { session_id: "s4", class_id: "k1", class_name: "Toán 9A", day_of_week: 3, date: "2099-12-16", start_time: "08:00", end_time: "09:30", status: "scheduled" },
      ] } },
    });
    listItems = [request({ session_id: "s2" }), request({ id: "r3", session_id: "s3", status: "rejected" })];
    renderWithProviders(<MyAbsenceRequestsPage />);
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    await screen.findByTestId("my-absence-list");
    await userEvent.click(await screen.findByLabelText("Buổi học"));
    // s2 đã có đơn chờ duyệt/đã cho phép nên không có trong danh sách; còn s3, s4.
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
  });

  it("không có cảnh báo: gửi luôn với confirm_warnings=false", async () => {
    await fillAndSubmit();
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0][0].data).toEqual({ session_id: "s2", reason: "Em ốm", confirm_warnings: false });
    expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: "/student/absence-requests/preview", params: { session_id: "s2" } }));
  });

  it("có cảnh báo: hiện hộp xác nhận, Xem lại thì không gửi, Vẫn gửi đơn thì gửi kèm confirm_warnings=true", async () => {
    previewResponse = ok({ session_id: "s2", absence_stats: stats(WARN) });
    await fillAndSubmit();
    expect((await screen.findByTestId("absence-warning")).textContent).toMatch(/buổi vắng thứ 3/);
    fireEvent.click(screen.getByRole("button", { name: "Xem lại" }));
    await waitFor(() => expect(screen.queryByTestId("absence-warning")).toBeNull());
    expect(posts()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Gửi đơn" }));
    fireEvent.click(await screen.findByRole("button", { name: "Vẫn gửi đơn" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0][0].data).toEqual({ session_id: "s2", reason: "Em ốm", confirm_warnings: true });
  });

  it("backend trả 409 ERR_ABSENCE_CONFIRM_REQUIRED (dữ liệu vừa đổi): mở hộp xác nhận với thống kê mới", async () => {
    createResponses = [
      { status: 409, data: { code: "ERR_ABSENCE_CONFIRM_REQUIRED", message: "x", absence_stats: stats(WARN) }, headers: {} },
      ok(request(), 201),
    ];
    await fillAndSubmit();
    expect((await screen.findByTestId("absence-warning")).textContent).toMatch(/buổi vắng thứ 3/);
    fireEvent.click(screen.getByRole("button", { name: "Vẫn gửi đơn" }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1][0].data.confirm_warnings).toBe(true);
  });

  it("422 buổi đã bắt đầu hiện câu tiếng Việt", async () => {
    previewResponse = undefined;
    api.request.mockImplementation(async (c: { url: string }) => {
      if (c.url.endsWith("/preview")) {
        throw new ValidationError({}, { code: "ERR_SESSION_ALREADY_STARTED", message: "x", payload: {} });
      }
      return ok({ items: [], total: 0, page: 1, page_size: 50 });
    });
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/chỉ xin phép được trước giờ học/);
  });

  it("danh sách: đơn mình gửi còn chờ có nút Huỷ đơn, đơn phụ huynh gửi thì không", async () => {
    renderWithProviders(<MyAbsenceRequestsPage />);
    const list = within(await screen.findByTestId("my-absence-list"));
    expect(list.getAllByRole("button", { name: "Huỷ đơn" })).toHaveLength(1);
    expect(list.getByText(/Phụ huynh gửi/)).toBeTruthy();
    fireEvent.click(list.getByRole("button", { name: "Huỷ đơn" }));
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ method: "POST", url: "/student/absence-requests/r1/cancel" }))
    );
  });
});
