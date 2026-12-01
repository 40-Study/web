/** Danh sách khoá của giáo viên hiện nhãn hình thức học (contract course-delivery-mode, Web mục 4). */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/queries/use-courses", () => ({
  useMyCourses: () => ({
    data: [
      { id: "c-cohort", title: "QA-Khoa theo lop", status: "published", total_students: 1, delivery_mode: "cohort" },
      { id: "c-self", title: "QA-Khoa tu hoc", status: "published", total_students: 1, delivery_mode: "self_paced" },
      { id: "c-old", title: "QA-Khoa backend cu", status: "published", total_students: 1 },
    ],
    isLoading: false,
  }),
  useDeleteCourse: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// eslint-disable-next-line import/first
import TeacherCoursesPage from "./page";

describe("/teacher/courses — nhãn hình thức học", () => {
  it("mỗi thẻ khoá có đúng một nhãn; thiếu trường (backend cũ) là Tự học", () => {
    render(<TeacherCoursesPage />);
    const badges = screen.getAllByTestId("course-delivery-mode-badge").map((b) => b.textContent);
    expect(badges).toEqual(["Học theo lớp", "Tự học", "Tự học"]);
  });
});
