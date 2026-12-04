/** /teacher/students: "Cần chú ý" là mặc định; ?view=list đọc bằng useSearchParams ngay lần render đầu. */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const listStudents = vi.hoisted(() => vi.fn());
const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  usePathname: () => "/teacher/students",
}));

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, listStudents } };
});
vi.mock("@/components/teacher/student-insights/attention-view", () => ({ AttentionView: () => <p>attention-view</p> }));
vi.mock("@/components/teacher/student-insights/student-list-view", () => ({ StudentListView: () => <p>list-view</p> }));

// eslint-disable-next-line import/first
import TeacherStudentsPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = "";
  listStudents.mockImplementation(async (p: { alert_level?: string }) => ({
    items: [],
    total: p.alert_level === "any" ? 6 : 82,
    page: 1,
    page_size: 1,
  }));
});

describe("/teacher/students", () => {
  it("mặc định tab Cần chú ý kèm số học viên; có lối vào Ngưỡng cảnh báo", async () => {
    renderWithQuery(<TeacherStudentsPage />);
    const tab = screen.getByRole("tab", { name: /Cần chú ý/ });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(tab.textContent).toContain("6"));
    expect(screen.getByText("attention-view")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ngưỡng cảnh báo/ }).getAttribute("href")).toBe("/teacher/students/thresholds");
    expect(screen.queryByRole("button", { name: /Xuất CSV/ })).toBeNull();
  });

  it("tên tab đọc rõ số: \"Cần chú ý, 6 lượt học viên\"", async () => {
    renderWithQuery(<TeacherStudentsPage />);
    expect(await screen.findByRole("tab", { name: "Cần chú ý, 6 lượt học viên" })).toBeTruthy();
  });

  it("tab Danh sách: cập nhật ?view=list qua router.replace", async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherStudentsPage />);
    await user.click(screen.getByRole("tab", { name: "Danh sách học viên" }));
    expect(screen.getByText("list-view")).toBeTruthy();
    expect(nav.replace).toHaveBeenCalledWith("/teacher/students?view=list", { scroll: false });
    expect(await screen.findByText(/82 lượt học viên trong các lớp bạn phụ trách/)).toBeTruthy();
  });

  it("?view=list mở thẳng tab danh sách ngay lần render đầu (không render tab Cần chú ý trước)", () => {
    nav.search = "view=list";
    renderWithQuery(<TeacherStudentsPage />);
    expect(screen.getByRole("tab", { name: "Danh sách học viên" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("attention-view")).toBeNull();
  });
});
