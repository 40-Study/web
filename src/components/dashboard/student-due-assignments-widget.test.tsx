/**
 * Widget "Bài tập cần làm": quá hạn còn nộp muộn lên đầu kèm nhãn, hạn theo ngày tương đối, tối đa 4 dòng + "+ N bài
 * nữa", bỏ qua bài có hạn hỏng, và chỉ tự báo "Thử lại" khi trang chứa không báo (`reportStale`).
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assignment, query, type Src } from "./student-today-widget.test-fixtures";

let assignments: Src;
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => query(assignments) }));

import { StudentDueAssignmentsList } from "./student-due-assignments-widget";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 VN
});
afterEach(() => vi.useRealTimers());

const late = assignment({ id: "late", title: "Bài trễ", end_time: "2026-12-01T10:00:00Z", allow_late_submission: true, max_late_days: 3 });
const later = (i: number) => assignment({ id: `b${i}`, title: `Bài ${i}`, end_time: `2026-12-0${3 + i}T10:00:00Z` });

describe("StudentDueAssignmentsList", () => {
  it("quá hạn còn nộp muộn đứng đầu với nhãn; hạn ghi theo ngày; quá 4 bài thì '+ N bài nữa'", () => {
    assignments = { data: [later(1), later(2), late, later(3), later(4)] };
    render(<StudentDueAssignmentsList />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0].textContent).toContain("Bài trễ");
    expect(items[0].textContent).toContain("Quá hạn, còn nộp muộn");
    expect(screen.getByText("Quá hạn")).toBeTruthy();
    expect(items[1].textContent).toContain("Hạn");
    expect(screen.getByRole("link", { name: "+ 1 bài nữa" }).getAttribute("href")).toBe("/my-assignments");
  });

  it("bài có end_time hỏng không làm sập widget", () => {
    assignments = { data: [assignment({ id: "bad", title: "Hạn hỏng", end_time: "nope" }), later(1)] };
    render(<StudentDueAssignmentsList />);
    expect(screen.getByText("Bài 1")).toBeTruthy();
  });

  it("refetch nền lỗi còn cache: tự báo khi reportStale, im khi trang chứa đã báo", () => {
    assignments = { data: [later(1)], isError: true };
    const { unmount } = render(<StudentDueAssignmentsList />);
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
    unmount();
    render(<StudentDueAssignmentsList reportStale={false} />);
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.getByText("Bài 1")).toBeTruthy();
  });

  it("lỗi lần đầu: 'Thử lại' cao 44px trên mobile", () => {
    assignments = { data: undefined, isError: true };
    render(<StudentDueAssignmentsList reportStale={false} />);
    expect(screen.getByRole("button", { name: "Thử lại" }).className).toContain("min-h-[44px]");
  });
});
