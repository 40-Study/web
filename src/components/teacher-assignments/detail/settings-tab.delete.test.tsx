/**
 * Cài đặt: "Sửa đề" mở màn sửa; "Xoá bài tập" có xác nhận, xoá xong về danh sách, 409 ERR_ASSIGNMENT_HAS_SUBMISSIONS nói rõ.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { BusinessApiError } from "@/services/business-request";
import type { TeacherAssignmentRef } from "@/services/assignment-manage.service";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: nav.replace, push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/hooks/queries/use-classes", () => ({ useMyClasses: () => ({ data: [] }) }));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { remove: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { DELETE_HAS_SUBMISSIONS_MESSAGE, SettingsTab } from "./settings-tab";
import { QueryClient } from "@tanstack/react-query";
import { assignmentManageKeys } from "@/hooks/queries/use-assignment-manage";
import { assignmentKeys } from "@/hooks/queries/use-assignments";
import { gradeKeys } from "@/hooks/queries/use-grades";

const m = vi.mocked(svc);
const ref: TeacherAssignmentRef = { id: "a1", title: "Two Pointers cơ bản", type: "homework", kind: "code", status: "open", class_id: "c1" };

function confirmDelete() {
  fireEvent.click(screen.getByRole("button", { name: "Xoá bài tập" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xoá bài tập" }));
}

beforeEach(() => vi.clearAllMocks());

describe("Cài đặt — sửa đề / xoá bài", () => {
  it("có “Sửa đề” trỏ tới màn sửa", () => {
    renderWithProviders(<SettingsTab assignment={ref} />);
    expect(screen.getByRole("link", { name: "Sửa đề" }).getAttribute("href")).toBe("/teacher/assignments/a1/edit");
  });

  it("xoá thành công → về danh sách", async () => {
    m.remove.mockResolvedValue(null);
    renderWithProviders(<SettingsTab assignment={ref} />);
    confirmDelete();
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith("a1"));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments?tab=all"));
  });

  it("xoá xong: làm mới sổ điểm; bỏ cache chi tiết / thống kê của bài khi trang gỡ (không phải trước)", async () => {
    m.remove.mockResolvedValue(null);
    // gcTime vô hạn: dữ liệu không có observer vẫn ở lại để kiểm tra (client test mặc định gcTime 0).
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    queryClient.setQueryData(assignmentManageKeys.stats("a1"), { id: "a1" });
    queryClient.setQueryData(assignmentKeys.detail("a1"), { id: "a1" });
    queryClient.setQueryData(gradeKeys.all, { x: 1 });
    const { unmount } = renderWithProviders(<SettingsTab assignment={ref} />, { queryClient });
    confirmDelete();
    await waitFor(() => expect(nav.replace).toHaveBeenCalled());
    expect(queryClient.getQueryState(gradeKeys.all)?.isInvalidated).toBe(true);
    // Còn gắn: chưa bỏ (tránh gọi lại thành 404 trong lúc chuyển trang).
    expect(queryClient.getQueryData(assignmentManageKeys.stats("a1"))).toBeTruthy();
    unmount();
    expect(queryClient.getQueryData(assignmentManageKeys.stats("a1"))).toBeUndefined();
    expect(queryClient.getQueryData(assignmentKeys.detail("a1"))).toBeUndefined();
  });

  it("đã có bài nộp: nút xoá bị khoá kèm lý do", () => {
    renderWithProviders(<SettingsTab assignment={ref} submittedCount={3} />);
    const button = screen.getByRole("button", { name: "Xoá bài tập" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-describedby")).toBe("settings-delete-blocked");
    expect(screen.getByText(/Đã có 3 học viên nộp bài nên không xoá được/)).toBeTruthy();
  });

  it("link công bố ở Khoá → Lớp → Buổi chỉ cho bản nháp, không cho bài hẹn giờ", () => {
    const { unmount } = renderWithProviders(<SettingsTab assignment={{ ...ref, status: "draft" }} />);
    expect(screen.getByRole("link", { name: "Công bố ở Khoá → Lớp → Buổi" })).toBeTruthy();
    unmount();
    renderWithProviders(<SettingsTab assignment={{ ...ref, status: "scheduled" }} />);
    expect(screen.queryByRole("link", { name: /Khoá → Lớp → Buổi/ })).toBeNull();
  });

  it("can_write=false: không có mục ghi nào, chỉ thông báo + xem bài nộp", () => {
    renderWithProviders(<SettingsTab assignment={{ ...ref, can_write: false }} />);
    expect(screen.getByRole("note").textContent).toMatch(/Bạn chỉ xem được bài này/);
    for (const name of [/Sửa đề/, /Nhân bản/, /Đóng nhận bài/, /Chấm lại/, /Xoá bài tập/, /Áp dụng/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
    expect(screen.queryByRole("heading", { name: /Gia hạn chung|Đề bài|Xoá bài tập/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Mở trang bài nộp" })).toBeTruthy();
  });

  it("409 ERR_ASSIGNMENT_HAS_SUBMISSIONS: nói rõ, không chuyển trang", async () => {
    m.remove.mockRejectedValue(new BusinessApiError(409, "ERR_ASSIGNMENT_HAS_SUBMISSIONS", "assignment has submissions"));
    renderWithProviders(<SettingsTab assignment={ref} />);
    confirmDelete();
    expect(await screen.findByText(DELETE_HAS_SUBMISSIONS_MESSAGE)).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});
