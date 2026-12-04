/** /teacher/students: "Cần chú ý" là mặc định; tab danh sách giữ Xuất CSV cũ (mã HS, phụ huynh, SĐT). */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const listStudents = vi.hoisted(() => vi.fn());
const getMyStudents = vi.hoisted(() => vi.fn());
const downloadCsv = vi.hoisted(() => vi.fn());

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, listStudents } };
});
vi.mock("@/services/teacher.service", () => ({ teacherService: { getMyStudents } }));
vi.mock("@/lib/csv-export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/csv-export")>()),
  downloadCsv,
}));
vi.mock("@/components/teacher/student-insights/attention-view", () => ({ AttentionView: () => <p>attention-view</p> }));
vi.mock("@/components/teacher/student-insights/student-list-view", () => ({ StudentListView: () => <p>list-view</p> }));

// eslint-disable-next-line import/first
import TeacherStudentsPage from "./page";

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/teacher/students");
  listStudents.mockImplementation(async (p: { alert_level?: string }) => ({
    items: [],
    total: p.alert_level === "any" ? 6 : 82,
    page: 1,
    page_size: 1,
  }));
  getMyStudents.mockResolvedValue([
    { id: "s1", name: "Long", student_id: "HS-1", parent_name: "Hùng", parent_phone: "0901", course_name: "C++", status: "active" },
  ]);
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

  it("tab Danh sách: cập nhật ?view=list và xuất CSV như trước", async () => {
    const user = userEvent.setup();
    renderWithQuery(<TeacherStudentsPage />);
    await user.click(screen.getByRole("tab", { name: "Danh sách học viên" }));
    expect(screen.getByText("list-view")).toBeTruthy();
    expect(window.location.search).toBe("?view=list");
    await user.click(screen.getByRole("button", { name: /Xuất CSV/ }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
    const [name, csv] = downloadCsv.mock.calls[0];
    expect(name).toBe("teacher-students.csv");
    expect(csv).toContain("HS-1");
    expect(csv).toContain("0901");
  });

  it("?view=list mở thẳng tab danh sách", async () => {
    window.history.replaceState(null, "", "/teacher/students?view=list");
    renderWithQuery(<TeacherStudentsPage />);
    await waitFor(() => expect(screen.getByRole("tab", { name: "Danh sách học viên" }).getAttribute("aria-selected")).toBe("true"));
  });
});
