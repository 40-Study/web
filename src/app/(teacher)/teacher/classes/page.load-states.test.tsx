/**
 * Danh sách lớp khi dữ liệu phụ chưa về hoặc lỗi: không nói "chưa có buổi" khi lịch đang tải hay tải lỗi; hộp tạo lớp
 * không nói "chưa có khoá" khi khoá đang tải; buổi dạy thay ở khối Hôm nay không có nút Điểm danh.
 */
import { fireEvent, screen, within } from "@testing-library/react";
import { format } from "date-fns";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import TeacherClassesPage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const CLASSES = [{ id: "c-1", name: "ReactJS K12", status: "active", course_id: "crs-1", student_count: 2 }];
const never = () => new Promise(() => {});
type Handler = () => Promise<unknown>;

function routeApi(over: { courses?: Handler; timetable?: Handler } = {}) {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/classes/me") return envelope({ classes: CLASSES });
    if (url === "/courses/mine") return over.courses ? over.courses() : envelope({ courses: [{ id: "crs-1", title: "React" }], total: 1 });
    if (url === "/me/timetable") return over.timetable ? over.timetable() : envelope({ entries: [], cancelled_occurrences: [] });
    return envelope({});
  });
}
const card = () => screen.getByRole("link", { name: "ReactJS K12" }).closest("li") as HTMLElement;

beforeEach(() => resetMockApi());

describe("/teacher/classes — trạng thái tải của dữ liệu phụ", () => {
  it("lịch đang tải: thẻ không báo 'Chưa có buổi học'", async () => {
    routeApi({ timetable: never });
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "ReactJS K12" });
    expect(card().textContent).not.toContain("Chưa có buổi học");
  });

  it("lịch tải lỗi: thẻ báo không tải được lịch, không báo 'Chưa có buổi học'", async () => {
    routeApi({ timetable: () => Promise.reject(new Error("boom")) });
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("Không tải được lịch của lớp.");
    expect(card().textContent).not.toContain("Chưa có buổi học");
  });

  it("lịch tải xong, lớp không có buổi: mới báo 'Chưa có buổi học trong 2 tuần tới'", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    expect(await screen.findByText(/Chưa có buổi học trong 2 tuần tới/)).toBeTruthy();
  });

  it("khoá đang tải: chưa dựng nhóm (skeleton), không có thẻ nằm tạm ở 'Lớp khác'", async () => {
    routeApi({ courses: never });
    renderWithProviders(<TeacherClassesPage />);
    // Đợi /classes/me về rồi mới kiểm.
    await vi.waitFor(() => expect(mockApi.get.mock.calls.some(([u]) => u === "/classes/me")).toBe(true));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole("link", { name: "ReactJS K12" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Lớp khác" })).toBeNull();
    expect(document.querySelector("[aria-busy=true]")).not.toBeNull();
  });

  it("hộp '+ Tạo lớp' khi khoá đang tải: báo đang tải, không nói 'Bạn cần tạo khoá học trước'", async () => {
    routeApi({ courses: never });
    renderWithProviders(<TeacherClassesPage />);
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Đang tải khoá học của bạn");
    expect(dialog.textContent).not.toContain("Bạn cần tạo khoá học trước");
  });

  it("chưa có khoá nào: hộp tạo lớp dẫn thẳng tới trang tạo khoá học", async () => {
    routeApi({ courses: async () => envelope({ courses: [], total: 0 }) });
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "ReactJS K12" });
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("link", { name: "Tạo khoá học" }).getAttribute("href")).toBe("/teacher/courses/create");
  });

  it("Hôm nay: buổi dạy thay (lớp không có trong /classes/me) ghi 'Dạy thay', không có nút Điểm danh", async () => {
    const today = format(new Date(), "yyyy-MM-dd");
    const day = new Date().getDay();
    const entry = (classId: string, name: string) => ({
      session_id: `s-${classId}`, class_id: classId, class_name: name, day_of_week: day, date: today,
      start_time: "00:00", end_time: "23:59", status: "scheduled",
    });
    routeApi({
      timetable: async () => envelope({ entries: [entry("c-1", "ReactJS K12"), entry("c-other", "Lớp của GV khác")], cancelled_occurrences: [] }),
    });
    renderWithProviders(<TeacherClassesPage />);
    const block = await screen.findByRole("region", { name: /^Hôm nay/ });
    const substitute = within(block).getByText("Lớp của GV khác").closest("li") as HTMLElement;
    expect(within(substitute).getByText("Dạy thay")).toBeTruthy();
    expect(within(substitute).queryByRole("link", { name: /Điểm danh/ })).toBeNull();
    const own = within(block).getByText("ReactJS K12").closest("li") as HTMLElement;
    expect(within(own).getByRole("link", { name: /Điểm danh/ }).getAttribute("href")).toBe("/teacher/classes/c-1/attendance");
  });
});
