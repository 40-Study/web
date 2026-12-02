/**
 * QA7 S7-05: bài chấm thủ công (auto_grade=false) không chạy test nên không được ghi "Giới hạn Ns/test". Bố cục mới bỏ giới
 * hạn chạy test khỏi danh sách (chỉ còn trong màn làm bài code), nên mọi dòng đều không ghi, kể cả bài tự chấm.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const future = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString();
const base = { description: "", is_published: true, end_time: future, allow_late_submission: false, max_late_days: 0, grace_period_minutes: 0, time_limit: 2 };
const ASSIGNMENTS = [
  { ...base, id: "a-dart", title: "Bài Dart", language: ["dart"], auto_grade: false },
  { ...base, id: "a-py", title: "Bài Python", language: ["python"], auto_grade: true },
  { ...base, id: "a-old", title: "Bài backend cũ", language: ["python"] },
];

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: ASSIGNMENTS, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { user?: { id: string } }) => unknown) => selector({ user: { id: "student-1" } }),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));

// eslint-disable-next-line import/first
import MyAssignmentsPage from "./page";

describe("/my-assignments — chấm thủ công (S7-05)", () => {
  it("không dòng nào ghi 'Giới hạn Ns/test', dù bài tự chấm, chấm thủ công hay backend cũ", () => {
    render(<MyAssignmentsPage />);
    expect(screen.getByText("Bài Dart")).toBeTruthy();
    expect(screen.getByText("Bài Python")).toBeTruthy();
    expect(screen.getByText("Bài backend cũ")).toBeTruthy();
    expect(screen.queryByText(/Giới hạn/)).toBeNull();
  });
});
