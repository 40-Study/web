import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CourseDeliveryModeBadge } from "./course-delivery-mode-badge";
import { CourseDetailHeader } from "./course-detail-header";
import type { CourseDetail } from "@/types/course";

describe("CourseDeliveryModeBadge", () => {
  it.each([
    ["self_paced", "Tự học"],
    ["cohort", "Học theo lớp"],
    [undefined, "Tự học"],
    [null, "Tự học"],
    ["hybrid", "Tự học"],
  ])("%s -> %s", (mode, label) => {
    render(<CourseDeliveryModeBadge mode={mode} />);
    expect(screen.getByTestId("course-delivery-mode-badge").textContent).toBe(label);
  });
});

describe("CourseDetailHeader — badge hình thức học", () => {
  const course = {
    id: "c1", title: "Khoá A", slug: "khoa-a", description: "Mô tả", price: 499000, studentCount: 1,
    language: "Tiếng Việt", rating: 0, reviewCount: 0, category: { id: "k", name: "Cat", slug: "cat" },
  } as unknown as CourseDetail;

  it("khoá học theo lớp hiện 'Học theo lớp'", () => {
    render(<CourseDetailHeader course={{ ...course, deliveryMode: "cohort" }} isEnrolled />);
    expect(screen.getByTestId("course-delivery-mode-badge").textContent).toBe("Học theo lớp");
  });

  it("khoá tự học và khoá thiếu trường (backend cũ) hiện 'Tự học'", () => {
    const { rerender } = render(<CourseDetailHeader course={{ ...course, deliveryMode: "self_paced" }} isEnrolled />);
    expect(screen.getByTestId("course-delivery-mode-badge").textContent).toBe("Tự học");
    rerender(<CourseDetailHeader course={course} isEnrolled />);
    expect(screen.getByTestId("course-delivery-mode-badge").textContent).toBe("Tự học");
  });
});
