/**
 * A1 "Việc cần làm": nhóm việc (ẩn nhóm trống), thao tác tại dòng — duyệt / từ chối gia hạn, nhắc nộp (kể cả 409
 * REMINDER_COOLDOWN), cho 0 điểm có xác nhận + hoàn tác, chốt hàng loạt luôn xem trước rồi mới ghi.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { assignmentItem, todo } from "@/test/assignment-manage-fixtures";
import { BusinessApiError } from "@/services/business-request";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), promise: vi.fn() } }));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: {
    getTodo: vi.fn(),
    approveExtension: vi.fn(),
    rejectExtension: vi.fn(),
    remind: vi.fn(),
    zeroGrades: vi.fn(),
    undoZeroGrades: vi.fn(),
    finalizeGrades: vi.fn(),
    regrade: vi.fn(),
    extend: vi.fn(),
    publish: vi.fn(),
  },
}));

import { toast } from "sonner";
import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { TodoView } from "./todo-view";

const m = vi.mocked(svc);

const fullTodo = todo({
  badge_count: 5,
  pending_extensions: {
    count: 1,
    items: [
      {
        request_id: "r1",
        assignment_id: "a1",
        assignment_title: "Two Pointers cơ bản",
        class_name: "K12-A",
        student_id: "s9",
        student_name: "Nguyễn Gia Bảo",
        reason: "Em bị sốt",
        requested_days: 1,
        requested_until: "2099-12-06T16:59:00Z",
        created_at: "2026-12-04T00:30:00Z",
      },
    ],
  },
  awaiting_finalization: { count: 1, items: [assignmentItem()] },
  overdue_missing: {
    count: 1,
    items: [assignmentItem({ id: "a2", title: "Đệ quy cơ bản", status: "past_due", unresolved_missing_count: 2, student_count: 28 })],
  },
  due_soon: { count: 0, items: [] },
  stuck_submissions: { count: 0, items: [] },
  unpublished: { count: 0, items: [] },
});

function renderTodo() {
  return renderWithProviders(<TodoView scope="me" onShowAll={vi.fn()} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  m.getTodo.mockResolvedValue(fullTodo);
});

describe("TodoView — nhóm việc", () => {
  it("hiện nhóm có việc, ẩn nhóm trống, tổng việc = badge_count", async () => {
    renderTodo();
    expect(await screen.findByRole("heading", { name: /Gia hạn chờ duyệt/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Chờ chốt điểm/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Quá hạn, còn học viên chưa nộp/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /Sắp hết hạn/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: /Nháp và hẹn giờ/ })).toBeNull();
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.textContent === "5 việc đang chờ")).toBeTruthy();
    expect(m.getTodo).toHaveBeenCalledWith({ scope: "me" });
    // Tên học viên mở hồ sơ học viên.
    expect(screen.getByRole("link", { name: "Nguyễn Gia Bảo" }).getAttribute("href")).toBe("/teacher/students/s9");
  });

  it("không còn việc: một dòng + đường sang Tất cả bài tập", async () => {
    m.getTodo.mockResolvedValue(todo());
    const onShowAll = vi.fn();
    renderWithProviders(<TodoView scope="me" onShowAll={onShowAll} />);
    expect(await screen.findByText("Không còn việc cần làm.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem tất cả bài tập" }));
    expect(onShowAll).toHaveBeenCalled();
  });

  it("scope=org bị 403: nói rõ và cho quay về việc của tôi", async () => {
    m.getTodo.mockRejectedValue(new BusinessApiError(403, "ERR_FORBIDDEN", "forbidden"));
    const onScopeForbidden = vi.fn();
    renderWithProviders(<TodoView scope="org" onShowAll={vi.fn()} onScopeForbidden={onScopeForbidden} />);
    expect(await screen.findByText(/Chỉ chủ của tổ chức đang chọn/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem việc của tôi" }));
    expect(onScopeForbidden).toHaveBeenCalled();
  });
});

describe("TodoView — thao tác tại dòng", () => {
  it("duyệt gia hạn", async () => {
    m.approveExtension.mockResolvedValue({
      id: "r1",
      assignment_id: "a1",
      student_id: "s9",
      reason: "",
      requested_days: 1,
      status: "approved",
      approved_until: "2026-12-06T16:59:00Z",
      created_at: "",
    });
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt gia hạn cho Nguyễn Gia Bảo" }));
    await waitFor(() => expect(m.approveExtension).toHaveBeenCalledWith("r1", {}));
    expect(await screen.findByText("Đã duyệt gia hạn cho Nguyễn Gia Bảo đến 06/12, 23:59.")).toBeTruthy();
  });

  it("từ chối gia hạn; lỗi EXTENSION_REQUEST_NOT_PENDING nói bằng tiếng Việt", async () => {
    m.rejectExtension.mockRejectedValue(new BusinessApiError(409, "EXTENSION_REQUEST_NOT_PENDING", "request is not pending"));
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối gia hạn của Nguyễn Gia Bảo" }));
    await waitFor(() => expect(m.rejectExtension).toHaveBeenCalledWith("r1", {}));
    expect(await screen.findByText(/Yêu cầu gia hạn này đã được xử lý/)).toBeTruthy();
  });

  it("nhắc nộp: báo số đã nhắc và số đang trong cooldown", async () => {
    m.remind.mockResolvedValue({
      reminded: ["s1", "s2"],
      skipped: [{ student_id: "s3", reason: "cooldown", next_allowed_at: "2026-12-05T01:00:00Z" }],
      cooldown_hours: 24,
    });
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Nhắc nộp Đệ quy cơ bản" }));
    await waitFor(() => expect(m.remind).toHaveBeenCalledWith("a2", {}));
    const status = await screen.findByText(/Đã nhắc 2 học viên\./);
    expect(status.textContent).toContain("1 học viên vừa được nhắc trong 24 giờ qua, nhắc lại được từ 05/12, 08:00.");
  });

  it("nhắc nộp bị 409 REMINDER_COOLDOWN: hiện thời điểm được nhắc lại", async () => {
    m.remind.mockRejectedValue(
      new BusinessApiError(409, "REMINDER_COOLDOWN", "cooldown", undefined, undefined, {
        code: "REMINDER_COOLDOWN",
        next_allowed_at: "2026-12-05T01:00:00Z",
      })
    );
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Nhắc nộp Đệ quy cơ bản" }));
    expect(await screen.findByText("Đã nhắc trong 24 giờ qua. Nhắc lại được từ 05/12, 08:00.")).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith("Đã nhắc trong 24 giờ qua. Nhắc lại được từ 05/12, 08:00.");
  });

  it("cho 0 điểm: hỏi xác nhận, rồi hoàn tác đúng những học viên vừa bị cho 0", async () => {
    m.zeroGrades.mockResolvedValue({ affected: ["s1", "s2"], skipped: [{ student_id: "s3", reason: "extension_active" }] });
    m.undoZeroGrades.mockResolvedValue({ affected: ["s1", "s2"], skipped: [] });
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/2 học viên chưa nộp của “Đệ quy cơ bản”/)).toBeTruthy();
    expect(m.zeroGrades).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cho 0 điểm" }));
    await waitFor(() => expect(m.zeroGrades).toHaveBeenCalledWith("a2", {}));
    expect(await screen.findByText(/Đã cho 0 điểm 2 học viên \(chưa chốt\)\. Bỏ qua 1: 1 đang có gia hạn riêng\./)).toBeTruthy();
    expect(screen.getByText(/Có thể hoàn tác ở tab “Chưa nộp”/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
    await waitFor(() => expect(m.undoZeroGrades).toHaveBeenCalledWith("a2", ["s1", "s2"]));
    expect(await screen.findByText("Đã hoàn tác điểm 0 của 2 học viên.")).toBeTruthy();
  });

  it("hoàn tác từ toast vẫn chạy khi dòng đã biến mất; báo cả học viên bị bỏ qua", async () => {
    m.zeroGrades.mockResolvedValue({ affected: ["s1", "s2"], skipped: [] });
    m.undoZeroGrades.mockResolvedValue({ affected: ["s1"], skipped: [{ student_id: "s2", reason: "grade_final" }] });
    const { unmount } = renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cho 0 điểm" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const [, options] = vi.mocked(toast.success).mock.calls[0] as unknown as [string, { duration: number; action: { onClick: () => void } }];
    expect(options.duration).toBe(10_000);

    unmount();
    options.action.onClick();
    await waitFor(() => expect(m.undoZeroGrades).toHaveBeenCalledWith("a2", ["s1", "s2"]));
    const [promise, messages] = vi.mocked(toast.promise).mock.calls[0] as unknown as [
      Promise<unknown>,
      { success: (r: unknown) => string },
    ];
    expect(messages.success(await promise)).toBe("Đã hoàn tác điểm 0 của 1 học viên. Bỏ qua 1: 1 điểm đã chốt.");
  });

  it("cho 0 điểm khi chưa hết hạn: ASSIGNMENT_NOT_OVERDUE", async () => {
    m.zeroGrades.mockRejectedValue(new BusinessApiError(409, "ASSIGNMENT_NOT_OVERDUE", "not overdue"));
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Cho 0 điểm học viên chưa nộp Đệ quy cơ bản" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cho 0 điểm" }));
    expect(await screen.findByText(/vẫn còn nhận bài/)).toBeTruthy();
  });

  it("chốt hàng loạt: xem trước (dry_run) rồi mới ghi khi xác nhận", async () => {
    const preview = {
      dry_run: true,
      items: [
        { student_id: "s1", student_name: "Hoàng Minh Khôi", submission_id: "x1", auto_score: 100, score: 10, max_score: 10, action: "create" as const },
        { student_id: "s2", student_name: "Ngô Thanh Tâm", submission_id: "x2", auto_score: 100, score: 9.5, max_score: 10, action: "keep_manual" as const },
      ],
      finalized: 2,
      created: 1,
      kept_manual: 1,
      replaced_auto_zero: 0,
      skipped: [{ student_id: "s3", reason: "not_accepted" }],
    };
    m.finalizeGrades.mockImplementation(async (_id, body) => ({ ...preview, dry_run: body.dry_run }));
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Chốt hàng loạt Two Pointers cơ bản" }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(m.finalizeGrades).toHaveBeenCalledWith("a1", { mode: "accepted", dry_run: true }));
    expect(await within(dialog).findByText("Hoàng Minh Khôi")).toBeTruthy();
    expect(within(dialog).getByText("Giữ điểm đã nhập tay")).toBeTruthy();
    expect(within(dialog).getByText(/bỏ qua 1 \(1 chưa đạt hết test\)/)).toBeTruthy();
    expect(m.finalizeGrades).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Chốt điểm 2 học viên" }));
    // Ghi đúng những học viên vừa xem trước.
    await waitFor(() =>
      expect(m.finalizeGrades).toHaveBeenLastCalledWith("a1", { mode: "accepted", student_ids: ["s1", "s2"], dry_run: false })
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("Đã chốt điểm 2 học viên")));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("chốt hàng loạt bài tự luận: cột Máy chấm hiện — thay vì 0", async () => {
    m.getTodo.mockResolvedValue(
      todo({ badge_count: 1, awaiting_finalization: { count: 1, items: [assignmentItem({ id: "e1", title: "Tự luận chương 3", kind: "essay" })] } })
    );
    m.finalizeGrades.mockResolvedValue({
      dry_run: true,
      items: [{ student_id: "s1", student_name: "Hoàng Minh Khôi", submission_id: "x1", auto_score: 0, score: 8, max_score: 10, action: "keep_manual" as const }],
      finalized: 1,
      created: 0,
      kept_manual: 1,
      replaced_auto_zero: 0,
      skipped: [],
    });
    renderTodo();
    fireEvent.click(await screen.findByRole("button", { name: "Chốt hàng loạt Tự luận chương 3" }));
    const dialog = await screen.findByRole("dialog");
    const row = (await within(dialog).findByText("Hoàng Minh Khôi")).closest("tr") as HTMLElement;
    const cells = within(row).getAllByRole("cell");
    expect(cells[1].textContent).toBe("—");
    expect(within(dialog).queryByText("0/10")).toBeNull();
  });

  it("bài nháp: Giao ngay có xác nhận rồi gọi publish; sắp hạn nhắc theo số học viên; bài kẹt có Chấm tay", async () => {
    m.getTodo.mockResolvedValue(
      todo({
        badge_count: 1,
        unpublished: { count: 1, items: [assignmentItem({ id: "d1", title: "Bản nháp DP", status: "draft", is_published: false })] },
        due_soon: { count: 1, items: [assignmentItem({ id: "a3", title: "Sắp hạn", not_submitted_count: 4 })] },
        stuck_submissions: { count: 1, items: [assignmentItem({ id: "a4", title: "Bài kẹt", judge_error_count: 1 })] },
      })
    );
    m.publish.mockResolvedValue({} as never);
    renderTodo();
    expect(await screen.findByRole("button", { name: "Nhắc 4 học viên chưa nộp Sắp hạn" })).toBeTruthy();
    expect(screen.getByText("Nhắc 4 học viên")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Chấm tay bài nộp Bài kẹt" }).getAttribute("href")).toBe("/teacher/assignments/a4/submissions");
    expect(screen.getByRole("link", { name: "Sửa đề Bản nháp DP" }).getAttribute("href")).toBe("/teacher/assignments/d1/edit");

    fireEvent.click(screen.getByRole("button", { name: "Giao ngay Bản nháp DP" }));
    const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
    expect(m.publish).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Giao ngay" }));
    await waitFor(() => expect(m.publish).toHaveBeenCalledWith("d1"));
    expect(await screen.findByText("Đã giao “Bản nháp DP”.")).toBeTruthy();
  });
});
