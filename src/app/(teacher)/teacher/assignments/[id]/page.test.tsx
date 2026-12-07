/**
 * A3 chi tiết bài: tab trên URL, Bài nộp (chọn → chốt điểm có xem trước), Chưa nộp (chọn → nhắc nộp, hoàn tác 0 điểm),
 * Cài đặt (gia hạn chung có kiểm lỗi, đóng sớm có xác nhận, mở lại, nhân bản sang lớp khác).
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clickTab, renderWithProviders } from "@/test/utils";
import { roster, rosterRow, stats } from "@/test/assignment-manage-fixtures";
import { BusinessApiError } from "@/services/business-request";
import { toDateTimeLocalValue } from "@/components/teacher-assignments/assignment-manage-format";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "a1" }),
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => "/teacher/assignments/a1",
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({ data: [{ id: "c1", name: "K12-A" }, { id: "c2", name: "K11-B" }] }),
}));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: {
    getStats: vi.fn(),
    getRoster: vi.fn(),
    listExtensionRequests: vi.fn(),
    remind: vi.fn(),
    finalizeGrades: vi.fn(),
    undoZeroGrades: vi.fn(),
    zeroGrades: vi.fn(),
    extend: vi.fn(),
    close: vi.fn(),
    reopen: vi.fn(),
    duplicate: vi.fn(),
    regrade: vi.fn(),
    publish: vi.fn(),
    approveExtension: vi.fn(),
    rejectExtension: vi.fn(),
  },
}));

vi.mock("@/services/assignment.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment.service")>()),
  assignmentService: { getById: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { assignmentService } from "@/services/assignment.service";
import TeacherAssignmentDetailPage from "./page";

const m = vi.mocked(svc);
const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();

function setup(search = "", statsOverrides: Parameters<typeof stats>[0] = {}) {
  nav.search = search;
  const s = stats(statsOverrides);
  s.assignment = { ...s.assignment, end_time: inDays(2), ...(statsOverrides.assignment ?? {}) };
  m.getStats.mockResolvedValue(s);
  return renderWithProviders(<TeacherAssignmentDetailPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  m.listExtensionRequests.mockResolvedValue([]);
  m.getRoster.mockResolvedValue(roster([]));
  vi.mocked(assignmentService.getById).mockResolvedValue({
    id: "a1",
    allow_late_submission: false,
    max_late_days: 0,
    grace_period_minutes: 15,
  } as never);
});

describe("Chi tiết bài — Cho 0 điểm theo luật nộp muộn", () => {
  it("quá hạn nhưng bài cho nộp muộn không giới hạn: ẩn Cho 0 điểm và giải thích", async () => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ id: "a1", allow_late_submission: true, max_late_days: 0, grace_period_minutes: 15 } as never);
    m.getRoster.mockResolvedValue(roster([rosterRow({ state: "not_submitted", latest_submission: undefined })]));
    setup("tab=missing", { assignment: { ...stats().assignment, status: "past_due", end_time: inDays(-2) } });
    expect(await screen.findByText(/cho nộp muộn không giới hạn ngày/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cho 0 điểm tất cả" })).toBeNull();
  });
});

describe("Chi tiết bài — bản nháp và loại bài", () => {
  it("bản nháp: có nút Công bố (xác nhận rồi POST publish); bài đang mở không có", async () => {
    m.publish.mockResolvedValue({ id: "a1" } as never);
    setup("", { assignment: { ...stats().assignment, status: "draft", session_id: "s1" } });
    fireEvent.click(await screen.findByRole("button", { name: "Công bố Two Pointers cơ bản" }));
    const dialog = await screen.findByRole("dialog");
    expect(m.publish).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Công bố" }));
    await waitFor(() => expect(m.publish).toHaveBeenCalledWith("a1"));
  });

  it("bài đang mở: không có nút Công bố", async () => {
    setup();
    await screen.findByRole("heading", { level: 1, name: "Two Pointers cơ bản" });
    expect(screen.queryByRole("button", { name: /Công bố/ })).toBeNull();
  });

  it("bài về nhà không phải code (khai tự luận trong starter_code): không có phân bố điểm máy chấm, test sai nhiều nhất", async () => {
    vi.mocked(assignmentService.getById).mockResolvedValue({ id: "a1", language: [], starter_code: '{"type":"essay"}' } as never);
    setup();
    expect(await screen.findByText("Tự luận", { exact: false })).toBeTruthy();
    expect(screen.queryByText(/Phân bố điểm/)).toBeNull();
    expect(screen.queryByText("Test sai nhiều nhất")).toBeNull();
    expect(screen.queryByText(/Accepted/)).toBeNull();
    expect(screen.getByText("đã nộp (24/30)")).toBeTruthy();
  });

  it("bài code vẫn có phân bố điểm máy chấm và test sai nhiều nhất", async () => {
    setup();
    expect(await screen.findByText("Test sai nhiều nhất")).toBeTruthy();
    expect(screen.getByText("Phân bố điểm máy chấm (thang 10)")).toBeTruthy();
  });
});

describe("Chi tiết bài — tab", () => {
  it("mặc định Tổng quan; 5 tab; đổi tab ghi lên URL", async () => {
    // Số trên nút Chấm nhanh = chờ chốt + cần chấm tay (tự luận), lấy từ counts của roster.
    m.getRoster.mockResolvedValue(roster([], { counts: { awaiting_finalization: 9, needs_manual_grading: 2 } }));
    setup();
    expect(await screen.findByRole("heading", { level: 1, name: "Two Pointers cơ bản" })).toBeTruthy();
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent?.replace(/\d+/g, "").trim());
    expect(tabs).toEqual(["Tổng quan", "Bài nộp", "Chưa nộp", "Gia hạn", "Cài đặt"]);
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("đã nộp (24/30)")).toBeTruthy();
    expect((await screen.findByRole("link", { name: "Chấm nhanh (11)" })).getAttribute("href")).toBe("/teacher/assignments/a1/grade");
    clickTab(screen.getByRole("tab", { name: /Chưa nộp/ }));
    expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments/a1?tab=missing", { scroll: false });
  });

  it("404 → trang không xem được", async () => {
    nav.search = "";
    m.getStats.mockRejectedValue(new BusinessApiError(404, "ERR_NOT_FOUND", "not found"));
    renderWithProviders(<TeacherAssignmentDetailPage />);
    expect(await screen.findByRole("link", { name: /Về danh sách bài tập/ })).toBeTruthy();
  });

  it("Bài nộp: chọn học viên → chốt điểm đã chọn (xem trước với student_ids)", async () => {
    m.getRoster.mockResolvedValue(roster([rosterRow(), rosterRow({ student_id: "s2", student_name: "Vũ Quang Huy" })]));
    m.finalizeGrades.mockResolvedValue({ dry_run: true, items: [], finalized: 0, created: 0, kept_manual: 0, replaced_auto_zero: 0, skipped: [] });
    setup("tab=submissions");
    expect(await screen.findByRole("link", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    expect(m.getRoster).toHaveBeenCalledWith("a1", { state: "submitted", page: 1, page_size: 50 });
    expect(screen.getByRole("link", { name: "Đỗ Ngọc Hân" }).getAttribute("href")).toBe("/teacher/students/s1");
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn Vũ Quang Huy" }));
    fireEvent.click(screen.getByRole("button", { name: "Chốt điểm đã chọn" }));
    await waitFor(() =>
      expect(m.finalizeGrades).toHaveBeenCalledWith("a1", { mode: "accepted", student_ids: ["s2"], dry_run: true })
    );
  });

  it("Chưa nộp: chọn → nhắc nộp đúng học viên; hoàn tác điểm 0 tự động của một học viên", async () => {
    m.getRoster.mockResolvedValue(
      roster([
        rosterRow({ student_id: "s1", student_name: "Trần Hải Long", state: "not_submitted", latest_submission: undefined, last_reminded_at: "2026-12-03T03:00:00Z" }),
        rosterRow({
          student_id: "s2",
          student_name: "Đinh Công Sơn",
          state: "not_submitted",
          latest_submission: undefined,
          grade: { id: "g2", score: 0, max_score: 10, is_final: false, auto_zero: true },
        }),
      ])
    );
    m.remind.mockResolvedValue({ reminded: ["s1"], skipped: [], cooldown_hours: 24 });
    m.undoZeroGrades.mockResolvedValue({ affected: ["s2"], skipped: [] });
    setup("tab=missing", { assignment: { ...stats().assignment, status: "past_due", end_time: inDays(-2) } });
    expect(await screen.findByRole("link", { name: "Trần Hải Long" })).toBeTruthy();
    expect(m.getRoster).toHaveBeenCalledWith("a1", { state: "not_submitted", page: 1, page_size: 50 });
    expect(screen.getByText(/Đã nhắc 03\/12, 10:00/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cho 0 điểm tất cả" })).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn Trần Hải Long" }));
    fireEvent.click(screen.getByRole("button", { name: "Nhắc nộp (1)" }));
    await waitFor(() => expect(m.remind).toHaveBeenCalledWith("a1", { student_ids: ["s1"] }));
    expect(await screen.findByText("Đã nhắc 1 học viên.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Hoàn tác điểm 0 của Đinh Công Sơn" }));
    await waitFor(() => expect(m.undoZeroGrades).toHaveBeenCalledWith("a1", ["s2"]));
  });

  it("Chưa nộp: bài còn mở thì không có Cho 0 điểm", async () => {
    m.getRoster.mockResolvedValue(roster([rosterRow({ state: "not_submitted", latest_submission: undefined })]));
    setup("tab=missing");
    await screen.findByRole("link", { name: "Đỗ Ngọc Hân" });
    expect(screen.queryByRole("button", { name: /Cho 0 điểm/ })).toBeNull();
  });
});

describe("Chi tiết bài — Cài đặt", () => {
  it("gia hạn chung: chặn hạn ở quá khứ và không muộn hơn hạn hiện tại, hiện lỗi của server tại ô", async () => {
    setup("tab=settings");
    const input = await screen.findByLabelText("Hạn mới");
    const form = within(input.closest("form")!);

    fireEvent.change(input, { target: { value: toDateTimeLocalValue(inDays(-1)) } });
    fireEvent.click(form.getByRole("button", { name: "Áp dụng" }));
    expect(await form.findByText("Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.")).toBeTruthy();

    fireEvent.change(input, { target: { value: toDateTimeLocalValue(inDays(1)) } });
    fireEvent.click(form.getByRole("button", { name: "Áp dụng" }));
    expect(await form.findByText("Hạn mới phải muộn hơn hạn nộp hiện tại.")).toBeTruthy();
    expect(m.extend).not.toHaveBeenCalled();

    m.extend.mockRejectedValue(new BusinessApiError(400, "EXTEND_NOT_LATER", "end_time must be later"));
    fireEvent.change(input, { target: { value: toDateTimeLocalValue(inDays(5)) } });
    fireEvent.click(form.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(m.extend).toHaveBeenCalledWith("a1", expect.any(String)));
    expect(await form.findByText("Hạn mới phải muộn hơn hạn nộp hiện tại.")).toBeTruthy();
  });

  it("gia hạn chung thành công báo hạn mới", async () => {
    m.extend.mockImplementation(async (_id, end) => ({ ...stats().assignment, end_time: end }));
    setup("tab=settings");
    const input = await screen.findByLabelText("Hạn mới");
    fireEvent.change(input, { target: { value: toDateTimeLocalValue(inDays(5)) } });
    fireEvent.click(within(input.closest("form")!).getByRole("button", { name: "Áp dụng" }));
    expect(await screen.findByText(/Đã dời hạn nộp tới/)).toBeTruthy();
  });

  it("đóng sớm có hộp xác nhận", async () => {
    m.close.mockResolvedValue({ ...stats().assignment, status: "closed" });
    setup("tab=settings");
    fireEvent.click(await screen.findByRole("button", { name: "Đóng nhận bài" }));
    const dialog = await screen.findByRole("dialog");
    expect(m.close).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng nhận bài" }));
    await waitFor(() => expect(m.close).toHaveBeenCalledWith("a1"));
    expect(await screen.findByText("Đã đóng nhận bài.")).toBeTruthy();
  });

  it("bài đã đóng: mở lại nhận bài", async () => {
    m.reopen.mockResolvedValue({ ...stats().assignment, status: "open" });
    setup("tab=settings", { assignment: { ...stats().assignment, status: "closed", closed_at: "2026-12-03T03:00:00Z" } });
    fireEvent.click(await screen.findByRole("button", { name: "Mở lại nhận bài" }));
    await waitFor(() => expect(m.reopen).toHaveBeenCalledWith("a1"));
  });

  it("nhân bản: bắt chọn lớp, gửi class_id, lỗi 404 hiện ở ô lớp", async () => {
    setup("tab=settings");
    const submit = await screen.findByRole("button", { name: "Nhân bản" });
    fireEvent.click(submit);
    expect(await screen.findByText("Chọn lớp đích")).toBeTruthy();
    expect(m.duplicate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("combobox", { name: "Lớp đích" }));
    await userEvent.click(await screen.findByRole("option", { name: "K11-B" }));
    m.duplicate.mockRejectedValueOnce(new BusinessApiError(404, "ERR_NOT_FOUND", "Không tìm thấy lớp."));
    fireEvent.click(submit);
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledWith("a1", { class_id: "c2" }));
    expect(await screen.findByText("Không tìm thấy lớp hoặc bạn không quản lý lớp này.")).toBeTruthy();

    m.duplicate.mockResolvedValueOnce({
      assignment: { id: "a9" } as never,
      test_case_count: 10,
      hidden_test_case_count: 4,
    });
    fireEvent.click(submit);
    expect(await screen.findByText("Đã tạo bản nháp ở K11-B (10 test case, 4 test ẩn).")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở bản nháp" }).getAttribute("href")).toBe("/teacher/assignments/a9?tab=settings");
  });
});

describe("Chi tiết bài — người chỉ xem (can_write=false trên /stats)", () => {
  it("đầu trang không có Sửa đề / Chấm nhanh; Cài đặt chỉ có thông báo", async () => {
    m.getRoster.mockResolvedValue(roster([], { counts: { awaiting_finalization: 3 } }));
    setup("?tab=settings", { assignment: { ...stats().assignment, can_write: false } });
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sửa đề" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Chấm nhanh/ })).toBeNull();
    expect(await screen.findByText(/Bạn chỉ xem được bài này/)).toBeTruthy();
  });

  it("vắng can_write (backend cũ): giữ nút Sửa đề như trước", async () => {
    setup();
    expect((await screen.findByRole("link", { name: "Sửa đề" })).getAttribute("href")).toBe("/teacher/assignments/a1/edit");
  });
});
