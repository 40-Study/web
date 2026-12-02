/**
 * QA2 Q2-06: /teacher/classes trả 404 — lớp chỉ vào được từ chi tiết khoá học. Trang này liệt kê
 * mọi lớp giảng viên phụ trách (GET /classes/me) và dẫn tới trang quản lý / điểm danh của từng lớp.
 */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import TeacherClassesPage from "./page";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

/** Trả lời theo URL: trang gọi thêm /courses/mine (tên nhóm) và /me/timetable (lịch, buổi tới) ngoài /classes/me. */
function routeApi(classes: unknown[], extra: { courses?: unknown[]; entries?: unknown[] } = {}) {
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/classes/me") return envelope({ classes });
    if (url === "/courses/mine") return envelope({ courses: extra.courses ?? [], total: extra.courses?.length ?? 0 });
    if (url === "/me/timetable") return envelope({ entries: extra.entries ?? [], cancelled_occurrences: [] });
    return envelope({});
  });
}

const card = (name: string) => screen.getByText(name).closest("li") as HTMLElement;
const tab = (label: RegExp) => screen.getByRole("button", { name: label });

beforeEach(() => resetMockApi());

describe("TeacherClassesPage", () => {
  it("liệt kê lớp của giảng viên với trạng thái, sĩ số và liên kết quản lý / điểm danh", async () => {
    routeApi(
      [
        { id: "cls-1", name: "Lớp Go sáng T2", status: "active", student_count: 12, teacher_count: 2, course_id: "crs-1" },
        { id: "cls-2", name: "Lớp nháp", status: "draft", student_count: 0, teacher_count: 1 },
      ],
      { courses: [{ id: "crs-1", title: "Lập trình Go" }] },
    );
    renderWithProviders(<TeacherClassesPage />);

    expect(await screen.findByText("Lớp Go sáng T2")).toBeTruthy();
    expect(within(card("Lớp Go sáng T2")).getByText("Đang hoạt động")).toBeTruthy();
    expect(screen.getByText(/12 học viên/)).toBeTruthy();

    const manage = screen.getByRole("link", { name: /Lớp Go sáng T2/ });
    expect(manage.getAttribute("href")).toBe("/teacher/classes/cls-1");
    const attendance = screen.getAllByRole("link", { name: /Điểm danh/ })[0];
    expect(attendance.getAttribute("href")).toBe("/teacher/classes/cls-1/attendance");
    // Link khoá học chuyển từ thẻ lên tiêu đề nhóm khoá.
    expect(screen.getByRole("link", { name: /Mở khoá học/ }).getAttribute("href")).toBe("/teacher/courses/crs-1");

    // Lớp nháp nằm ở tab "Nháp" (mặc định chỉ hiện lớp đang dạy).
    fireEvent.click(tab(/^Nháp/));
    expect(within(card("Lớp nháp")).getByText("Nháp")).toBeTruthy();
  });

  // QA-B-12: lớp đã qua ngày kết thúc (backend trả is_ended) từng vẫn ghi "Đang hoạt động".
  it("lớp backend báo is_ended: ghi 'Đã kết thúc'; thiếu trường thì giữ nhãn cũ", async () => {
    routeApi([
      { id: "cls-1", name: "Flutter K5", status: "active", is_ended: true, student_count: 1, teacher_count: 1 },
      { id: "cls-2", name: "React K12", status: "active", student_count: 2, teacher_count: 1 },
    ]);
    renderWithProviders(<TeacherClassesPage />);

    const running = (await screen.findByText("React K12")).closest("li") as HTMLElement;
    expect(running.textContent).toContain("Đang hoạt động");
    // Lớp đã kết thúc không đứng chung với lớp đang dạy: nằm ở tab "Đã kết thúc".
    expect(screen.queryByText("Flutter K5")).toBeNull();
    fireEvent.click(tab(/^Đã kết thúc/));
    const ended = card("Flutter K5");
    expect(ended.textContent).toContain("Đã kết thúc");
    expect(ended.textContent).not.toContain("Đang hoạt động");
  });

  it("chưa có lớp nào: hiện trạng thái rỗng, không phải trang trắng", async () => {
    routeApi([]);
    renderWithProviders(<TeacherClassesPage />);
    expect(await screen.findByText(/Bạn chưa có lớp nào/)).toBeTruthy();
  });

  it("lỗi tải: báo lỗi và có nút Thử lại gọi lại API (không quay mãi)", async () => {
    routeApi([{ id: "cls-1", name: "Lớp hồi phục", status: "active", student_count: 1, teacher_count: 1 }]);
    const routed = mockApi.get.getMockImplementation()!;
    let failedOnce = false;
    mockApi.get.mockImplementation(async (url: string, ...rest: unknown[]) => {
      if (url === "/classes/me" && !failedOnce) {
        failedOnce = true;
        throw new Error("boom");
      }
      return routed(url, ...rest);
    });
    renderWithProviders(<TeacherClassesPage />);

    const retry = await screen.findByRole("button", { name: "Thử lại" });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText("Lớp hồi phục")).toBeTruthy());
  });

  it("Q3-15: mỗi lớp có nhãn nguồn: 'Cá nhân' khi không có organization_id, nhãn tổ chức khi có", async () => {
    routeApi([
      { id: "cls-1", name: "Lớp cá nhân", status: "active" },
      { id: "cls-2", name: "Lớp tổ chức", status: "active", organization_id: "org-1" },
    ]);
    renderWithProviders(<TeacherClassesPage />);

    await screen.findByText("Lớp cá nhân");
    // Đếm trong thẻ lớp (bộ lọc nguồn cũng có mục "Cá nhân"/"Tổ chức").
    expect(within(card("Lớp cá nhân")).getAllByText("Cá nhân")).toHaveLength(1);
    // Chưa tra được tên tổ chức (chưa đăng nhập trong test): nhãn chung "Tổ chức", không bao giờ là UUID.
    expect(within(card("Lớp tổ chức")).getAllByText("Tổ chức")).toHaveLength(1);
    // Lớp tổ chức không mang nhãn "Cá nhân".
    expect(within(card("Lớp tổ chức")).queryByText("Cá nhân")).toBeNull();
    expect(screen.queryByText("org-1")).toBeNull();
  });
});
