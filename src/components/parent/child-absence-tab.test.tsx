/**
 * Tab "Xin phép vắng" (backend #164): chọn buổi + lý do rồi gửi đúng body, mã lỗi 409 hiện tiếng Việt, huỷ đơn chờ.
 * Học sinh tự xin phép: xem trước cảnh báo nghỉ nhiều, có cảnh báo thì phải xác nhận; đơn con tự gửi có nhãn "Con tự gửi".
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import { ChildAbsenceTab } from "./child-absence-tab";
import { renderWithProviders } from "@/test/utils";

const env = (data: unknown) => ({ data: { message: "success", data } });
const ok = (data: unknown, status = 200) => ({ status, data: { message: "success", data }, headers: {} });
const conflict = (code: string) => ({ status: 409, data: { code, message: "x" }, headers: {} });

const request = (over: Record<string, unknown> = {}) => ({
  id: "r1", student_id: "c1", student_name: "An", parent_id: "p1", parent_name: "Bình", session_id: "s2", class_id: "k1",
  class_name: "Toán 9A", session_number: 4, session_date: "2026-12-02", start_time: "08:00", end_time: "09:30",
  reason: "Con bị sốt", status: "pending", created_at: "2026-11-29T03:00:00Z", ...over,
});

const stats = (warnings: { code: string; message: string }[] = []) => ({
  month: "2099-12", month_absences: 1, class_sessions: 10, class_absences: 1, class_absence_rate: 0.1, consecutive_absences: 1, warnings,
});

let createResponse: unknown;
let previewResponse: unknown;
let listItems: unknown[];

beforeEach(() => {
  api.get.mockReset();
  api.request.mockReset();
  createResponse = ok(request(), 201);
  previewResponse = ok({ session_id: "s2", absence_stats: stats() });
  listItems = [request()];
  api.get.mockImplementation(async (url: string) =>
    url.endsWith("/schedule")
      ? env({ weekly_schedule: [], upcoming_sessions: [{ id: "s2", class_id: "k1", class_name: "Toán 9A", session_number: 4, date: "2099-12-02", start_time: "08:00", end_time: "09:30" }] })
      : env({ entries: [] })
  );
  api.request.mockImplementation(async (c: { method: string; url: string }) => {
    if (c.method === "POST" && c.url.endsWith("/absence-requests")) return createResponse;
    if (c.url.endsWith("/preview")) return previewResponse;
    if (c.url.endsWith("/cancel")) return ok(request({ status: "cancelled" }));
    return ok({ items: listItems, total: listItems.length, page: 1, page_size: 50 });
  });
});

async function fillAndSubmit() {
  renderWithProviders(<ChildAbsenceTab childId="c1" />);
  const form = within(await screen.findByRole("form", { name: "Gửi đơn xin phép vắng" }));
  await userEvent.click(form.getByLabelText("Buổi học"));
  await userEvent.click(screen.getByRole("option", { name: /Toán 9A/ }));
  fireEvent.change(form.getByLabelText("Lý do"), { target: { value: "  Con bị sốt  " } });
  fireEvent.click(form.getByRole("button", { name: "Gửi đơn" }));
}

describe("ChildAbsenceTab", () => {
  it("gửi đúng session_id + lý do đã cắt khoảng trắng", async () => {
    await fillAndSubmit();
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "POST",
          url: "/parent/children/c1/absence-requests",
          data: { session_id: "s2", reason: "Con bị sốt", confirm_warnings: false },
        })
      )
    );
  });

  it.each([
    ["ERR_ABSENCE_REQUEST_DUPLICATE", /đang chờ duyệt cho buổi này/],
    ["ERR_ABSENCE_ALREADY_APPROVED", /đã được giảng viên cho phép vắng/],
    ["ERR_SESSION_CANCELLED", /Buổi học này đã bị huỷ/],
  ])("409 %s hiện câu tiếng Việt dưới form", async (code, text) => {
    createResponse = conflict(code);
    await fillAndSubmit();
    expect((await screen.findByRole("alert")).textContent).toMatch(text);
  });

  it("đơn chờ duyệt có nút Huỷ đơn; đơn đã xử lý thì không", async () => {
    listItems = [request(), request({ id: "r2", status: "approved", review_note: "Đã nhận" })];
    renderWithProviders(<ChildAbsenceTab childId="c1" />);
    const list = within(await screen.findByTestId("child-absence-list"));
    expect(list.getAllByRole("button", { name: "Huỷ đơn" })).toHaveLength(1);
    expect(list.getByText("Giảng viên ghi chú: Đã nhận")).toBeTruthy();
    fireEvent.click(list.getByRole("button", { name: "Huỷ đơn" }));
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: "/parent/children/c1/absence-requests/r1/cancel" }))
    );
  });

  it("có cảnh báo nghỉ nhiều: hỏi xác nhận, bấm Vẫn gửi đơn mới gửi kèm confirm_warnings", async () => {
    previewResponse = ok({ session_id: "s2", absence_stats: stats([{ code: "MONTHLY_ABSENCES", message: "Đây sẽ là buổi vắng thứ 3 trong tháng 12/2099." }]) });
    await fillAndSubmit();
    expect((await screen.findByTestId("absence-warning")).textContent).toMatch(/buổi vắng thứ 3/);
    expect(api.request).not.toHaveBeenCalledWith(expect.objectContaining({ method: "POST", url: "/parent/children/c1/absence-requests" }));
    fireEvent.click(screen.getByRole("button", { name: "Vẫn gửi đơn" }));
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(
        expect.objectContaining({ method: "POST", data: { session_id: "s2", reason: "Con bị sốt", confirm_warnings: true } })
      )
    );
  });

  it("chỉ hiện buổi chưa bắt đầu (buổi đã qua không còn xin được)", async () => {
    api.get.mockImplementation(async (url: string) =>
      url.endsWith("/schedule")
        ? env({ weekly_schedule: [], upcoming_sessions: [{ id: "s2", class_id: "k1", class_name: "Toán 9A", session_number: 4, date: "2099-12-02", start_time: "08:00", end_time: "09:30" }] })
        : env({ entries: [{ session_id: "old", class_id: "k1", class_name: "Toán 9A", day_of_week: 1, date: "2001-01-01", start_time: "08:00", end_time: "09:00", status: "scheduled" }] })
    );
    renderWithProviders(<ChildAbsenceTab childId="c1" />);
    const form = within(await screen.findByRole("form", { name: "Gửi đơn xin phép vắng" }));
    await userEvent.click(form.getByLabelText("Buổi học"));
    // Chỉ còn buổi s2 (Toán 9A, 02/12/2099); buổi đã qua không có trong danh sách.
    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0].textContent).toMatch(/Toán 9A/);
  });

  it("đơn con tự gửi có nhãn Con tự gửi", async () => {
    listItems = [request({ requester_role: "STUDENT", parent_id: null, parent_name: "" }), request({ id: "r2" })];
    renderWithProviders(<ChildAbsenceTab childId="c1" />);
    const list = within(await screen.findByTestId("child-absence-list"));
    expect(list.getByText(/Con tự gửi/)).toBeTruthy();
    expect(list.getByText(/Bình gửi/)).toBeTruthy();
    // Phụ huynh chỉ được báo về đơn con tự gửi: không có nút huỷ (chỉ đơn phụ huynh gửi có).
    expect(list.getAllByRole("button", { name: "Huỷ đơn" })).toHaveLength(1);
  });

  it("lý do trống thì không gửi được", async () => {
    renderWithProviders(<ChildAbsenceTab childId="c1" />);
    const form = within(await screen.findByRole("form", { name: "Gửi đơn xin phép vắng" }));
    await userEvent.click(form.getByLabelText("Buổi học"));
    await userEvent.click(screen.getByRole("option", { name: /Toán 9A/ }));
    fireEvent.change(form.getByLabelText("Lý do"), { target: { value: "   " } });
    expect((form.getByRole("button", { name: "Gửi đơn" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
