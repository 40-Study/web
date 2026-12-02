/**
 * QA6 S6-06: thẻ bài đã nộp/đã chấm vẫn ghi "Quá hạn, còn nộp muộn" cạnh "Đã chấm 10/10", và nhãn trạng thái
 * bị bẻ thành hai dòng trong pill. Bài CHƯA nộp quá hạn vẫn phải nhắc còn nộp muộn được.
 */

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/my-assignments",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const end = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
const base = { description: "", language: ["python"], is_published: true, end_time: end, allow_late_submission: true, max_late_days: 7, grace_period_minutes: 0 };
const ASSIGNMENTS = [
  { ...base, id: "a-graded", title: "Bài đã chấm", my_submission: { id: "s1", status: "graded", score: 10, max_score: 10 } },
  { ...base, id: "a-late", title: "Bài chưa nộp" },
];

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: ASSIGNMENTS, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { user?: { id: string } }) => unknown) => selector({ user: { id: "student-1" } }),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/services/livestream-classroom.service", () => ({
  livestreamClassroomService: { listSessions: vi.fn(), getAssignments: vi.fn() },
}));

// eslint-disable-next-line import/first
import MyAssignmentsPage from "./page";

describe("/my-assignments — bài đã nộp quá hạn", () => {
  it("chỉ bài chưa nộp (tab Cần làm) mới ghi 'Quá hạn, còn nộp muộn'; bài đã chấm (tab Đã nộp) chỉ ghi mốc hạn", () => {
    nav.search = "";
    const todo = render(<MyAssignmentsPage />);
    const rows = screen.getAllByRole("listitem");
    expect(rows.filter((li) => /Quá hạn, còn nộp muộn/.test(li.textContent ?? ""))).toHaveLength(1);
    expect(screen.getByText("Bài chưa nộp")).toBeTruthy();
    expect(screen.queryByText("Bài đã chấm")).toBeNull();
    todo.unmount();

    nav.search = "tab=submitted";
    render(<MyAssignmentsPage />);
    const graded = screen.getByText("Bài đã chấm").closest("li") as HTMLElement;
    expect(graded.textContent).toContain("Đã chấm 10/10");
    expect(graded.textContent).not.toContain("Quá hạn");
    expect(graded.textContent).toContain("Hạn:");
  });

  it("nhãn 'Đã chấm 10/10' không được bẻ dòng trong pill", () => {
    nav.search = "tab=submitted";
    render(<MyAssignmentsPage />);
    const pill = screen.getByText("Đã chấm 10/10");
    expect(pill.className).toContain("whitespace-nowrap");
    expect(pill.className).toContain("shrink-0");
  });

  // Bản cũ có thêm hai nút phân trang luôn bị khoá (một trang duy nhất); bố cục mới bỏ chúng, giữ nút lưới/danh sách.
  it("nút chuyển lưới/danh sách có tên truy cập", () => {
    render(<MyAssignmentsPage />);
    expect(screen.getByRole("button", { name: "Xem dạng lưới" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xem dạng danh sách" })).toBeTruthy();
  });
});
