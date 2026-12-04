/**
 * G8: tab Bài tập lọc theo `?status=` (backend #13) và mở chi tiết (dto.ParentChildAssignmentDetailDto).
 */
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { ChildAssignmentsSection } from "./child-assignments-section";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import type { ChildAssignmentDetail } from "@/services/parent-dashboard.service";

const row = (id: string, title: string, status: string) => ({
  id,
  title,
  type: "code",
  difficulty: "easy",
  due_date: "2026-11-20T16:59:00Z",
  status,
  test_cases_passed: 0,
  total_test_cases: 0,
  submission_count: status === "completed" ? 1 : 0,
});

const stats = { total_assignments: 2, completed: 1, in_progress: 0, not_started: 0, overdue: 1 };

const detail: ChildAssignmentDetail = {
  id: "a2",
  title: "Mảng 2 chiều",
  description: "Viết hàm cộng ma trận.",
  due_date: "2026-11-20T16:59:00Z",
  attachments: [],
  class_id: "k1",
  class_name: "Go K12",
  teacher_name: "Cô Lan",
  status: "completed",
  submission: { status: "accepted", submitted_at: "2026-11-19T02:00:00Z", score: 9, max_score: 10, feedback: "Tốt", graded_at: "2026-11-19T05:00:00Z" },
};

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockImplementation((url: string, cfg?: { params?: { status?: string } }) => {
    if (url.endsWith("/assignments/a2")) return Promise.resolve(envelope(detail));
    const all = [row("a1", "Quá hạn A", "overdue"), row("a2", "Mảng 2 chiều", "completed")];
    const items = cfg?.params?.status ? all.filter((a) => a.status === cfg.params?.status) : all;
    return Promise.resolve(envelope({ assignments: items, stats, total: items.length, page: 1, page_size: 20 }));
  });
});

describe("ChildAssignmentsSection", () => {
  it("lọc theo trạng thái gửi ?status= và chỉ hiện bài khớp", async () => {
    renderWithProviders(<ChildAssignmentsSection childId="c1" canViewGrades />);
    await screen.findByText("Quá hạn A");
    await userEvent.click(screen.getByLabelText("Lọc theo trạng thái"));
    await userEvent.click(screen.getByRole("option", { name: "Hoàn thành" }));
    await screen.findByText("Mảng 2 chiều");
    expect(screen.queryByText("Quá hạn A")).toBeNull();
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/assignments", {
      params: { page: 1, page_size: 20, status: "completed" },
    });
  });

  it("bấm một bài mở chi tiết: đề, hạn, kết quả chấm, điểm và nhận xét", async () => {
    renderWithProviders(<ChildAssignmentsSection childId="c1" canViewGrades />);
    fireEvent.click(await screen.findByRole("button", { name: /Mảng 2 chiều/ }));
    expect(await screen.findByRole("heading", { name: "Mảng 2 chiều" })).toBeTruthy();
    expect(screen.getByText("Viết hàm cộng ma trận.")).toBeTruthy();
    expect(screen.getByText("Đạt toàn bộ test")).toBeTruthy();
    expect(screen.getByText("9/10")).toBeTruthy();
    expect(screen.getByText("Tốt")).toBeTruthy();
    // Hạn 20/11 16:59 UTC = 20/11 23:59 giờ VN.
    expect(screen.getByText(/Hạn nộp 20\/11\/2026 23:59/)).toBeTruthy();
  });

  it("phụ huynh không có quyền xem điểm thì không hiện điểm/nhận xét", async () => {
    renderWithProviders(<ChildAssignmentsSection childId="c1" canViewGrades={false} />);
    fireEvent.click(await screen.findByRole("button", { name: /Mảng 2 chiều/ }));
    expect(await screen.findByText("Bạn chưa được cấp quyền xem điểm")).toBeTruthy();
    expect(screen.queryByText("Tốt")).toBeNull();
  });
});
