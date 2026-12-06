import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CheckoutSuccessPage from "./page";
import type { OrderItem } from "@/services/order.service";

const state = vi.hoisted(() => ({ items: [] as unknown[], refetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams({ order_id: "order-1" }) }));
vi.mock("@/hooks/queries/use-orders", () => ({
  useOrder: () => ({
    data: { id: "order-1", status: "completed", total_amount: 500000, order_number: "ORD-1", items: state.items },
    isLoading: false,
    isError: false,
    refetch: state.refetch,
  }),
}));

const item = (over: Partial<OrderItem>): OrderItem => ({
  id: "i1",
  course_id: "c1",
  course_name: "Toán 9",
  price: 500000,
  discount_amount: 0,
  final_price: 500000,
  ...over,
});

const LEARN_NOW = "Bạn có thể bắt đầu học ngay";

describe("Trang thanh toán thành công: kết quả xếp lớp theo từng khoá", () => {
  beforeEach(() => {
    state.items = [];
    state.refetch.mockReset();
  });

  it("assigned: nêu lớp, buổi đầu tiên và nút Vào lớp", () => {
    state.items = [
      item({ class_id: "cl-1", class_name: "Lớp tối", class_placement: "assigned", first_session_at: "2026-12-10T12:00:00Z" }),
    ];
    render(<CheckoutSuccessPage />);
    const text = screen.getByText(/Bạn đã vào lớp Lớp tối/).textContent ?? "";
    expect(text).toContain("buổi đầu tiên");
    expect(text).toContain("10/12/2026");
    expect(screen.getByRole("link", { name: "Vào lớp" }).getAttribute("href")).toBe("/my-classes/cl-1");
    expect(screen.queryByText(new RegExp(LEARN_NOW))).toBeNull();
  });

  it("reassigned: giải thích lớp đã chọn đầy và lớp mới", () => {
    state.items = [item({ class_id: "cl-2", class_name: "Lớp sáng", class_placement: "reassigned", first_session_at: null })];
    render(<CheckoutSuccessPage />);
    const text = screen.getByText(/Lớp bạn chọn đã đầy/).textContent ?? "";
    expect(text).toContain("Lớp sáng");
    expect(text).not.toContain("buổi đầu tiên");
    expect(screen.getByRole("link", { name: "Vào lớp" }).getAttribute("href")).toBe("/my-classes/cl-2");
  });

  it("pending: chờ xếp lớp, không hứa học ngay, không có nút Vào lớp", () => {
    state.items = [item({ class_id: null, class_name: null, class_placement: "pending" })];
    render(<CheckoutSuccessPage />);
    expect(screen.getByText(/Đang chờ xếp lớp, giáo viên sẽ liên hệ/)).toBeTruthy();
    expect(screen.queryByText(new RegExp(LEARN_NOW))).toBeNull();
    expect(screen.queryByRole("link", { name: "Vào lớp" })).toBeNull();
  });

  it("khoá tự học / backend cũ (không có class_placement): giữ câu cũ", () => {
    state.items = [item({})];
    render(<CheckoutSuccessPage />);
    expect(screen.getByText(new RegExp(LEARN_NOW))).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Vào lớp" })).toBeNull();
    expect(screen.queryByText(/chờ xếp lớp/)).toBeNull();
  });

  it("pending vừa thanh toán: tải lại đơn định kỳ để lấy kết quả xếp lớp", () => {
    vi.useFakeTimers();
    try {
      state.items = [item({ class_placement: "pending" })];
      render(<CheckoutSuccessPage />);
      expect(state.refetch).not.toHaveBeenCalled();
      vi.advanceTimersByTime(3000);
      expect(state.refetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("đã xếp lớp (assigned): không tải lại", () => {
    vi.useFakeTimers();
    try {
      state.items = [item({ class_id: "cl-1", class_name: "Lớp tối", class_placement: "assigned" })];
      render(<CheckoutSuccessPage />);
      vi.advanceTimersByTime(10000);
      expect(state.refetch).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
