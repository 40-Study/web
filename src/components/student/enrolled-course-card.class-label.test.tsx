import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EnrolledCourseCard } from "./enrolled-course-card";
import type { EnrolledCourse } from "@/types/course";

const course = {
  id: "c1",
  slug: "toan-9",
  title: "Toán 9",
  thumbnail: "",
  progress: 10,
  completedLessons: 1,
  totalLessons: 10,
  enrolledAt: "2026-11-01T00:00:00Z",
  watchedSeconds: 0,
} as unknown as EnrolledCourse;

describe("EnrolledCourseCard — lớp của học viên", () => {
  it("đã vào lớp: hiện tên lớp", () => {
    render(<EnrolledCourseCard course={course} classLabel={{ kind: "member", name: "Lớp tối thứ 2" }} />);
    expect(screen.getByText("Lớp: Lớp tối thứ 2")).toBeTruthy();
    expect(screen.queryByText("Chờ xếp lớp")).toBeNull();
  });

  it("khoá có lớp mà chưa được xếp: badge 'Chờ xếp lớp'", () => {
    render(<EnrolledCourseCard course={course} classLabel={{ kind: "pending" }} />);
    expect(screen.getByText("Chờ xếp lớp")).toBeTruthy();
  });

  it("khoá không có lớp: không hiện gì thêm", () => {
    render(<EnrolledCourseCard course={course} classLabel={null} />);
    expect(screen.queryByText("Chờ xếp lớp")).toBeNull();
    expect(screen.queryByText(/^Lớp:/)).toBeNull();
  });
});

describe("EnrolledCourseCard — hình thức học", () => {
  it("có hình thức học thì hiện nhãn; backend chưa gửi (undefined) thì không đoán", () => {
    const { rerender } = render(<EnrolledCourseCard course={{ ...course, deliveryMode: "cohort" }} classLabel={null} />);
    expect(screen.getByTestId("course-delivery-mode-badge").textContent).toBe("Học theo lớp");
    rerender(<EnrolledCourseCard course={course} classLabel={null} />);
    expect(screen.queryByTestId("course-delivery-mode-badge")).toBeNull();
  });
});
