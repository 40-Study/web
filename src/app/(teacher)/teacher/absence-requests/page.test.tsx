/**
 * Trang GV "Đơn xin phép vắng" (backend #164): lọc lớp/trạng thái, duyệt kèm ghi chú làm mới điểm danh của buổi,
 * 409 ERR_SESSION_CANCELLED khi duyệt báo "chỉ có thể từ chối", 403 ERR_FORBIDDEN báo không có quyền.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/services/class.service", () => ({
  classService: {
    listMine: vi.fn().mockResolvedValue([
      { id: "k1", name: "Toán 9A" },
      { id: "k2", name: "Văn 9B" },
      { id: "k3", name: "Lý 9C (dạy thay)", teacher_role: "substitute" },
    ]),
  },
}));

import TeacherAbsenceRequestsPage from "./page";
import { renderWithProviders } from "@/test/utils";
import { sessionKeys } from "@/hooks/queries/use-sessions";

const ok = (data: unknown) => ({ status: 200, data: { message: "success", data }, headers: {} });
const pending = {
  id: "r1", student_id: "c1", student_name: "An", parent_id: "p1", parent_name: "Bình", session_id: "s2", class_id: "k1",
  class_name: "Toán 9A", session_number: 4, session_date: "2026-12-02", start_time: "08:00", end_time: "09:30",
  reason: "Con bị sốt", status: "pending", created_at: "2026-11-29T03:00:00Z",
};

let reviewResponse: unknown;

beforeEach(() => {
  api.request.mockReset();
  Object.values(toast).forEach((f) => f.mockReset());
  reviewResponse = ok({ ...pending, status: "approved", review_note: "Đã nhận" });
  api.request.mockImplementation(async (c: { url: string }) =>
    /\/(approve|reject)$/.test(c.url) ? reviewResponse : ok({ items: [pending], total: 1, page: 1, page_size: 50 })
  );
});

describe("TeacherAbsenceRequestsPage", () => {
  it("đơn học sinh tự gửi: nhãn người gửi + thống kê vắng và cảnh báo", async () => {
    api.request.mockImplementation(async () =>
      ok({
        items: [
          {
            ...pending, parent_id: null, parent_name: "", requester_role: "STUDENT", requester_name: "An",
            absence_stats: {
              month: "2026-12", month_absences: 3, class_sessions: 10, class_absences: 2, class_absence_rate: 0.2, consecutive_absences: 1,
              warnings: [{ code: "MONTHLY_ABSENCES", message: "Đây sẽ là buổi vắng thứ 3 trong tháng 12/2026." }],
            },
          },
        ],
        total: 1, page: 1, page_size: 50,
      })
    );
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    expect(card.getByText(/Học sinh tự gửi/)).toBeTruthy();
    expect(card.getByTestId("absence-stats").textContent).toMatch(/Tháng 12\/2026: 3 buổi vắng · Lớp: 2\/10 buổi \(20%\)/);
    expect(card.getByText(/Cảnh báo: Đây sẽ là buổi vắng thứ 3/)).toBeTruthy();
    expect(card.getByLabelText(/Ghi chú cho học sinh và phụ huynh/)).toBeTruthy();
  });

  it("duyệt mà điểm danh giữ nguyên (attendance_updated=false): toast nói rõ", async () => {
    reviewResponse = ok({ ...pending, status: "approved", attendance_updated: false });
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    fireEvent.click(card.getByRole("button", { name: "Cho phép vắng" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Điểm danh giữ nguyên/)));
  });

  it("đơn đã xử lý không hiện thống kê/cảnh báo dù có dữ liệu", async () => {
    api.request.mockImplementation(async () =>
      ok({
        items: [{ ...pending, status: "approved", absence_stats: { month: "2026-12", month_absences: 3, class_sessions: 10, class_absences: 2,
          class_absence_rate: 0.2, consecutive_absences: 1, warnings: [{ code: "MONTHLY_ABSENCES", message: "m" }] } }],
        total: 1, page: 1, page_size: 50,
      })
    );
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    expect(card.queryByTestId("absence-stats")).toBeNull();
  });

  it("đơn phụ huynh gửi (backend cũ không có requester_role): Phụ huynh <tên> gửi", async () => {
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    expect(card.getByText(/Phụ huynh Bình gửi/)).toBeTruthy();
    expect(card.queryByTestId("absence-stats")).toBeNull();
  });

  it("mặc định lọc Chờ duyệt; đổi lớp gửi class_id", async () => {
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    await screen.findByTestId("teacher-absence-list");
    expect(api.request.mock.calls[0][0].params).toEqual({ status: "pending", page_size: 50 });
    // Radix chỉ dựng các mục khi mở trigger.
    fireEvent.click(await screen.findByRole("combobox", { name: "Lớp" }));
    const option = await screen.findByRole("option", { name: "Văn 9B" });
    // Lớp chỉ dạy thay: người dạy thay không duyệt đơn của lớp, nên không có trong bộ lọc.
    expect(screen.queryByRole("option", { name: "Lý 9C (dạy thay)" })).toBeNull();
    fireEvent.click(option);
    await waitFor(() =>
      expect(api.request.mock.calls.at(-1)?.[0].params).toEqual({ class_id: "k2", status: "pending", page_size: 50 })
    );
  });

  it("?class_id= trên URL: request ĐẦU TIÊN đã lọc lớp (không gọi danh sách mọi lớp trước)", async () => {
    window.history.replaceState(null, "", "/teacher/absence-requests?class_id=k2");
    try {
      renderWithProviders(<TeacherAbsenceRequestsPage />);
      await screen.findByTestId("teacher-absence-list");
      const lists = api.request.mock.calls.filter(([c]) => c.url === "/absence-requests");
      expect(lists[0][0].params).toEqual({ class_id: "k2", status: "pending", page_size: 50 });
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("Cho phép vắng gửi ghi chú và làm mới điểm danh của buổi", async () => {
    const { queryClient } = renderWithProviders(<TeacherAbsenceRequestsPage />);
    const spy = vi.spyOn(queryClient, "invalidateQueries");
    const card = within(await screen.findByTestId("teacher-absence-list"));
    fireEvent.change(card.getByLabelText(/Ghi chú cho phụ huynh/), { target: { value: " Đã nhận " } });
    fireEvent.click(card.getByRole("button", { name: "Cho phép vắng" }));
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(
        expect.objectContaining({ method: "POST", url: "/absence-requests/r1/approve", data: { note: "Đã nhận" } })
      )
    );
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: sessionKeys.attendances("s2") }));
  });

  it("409 ERR_SESSION_CANCELLED khi duyệt -> báo chỉ có thể từ chối", async () => {
    reviewResponse = { status: 409, data: { code: "ERR_SESSION_CANCELLED", message: "x" }, headers: {} };
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    fireEvent.click(within(await screen.findByTestId("teacher-absence-list")).getByRole("button", { name: "Cho phép vắng" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/chỉ có thể từ chối/)));
  });

  it("403 ERR_FORBIDDEN khi từ chối (đã nhập lý do) -> báo không có quyền", async () => {
    reviewResponse = { status: 403, data: { code: "ERR_FORBIDDEN", message: "x" }, headers: {} };
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    fireEvent.change(card.getByLabelText(/Ghi chú cho phụ huynh/), { target: { value: " Trùng giờ kiểm tra " } });
    fireEvent.click(card.getByRole("button", { name: "Từ chối" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/không có quyền điểm danh lớp này/)));
    expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: "/absence-requests/r1/reject", data: { note: "Trùng giờ kiểm tra" } }));
  });

  it("từ chối không ghi lý do (trống hoặc chỉ khoảng trắng): báo lỗi tại ô ghi chú, không gọi API; nhập lý do thì gửi", async () => {
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    const card = within(await screen.findByTestId("teacher-absence-list"));
    const note = card.getByLabelText(/Ghi chú cho phụ huynh/);
    fireEvent.click(card.getByRole("button", { name: "Từ chối" }));
    expect((await card.findByRole("alert")).textContent).toMatch(/nhập lý do từ chối/);
    expect(note.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(note, { target: { value: "   " } });
    fireEvent.click(card.getByRole("button", { name: "Từ chối" }));
    expect(api.request).not.toHaveBeenCalledWith(expect.objectContaining({ url: "/absence-requests/r1/reject" }));
    // Nhập lý do: lỗi biến mất và đơn được từ chối kèm lý do.
    fireEvent.change(note, { target: { value: "Trùng giờ kiểm tra" } });
    expect(card.queryByRole("alert")).toBeNull();
    fireEvent.click(card.getByRole("button", { name: "Từ chối" }));
    await waitFor(() =>
      expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: "/absence-requests/r1/reject", data: { note: "Trùng giờ kiểm tra" } }))
    );
  });

  it("cho phép vắng vẫn không cần ghi chú", async () => {
    renderWithProviders(<TeacherAbsenceRequestsPage />);
    fireEvent.click(within(await screen.findByTestId("teacher-absence-list")).getByRole("button", { name: "Cho phép vắng" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: "/absence-requests/r1/approve" })));
  });
});
