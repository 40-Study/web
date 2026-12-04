/** B1 "Học viên cần chú ý": gộp tín hiệu theo học viên, gỡ cảnh báo kèm ghi chú, tính lại theo lớp (gồm 429). */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { BusinessApiError } from "@/services/business-request";
import { CLASS_A, CLASS_B, makeAlert, makeAlertList, makeRow } from "./test-fixtures";

const svc = vi.hoisted(() => ({
  listAlerts: vi.fn(),
  listStudents: vi.fn(),
  dismissAlert: vi.fn(),
  recompute: vi.fn(),
}));

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({ data: [CLASS_A, CLASS_B].map((c) => ({ ...c, teacher_role: "primary" })), isLoading: false }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// eslint-disable-next-line import/first
import { AttentionView, groupAlerts } from "./attention-view";

const longAbsent = makeAlert({ id: "a1" });
const longMissed = makeAlert({
  id: "a2",
  signal: "missed_assignments",
  reason: "Bỏ 3 bài liên tiếp, gần nhất: Đệ quy cơ bản.",
});
const sonNoParent = makeAlert({
  id: "a3",
  signal: "no_parent",
  student_alert_level: "medium",
  student_open_alerts: 1,
  reason: "Chưa liên kết phụ huynh.",
  student: { id: "s2", name: "Đinh Công Sơn", user_name: "son" },
  class: CLASS_B,
  parents: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  svc.listAlerts.mockImplementation(async (params: { status?: string; student_id?: string }) => {
    if (params.status === "dismissed") return makeAlertList([]);
    // Lúc gỡ: mọi cảnh báo mở của học viên trong lớp, gồm cả tín hiệu bị bộ lọc ẩn (a9).
    if (params.student_id) return makeAlertList([longAbsent, longMissed, makeAlert({ id: "a9", signal: "inactive" })]);
    return makeAlertList([longAbsent, longMissed, sonNoParent], {
      by_signal: { absent_streak: 1, missed_assignments: 1, no_parent: 1 },
    });
  });
  svc.listStudents.mockImplementation(async (params: { alert_level?: string }) => ({
    items: [makeRow()],
    total: params.alert_level === "any" ? 2 : 82,
    page: 1,
    page_size: 1,
  }));
  svc.dismissAlert.mockResolvedValue(makeAlert({ status: "dismissed" }));
  svc.recompute.mockResolvedValue({ class_id: CLASS_A.id, opened: 1, updated: 0, closed: 2 });
});

describe("groupAlerts", () => {
  it("gộp theo (học viên, lớp) và giữ thứ tự backend", () => {
    const rows = groupAlerts([longAbsent, sonNoParent, longMissed]);
    expect(rows.map((r) => r.student.name)).toEqual(["Trần Hải Long", "Đinh Công Sơn"]);
    expect(rows[0].alerts.map((a) => a.id)).toEqual(["a1", "a2"]);
  });
});

describe("AttentionView", () => {
  it("một dòng mỗi học viên kèm mọi lý do; số liệu tổng và theo tín hiệu; Nhắn PH / Mời PH liên kết", async () => {
    renderWithQuery(<AttentionView />);
    const list = await screen.findByRole("list", { name: "Học viên cần chú ý" });
    const rows = within(list).getAllByRole("listitem").filter((li) => li.parentElement === list);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Vắng 2 buổi liên tiếp");
    expect(rows[0].textContent).toContain("Bỏ 3 bài liên tiếp");
    expect(rows[0].textContent).toContain("Cao");
    expect(within(rows[0]).getByRole("button", { name: /Nhắn phụ huynh Trần Văn Hùng/ })).toBeTruthy();
    expect(within(rows[1]).getByRole("button", { name: /mời phụ huynh liên kết/ })).toBeTruthy();
    expect(within(rows[0]).getByRole("link", { name: "Trần Hải Long" }).getAttribute("href")).toBe("/teacher/students/s1");

    expect(await screen.findByText("/ 82 lượt học viên")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Số học viên theo tín hiệu" }).textContent).toContain("1 vắng liên tiếp");
    expect(svc.listAlerts).toHaveBeenCalledWith(expect.objectContaining({ status: "open", page: 1, page_size: 100 }));
  });

  it("Gỡ cảnh báo: gỡ MỌI cảnh báo mở của học viên trong lớp (kể cả tín hiệu bị lọc ẩn), gửi kèm ghi chú", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AttentionView />);
    await user.click(await screen.findByRole("button", { name: "Gỡ cảnh báo cho Trần Hải Long, lớp K11-B" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Mọi tín hiệu đang mở của học viên ở lớp K11-B (2 tín hiệu");
    await user.type(within(dialog).getByLabelText("Ghi chú (không bắt buộc)"), "Đã gọi PH");
    await user.click(within(dialog).getByRole("button", { name: "Gỡ cảnh báo" }));

    await waitFor(() => expect(svc.dismissAlert).toHaveBeenCalledTimes(3));
    expect(svc.listAlerts).toHaveBeenCalledWith({ student_id: "s1", class_id: CLASS_A.id, status: "open", page_size: 100 });
    expect(svc.dismissAlert.mock.calls.map((c) => c[0])).toEqual(["a1", "a2", "a9"]);
    expect(svc.dismissAlert).toHaveBeenCalledWith("a1", "Đã gọi PH");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Tính lại: khoá khi chưa chọn lớp; chọn lớp thì gọi theo lớp và báo kết quả trong vùng aria-live", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AttentionView />);
    const button = await screen.findByRole("button", { name: /Tính lại/ });
    expect((button as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole("combobox", { name: "Lớp" }));
    await user.click(await screen.findByRole("option", { name: "K11-B" }));
    await waitFor(() =>
      expect(svc.listAlerts).toHaveBeenCalledWith(expect.objectContaining({ class_id: CLASS_A.id, status: "open" }))
    );

    await user.click(screen.getByRole("button", { name: /Tính lại/ }));
    await waitFor(() => expect(svc.recompute).toHaveBeenCalledWith(CLASS_A.id));
    expect((await screen.findByText(/Đã tính lại: 1 cảnh báo mới, 0 cập nhật, 2 đã đóng/)).getAttribute("aria-live")).toBe(
      "polite"
    );
  });

  it("Tính lại quá dày (429 ERR_RATE_LIMITED) báo câu tiếng Việt", async () => {
    svc.recompute.mockRejectedValue(new BusinessApiError(429, "ERR_RATE_LIMITED", "Lớp này vừa được tính lại"));
    const user = userEvent.setup();
    renderWithQuery(<AttentionView />);
    await user.click(await screen.findByRole("combobox", { name: "Lớp" }));
    await user.click(await screen.findByRole("option", { name: "K11-B" }));
    await user.click(screen.getByRole("button", { name: /Tính lại/ }));
    expect(await screen.findByText("Lớp này vừa được tính lại. Vui lòng thử lại sau 1 phút.")).toBeTruthy();
  });

  it("hơn 100 tín hiệu: \"Xem thêm\" tải trang kế, dòng của trang sau được nối vào", async () => {
    svc.listAlerts.mockImplementation(async (params: { status?: string; page?: number }) => {
      if (params.status === "dismissed") return makeAlertList([]);
      return params.page === 2
        ? makeAlertList([sonNoParent], { total: 101, page: 2 })
        : makeAlertList(Array.from({ length: 100 }, (_, i) => makeAlert({ id: `x${i}` })), { total: 101 });
    });
    const user = userEvent.setup();
    renderWithQuery(<AttentionView />);
    expect(await screen.findByText("Đã tải 100/101 tín hiệu")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Đinh Công Sơn" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Xem thêm" }));
    expect(await screen.findByRole("link", { name: "Đinh Công Sơn" })).toBeTruthy();
    expect(svc.listAlerts).toHaveBeenCalledWith(expect.objectContaining({ page: 2, page_size: 100, status: "open" }));
    expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
  });

  it("không có cảnh báo: trạng thái rỗng, không phải lỗi", async () => {
    svc.listAlerts.mockResolvedValue(makeAlertList([]));
    renderWithQuery(<AttentionView />);
    expect(await screen.findByText("Chưa có học viên nào cần chú ý")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lỗi tải (404 ngoài phạm vi): hộp lỗi kèm Thử lại", async () => {
    svc.listAlerts.mockRejectedValue(new BusinessApiError(404, "ERR_NOT_FOUND", "Không tìm thấy lớp học."));
    renderWithQuery(<AttentionView />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Không tìm thấy lớp học.");
    expect(within(alert).getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});
