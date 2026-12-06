import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CheckoutModal } from "./checkout-modal";
import type { CourseDetail } from "@/types/course";
import type { OpenClass } from "@/services/open-class.service";

vi.mock("./voucher-input", () => ({ VoucherInput: () => null }));

const course = {
  id: "c1",
  title: "Toán 9",
  thumbnail: "https://example.com/t.jpg",
  price: 500000,
  instructor: { name: "Cô Lan" },
} as unknown as CourseDetail;

const openClass: OpenClass = {
  id: "cl-1",
  name: "Lớp tối thứ 2",
  max_students: 20,
  student_count: 5,
  seats_left: 15,
  is_full: false,
  teachers: [],
  schedules: [{ day_of_week: 1, start_time: "19:00:00", end_time: "21:00:00", room: "A1" }],
  next_session: { date: "2026-12-14", start_time: "19:00", end_time: "21:00" },
  is_member: false,
};

const renderModal = (selectedClass?: { name: string; openClass?: OpenClass | null } | null) =>
  render(<CheckoutModal open onOpenChange={vi.fn()} course={course} selectedClass={selectedClass} />);

describe("CheckoutModal: xác nhận lớp của khoá học theo lớp", () => {
  it("hiện tên lớp, lịch tuần và buổi tới", () => {
    renderModal({ name: openClass.name, openClass });
    const summary = screen.getByTestId("checkout-class-summary").textContent ?? "";
    expect(summary).toContain("Lớp: Lớp tối thứ 2");
    expect(summary).toContain("Thứ 2, 19:00–21:00 · Phòng A1");
    expect(summary).toContain("Buổi tới: Thứ 2, 14/12/2026 · 19:00–21:00");
  });

  it("chưa có chi tiết lớp: vẫn hiện tên lớp", () => {
    renderModal({ name: "Lớp tối thứ 2" });
    expect(screen.getByTestId("checkout-class-summary").textContent).toContain("Lớp: Lớp tối thứ 2");
  });

  it("khoá tự học: không hiện khối lớp", () => {
    renderModal(null);
    expect(screen.queryByTestId("checkout-class-summary")).toBeNull();
  });
});
