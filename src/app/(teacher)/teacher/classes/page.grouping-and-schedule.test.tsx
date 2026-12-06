/**
 * Bố cục danh sách lớp giảng viên: tab trạng thái có đếm, nhóm theo khoá, lịch tuần + buổi tới từ MỘT request
 * /me/timetable, khối "Hôm nay", tìm không khớp, "+ Tạo lớp" dẫn tới trang khoá.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { addDays, format } from "date-fns";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import TeacherClassesPage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const today = new Date();
const tomorrow = addDays(today, 1);
const CLASSES = [
  { id: "c-react", name: "ReactJS K12", status: "active", course_id: "crs-react", student_count: 2, max_students: 25, teacher_count: 1 },
  { id: "c-next", name: "NextJS K3", status: "active", course_id: "crs-react", student_count: 5, teacher_count: 2 },
  { id: "c-org", name: "Lớp danh bạ ABC", status: "active", course_id: "crs-foreign", organization_id: "org-1" },
  { id: "c-old", name: "Flutter K5", status: "active", is_ended: true, course_id: "crs-react" },
];
const ENTRIES = [
  // Lịch lặp thứ của ngày mai cho ReactJS K12 → "Buổi tới: Ngày mai 19:00–21:00".
  { schedule_id: "s-1", class_id: "c-react", class_name: "ReactJS K12", day_of_week: tomorrow.getDay(), start_time: "19:00", end_time: "21:00", status: "active", room: "P.301" },
  // Buổi riêng hôm nay của NextJS K3.
  { session_id: "ss-1", class_id: "c-next", class_name: "NextJS K3", day_of_week: today.getDay(), date: format(today, "yyyy-MM-dd"), start_time: "00:00", end_time: "23:59", status: "scheduled" },
];

function routeApi(entries: unknown[] = ENTRIES) {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/classes/me") return envelope({ classes: CLASSES });
    if (url === "/courses/mine") return envelope({ courses: [{ id: "crs-react", title: "React + Next.js", delivery_mode: "cohort" }], total: 1 });
    if (url === "/me/timetable") return envelope({ entries, cancelled_occurrences: [] });
    return envelope({});
  });
}
// Thẻ lớp tìm qua link tên lớp (khối Hôm nay cũng ghi tên lớp, nhưng không phải link).
const card = (name: string) => screen.getByRole("link", { name }).closest("li") as HTMLElement;

beforeEach(() => resetMockApi());

describe("/teacher/classes — bố cục mới", () => {
  it("tab trạng thái có đếm, mặc định 'Đang dạy'; tóm tắt số lớp ở đầu trang", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    expect(screen.getByText("3 lớp đang dạy · 1 lớp đã kết thúc")).toBeTruthy();
    const teaching = screen.getByRole("button", { name: /^Đang dạy/ });
    expect(teaching.getAttribute("aria-pressed")).toBe("true");
    expect(teaching.textContent).toContain("3");
    expect(screen.getByRole("button", { name: /^Nháp/ }).textContent).toContain("0");
    expect(screen.queryByText("Flutter K5")).toBeNull();
  });

  it("nhóm theo khoá (tên khoá + 'Mở khoá học'); lớp gắn khoá lạ của tổ chức vào nhóm tổ chức, không lộ id", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    const courseGroup = screen.getByRole("region", { name: "React + Next.js" });
    expect(within(courseGroup).getByText("ReactJS K12")).toBeTruthy();
    expect(within(courseGroup).getByText("NextJS K3")).toBeTruthy();
    expect(within(courseGroup).getByRole("link", { name: /Mở khoá học/ }).getAttribute("href")).toBe("/teacher/courses/crs-react");
    const orgGroup = screen.getByRole("region", { name: "Lớp của Tổ chức" });
    expect(within(orgGroup).getByText("Lớp danh bạ ABC")).toBeTruthy();
    expect(within(orgGroup).queryByRole("link", { name: /Mở khoá học/ })).toBeNull();
    expect(screen.queryByText(/crs-foreign|org-1/)).toBeNull();
  });

  it("thẻ có lịch tuần + buổi tới; lớp chưa có buổi thì nhắc tạo lịch (đúng phạm vi 2 tuần); chỉ 1 request timetable", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    const react = card("ReactJS K12");
    await waitFor(() => expect(react.textContent).toContain("Buổi tới: Ngày mai 19:00–21:00"));
    expect(react.textContent).toContain("2 / 25 học viên");
    expect(react.textContent).not.toContain("giảng viên");
    expect(react.textContent).toMatch(/T[2-7]|CN/);
    expect(react.textContent).toContain("19:00–21:00");
    expect(react.textContent).toContain("P.301");
    expect(card("NextJS K3").textContent).toContain("5 học viên · 2 giảng viên");

    const org = card("Lớp danh bạ ABC");
    expect(org.textContent).toContain("Chưa có buổi học trong 2 tuần tới.");
    expect(within(org).getByRole("link", { name: "Tạo lịch học" }).getAttribute("href")).toBe("/teacher/classes/c-org?tab=schedule");
    expect(within(react).getByRole("link", { name: "Quản lý lớp" }).getAttribute("href")).toBe("/teacher/classes/c-react");

    const timetableCalls = mockApi.get.mock.calls.filter(([url]) => url === "/me/timetable");
    expect(timetableCalls).toHaveLength(1);
  });

  it("khối Hôm nay liệt kê buổi trong ngày với nút Điểm danh; không có buổi nào thì ẩn", async () => {
    routeApi();
    const first = renderWithProviders(<TeacherClassesPage />);
    const today = await screen.findByRole("region", { name: /^Hôm nay/ });
    expect(within(today).getByText("NextJS K3")).toBeTruthy();
    expect(within(today).getByRole("link", { name: /Điểm danh/ }).getAttribute("href")).toBe("/teacher/classes/c-next/attendance");
    expect(within(today).getByRole("link", { name: "Xem lịch giảng dạy" }).getAttribute("href")).toBe("/teacher/schedule");
    first.unmount();

    // Mục timetable thiếu class_name: dòng Hôm nay lấy tên lớp từ /classes/me, không để trống.
    routeApi([{ ...ENTRIES[1], class_name: "" }]);
    const second = renderWithProviders(<TeacherClassesPage />);
    const noName = await screen.findByRole("region", { name: /^Hôm nay/ });
    expect(within(noName).getByText("NextJS K3")).toBeTruthy();
    second.unmount();

    routeApi([]);
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    expect(screen.queryByRole("region", { name: /^Hôm nay/ })).toBeNull();
  });

  it("tìm không dấu; không khớp thì báo 'Không có lớp nào khớp' và 'Xoá bộ lọc' trả lại danh sách", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    const search = screen.getByRole("searchbox", { name: "Tìm lớp theo tên" });
    fireEvent.change(search, { target: { value: "lop danh ba" } });
    expect(screen.getByText("Lớp danh bạ ABC")).toBeTruthy();
    expect(screen.queryByText("ReactJS K12")).toBeNull();

    fireEvent.change(search, { target: { value: "không có lớp này" } });
    expect(screen.getByText("Không có lớp nào khớp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    expect(screen.getByText("ReactJS K12")).toBeTruthy();
  });

  it("'+ Tạo lớp' mở hộp chọn khoá, chọn khoá thì hiện form tạo lớp ngay trong hộp", async () => {
    routeApi();
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByText("ReactJS K12");
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /React \+ Next\.js/ }));
    expect(within(screen.getByRole("dialog")).getByPlaceholderText("VD: Lớp A - K67")).toBeTruthy();
  });
});

describe("/teacher/classes — tiêu đề nhóm dồn hàng và link chạm được", () => {
  it("nhóm 1 lớp dồn chung hàng: tiêu đề cao cố định (tên 1 dòng, link dòng dưới); link 'Mở khoá học' ≥ 32px (44px mobile)", async () => {
    mockApi.get.mockImplementation(async (url: string) => {
      if (url === "/classes/me")
        return envelope({
          classes: [
            { id: "a", name: "Lớp A", status: "active", course_id: "crs-a" },
            { id: "b", name: "Lớp B", status: "active", course_id: "crs-b" },
          ],
        });
      if (url === "/courses/mine")
        return envelope({ courses: [{ id: "crs-a", title: "Một khoá có tên rất dài để xuống dòng ở cột hẹp" }, { id: "crs-b", title: "Ngắn" }], total: 2 });
      if (url === "/me/timetable") return envelope({ entries: [], cancelled_occurrences: [] });
      return envelope({});
    });
    renderWithProviders(<TeacherClassesPage />);
    await screen.findByRole("link", { name: "Lớp A" });
    const headers = screen.getAllByTestId("class-group-header");
    expect(headers).toHaveLength(2);
    for (const h of headers) {
      expect(h.className).toContain("min-h-[4.75rem]");
      expect(h.className).toContain("sm:min-h-[3.75rem]");
      expect(h.querySelector("h2")?.className).toContain("truncate");
    }
    for (const link of screen.getAllByRole("link", { name: /Mở khoá học/ })) {
      expect(link.className).toContain("min-h-[44px]");
      expect(link.className).toContain("sm:min-h-8");
    }
  });
});
