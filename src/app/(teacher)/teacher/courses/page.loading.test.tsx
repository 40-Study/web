/** /teacher/courses lúc đang tải: giữ tiêu đề + nút tạo, hiện khung chờ; "Không có khoá học" chỉ sau khi tải xong. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let query: { data: unknown; isLoading: boolean; isError: boolean };

vi.mock("@/hooks/queries/use-courses", () => ({
  useMyCourses: () => ({ ...query, error: null, refetch: vi.fn() }),
  useDeleteCourse: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// eslint-disable-next-line import/first
import TeacherCoursesPage from "./page";

describe("/teacher/courses — đang tải", () => {
  it("khung chờ + tiêu đề + nút tạo; chưa có tab đếm hay câu rỗng", () => {
    query = { data: undefined, isLoading: true, isError: false };
    render(<TeacherCoursesPage />);
    expect(screen.getByRole("status").textContent).toContain("Đang tải khoá học");
    expect(screen.getByRole("heading", { name: "Khoá học của tôi" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Tạo khoá học mới/ })).toBeTruthy();
    expect(screen.queryByText(/Không có khoá học/)).toBeNull();
    expect(screen.queryByText(/\(0\)/)).toBeNull();
  });

  it("tải xong rỗng: mới hiện empty state", () => {
    query = { data: [], isLoading: false, isError: false };
    render(<TeacherCoursesPage />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Không có khoá học đang xuất bản")).toBeTruthy();
  });
});
