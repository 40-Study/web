import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TeacherClassCreateDialog } from "./teacher-class-create-dialog";

const setup = (courses: { id: string; title: string; delivery_mode?: string }[]) =>
  render(<TeacherClassCreateDialog open onOpenChange={vi.fn()} courses={courses} />);

describe("TeacherClassCreateDialog: chỉ khoá học theo lớp mới mở lớp", () => {
  it("chỉ liệt kê khoá cohort, bỏ khoá tự học (kể cả thiếu delivery_mode)", () => {
    setup([
      { id: "a", title: "Khoá lớp A", delivery_mode: "cohort" },
      { id: "b", title: "Khoá tự học B", delivery_mode: "self_paced" },
      { id: "c", title: "Khoá cũ C" },
    ]);
    expect(screen.getByRole("link", { name: /Khoá lớp A/ }).getAttribute("href")).toBe("/teacher/courses/a");
    expect(screen.queryByText("Khoá tự học B")).toBeNull();
    expect(screen.queryByText("Khoá cũ C")).toBeNull();
  });

  it("chỉ có khoá tự học: nhắc đổi sang 'Học theo lớp', dẫn về danh sách khoá", () => {
    setup([{ id: "b", title: "Khoá tự học B", delivery_mode: "self_paced" }]);
    expect(screen.getByText(/đổi Hình thức học sang "Học theo lớp"/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đến danh sách khoá học" }).getAttribute("href")).toBe("/teacher/courses");
  });

  it("chưa có khoá nào: vẫn mời tạo khoá học", () => {
    setup([]);
    expect(screen.getByRole("link", { name: "Tạo khoá học" })).toBeTruthy();
  });
});
