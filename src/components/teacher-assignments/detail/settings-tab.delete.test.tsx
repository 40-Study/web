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

  it("409 ERR_ASSIGNMENT_HAS_SUBMISSIONS: nói rõ, không chuyển trang", async () => {
    m.remove.mockRejectedValue(new BusinessApiError(409, "ERR_ASSIGNMENT_HAS_SUBMISSIONS", "assignment has submissions"));
    renderWithProviders(<SettingsTab assignment={ref} />);
    confirmDelete();
    expect(await screen.findByText(DELETE_HAS_SUBMISSIONS_MESSAGE)).toBeTruthy();
    expect(nav.replace).not.toHaveBeenCalled();
  });
});
