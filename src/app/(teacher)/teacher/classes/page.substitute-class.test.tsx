/**
 * Lớp chỉ dạy thay trong /classes/me (`teacher_role: "substitute"`, backend chỉ trả khi cửa sổ dạy thay đang mở): thẻ lớp
 * chỉ đọc có nhãn "Dạy thay" và một link "Xem lớp" (không "Quản lý lớp", không "Điểm danh", không nhắc tạo lịch); buổi hôm
 * nay của lớp đó trong khối "Hôm nay" vẫn là buổi dạy thay (nhãn, không link điểm danh), như khi lớp chưa có trong danh sách.
 */
import { screen, within } from "@testing-library/react";
import { format } from "date-fns";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import TeacherClassesPage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const today = new Date();
const CLASSES = [
  { id: "c-own", name: "Python K1", status: "active", course_id: "crs-1", teacher_role: "primary", can_manage: true, student_count: 3 },
  { id: "c-sub", name: "Toán K9", status: "active", course_id: "crs-1", teacher_role: "substitute", student_count: 20 },
  // Dạy thay buổi sắp tới, cửa sổ chưa mở: dòng tối giản, trang lớp còn 404.
  {
    id: "c-later", name: "Hoá K8", course_id: "crs-1", course_name: "Khoá 1", teacher_role: "substitute",
    can_manage: false, can_assign_teachers: false, access_opens_at: "2099-01-01T08:00:00+07:00",
  },
];
const todayAt = (classId: string, className: string, id: string) => ({
  session_id: id, class_id: classId, class_name: className, day_of_week: today.getDay(), date: format(today, "yyyy-MM-dd"),
  start_time: "00:00", end_time: "23:59", status: "scheduled",
});

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/classes/me") return envelope({ classes: CLASSES });
    if (url === "/courses/mine") return envelope({ courses: [{ id: "crs-1", title: "Khoá 1", delivery_mode: "cohort" }], total: 1 });
    if (url === "/me/timetable") {
      return envelope({
        entries: [todayAt("c-own", "Python K1", "ss-own"), todayAt("c-sub", "Toán K9", "ss-sub"), todayAt("c-later", "Hoá K8", "ss-later")],
        cancelled_occurrences: [],
      });
    }
    return envelope({});
  });
});

const card = (name: string) => screen.getByRole("link", { name }).closest("li") as HTMLElement;

describe("/teacher/classes — lớp chỉ dạy thay", () => {
  it("thẻ lớp dạy thay chỉ đọc: nhãn Dạy thay, link Xem lớp, không quản lý/điểm danh", async () => {
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "Toán K9" });

    const sub = within(card("Toán K9"));
    expect(sub.getByText("Dạy thay")).toBeTruthy();
    expect(sub.getByRole("link", { name: "Xem lớp" }).getAttribute("href")).toBe("/teacher/classes/c-sub");
    expect(sub.queryByRole("link", { name: "Quản lý lớp" })).toBeNull();
    expect(sub.queryByRole("link", { name: /Điểm danh/ })).toBeNull();
    expect(sub.queryByText("Tạo lịch học")).toBeNull();

    const own = within(card("Python K1"));
    expect(own.queryByText("Dạy thay")).toBeNull();
    expect(own.getByRole("link", { name: "Quản lý lớp" })).toBeTruthy();
    expect(own.getByRole("link", { name: /Điểm danh/ })).toBeTruthy();
  });

  it("khối Hôm nay: buổi của lớp dạy thay không có link điểm danh, buổi của lớp mình thì có", async () => {
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "Toán K9" });
    const attendanceLinks = screen
      .getAllByRole("link", { name: /Điểm danh/ })
      .map((a) => a.getAttribute("href"));
    expect(attendanceLinks).not.toContain("/teacher/classes/c-sub/attendance");
    expect(attendanceLinks).toContain("/teacher/classes/c-own/attendance");
    expect(attendanceLinks).not.toContain("/teacher/classes/c-later/attendance");
    // Nhãn "Dạy thay": một trên thẻ lớp Toán K9, hai ở khối Hôm nay (Toán K9 và Hoá K8).
    expect(screen.getAllByText("Dạy thay").length).toBe(3);
  });

  it("dòng dạy thay chưa mở cửa sổ (access_opens_at) không thành thẻ lớp và không có link vào lớp", async () => {
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "Toán K9" });
    expect(screen.queryByRole("link", { name: "Hoá K8" })).toBeNull();
    expect(document.querySelector('a[href^="/teacher/classes/c-later"]')).toBeNull();
  });
});
