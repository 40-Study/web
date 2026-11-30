/**
 * Chọn lớp ở sidebar trang khoá học (contract class-selection, Web mục 1):
 * - khoá có lớp còn chỗ mà chưa chọn: khoá thêm giỏ / mua ngay / đăng ký miễn phí, nêu lý do;
 * - đã chọn: add-to-cart gửi class_id, Mua ngay gửi class_selections;
 * - lớp vừa hết chỗ lúc tạo đơn (409 CLASS_FULL): đóng modal, báo tên lớp, key mới.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseDetailSidebar } from "./course-detail-sidebar";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError } from "@/lib/errors";
import type { CourseDetail } from "@/types/course";
import type { CreateOrderDTO, Order } from "@/services/order.service";

vi.mock("@/services/order.service", () => ({
  orderService: {
    createOrder: vi.fn(),
    getMyOrders: vi.fn(),
    getOrder: vi.fn(),
    cancelOrder: vi.fn(),
    createPaymentIntent: vi.fn(),
    getPaymentStatus: vi.fn(),
    checkPayment: vi.fn(),
  },
}));
vi.mock("@/services/cart.service", () => ({
  cartService: {
    getCart: vi.fn().mockResolvedValue({ items: [], total: 0, total_item: 0 }),
    addToCart: vi.fn().mockResolvedValue({ id: "ci-1", course_id: "course-1" }),
    isInCart: vi.fn().mockResolvedValue(false),
    removeFromCart: vi.fn(),
    clearCart: vi.fn(),
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import { orderService } from "@/services/order.service";
import { cartService } from "@/services/cart.service";
import { toast } from "sonner";

const course: CourseDetail = {
  id: "course-1",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  title: "Toán lớp 9",
  slug: "toan-lop-9",
  description: "Mô tả",
  thumbnail: "https://example.com/t.jpg",
  price: 500000,
  rating: 0,
  reviewCount: 0,
  studentCount: 0,
  instructor: { id: "i1", name: "GV" },
  category: { id: "cat", name: "Toán", slug: "toan" },
  level: "beginner",
  language: "Tiếng Việt",
  duration: 60,
  lessonCount: 2,
  learningOutcomes: [],
  sections: [],
  reviews: [],
  ratingDistribution: {},
};

type Selection = { classId: string | null; className?: string; required: boolean };

function renderSidebar(classSelection: Selection | undefined, over: { price?: number; onEnroll?: () => void } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  render(
    <QueryClientProvider client={qc}>
      <CourseDetailSidebar
        course={{ ...course, price: over.price ?? course.price }}
        isEnrolled={false}
        progress={0}
        onEnroll={over.onEnroll ?? vi.fn()}
        onStartLearning={vi.fn()}
        onTrial={vi.fn()}
        classSelection={classSelection}
      />
    </QueryClientProvider>
  );
  return { invalidate };
}

const buyNow = () => screen.getByRole("button", { name: "Mua ngay" }) as HTMLButtonElement;
const addToCart = () => screen.getByRole("button", { name: /Thêm vào giỏ hàng/ }) as HTMLButtonElement;

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    hasHydrated: true,
    sessionStatus: "authenticated",
    user: { id: "user-1", email: "s@demo.com", name: "S" },
  });
  vi.mocked(toast.error).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.getState().clearServerSession();
  vi.mocked(orderService.createOrder).mockReset();
  vi.mocked(cartService.addToCart).mockClear();
});

describe("chưa chọn lớp mà khoá có lớp còn chỗ", () => {
  it("khoá Thêm giỏ + Mua ngay, nêu lý do và trỏ aria-describedby tới nó", () => {
    renderSidebar({ classId: null, required: true });
    const reason = document.getElementById("class-pick-reason");
    expect(reason?.textContent).toContain("Chọn một lớp");
    expect(reason?.querySelector("a")?.getAttribute("href")).toBe("#class-picker");
    expect(buyNow().disabled).toBe(true);
    expect(addToCart().disabled).toBe(true);
    expect(buyNow().getAttribute("aria-describedby")).toBe("class-pick-reason");
  });

  it("khoá luôn nút Mua ngay của thanh mua trên mobile", () => {
    // Thanh mua chỉ hiện khi thẻ giá còn nằm dưới màn hình (jsdom mặc định top = 0, tức đang hiện).
    vi.stubGlobal("innerHeight", 800);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 2000 } as DOMRect);
    renderSidebar({ classId: null, required: true });
    const mobileBar = screen.getByTestId("mobile-buy-bar");
    expect((mobileBar.querySelector("button") as HTMLButtonElement).disabled).toBe(true);
  });

  it("khoá nút 'Đăng ký miễn phí' của khoá 0đ", () => {
    const onEnroll = vi.fn();
    renderSidebar({ classId: null, required: true }, { price: 0, onEnroll });
    const enroll = screen.getByRole("button", { name: "Đăng ký miễn phí" }) as HTMLButtonElement;
    expect(enroll.disabled).toBe(true);
    fireEvent.click(enroll);
    expect(onEnroll).not.toHaveBeenCalled();
  });
});

describe("không bắt chọn lớp", () => {
  it.each([
    ["không truyền classSelection", undefined],
    ["required=false (không có lớp / backend không có endpoint)", { classId: null, required: false }],
  ])("%s: nút mua dùng được, không có dòng lý do", (_label, selection) => {
    renderSidebar(selection as Selection | undefined);
    expect(buyNow().disabled).toBe(false);
    expect(addToCart().disabled).toBe(false);
    expect(document.getElementById("class-pick-reason")).toBeNull();
  });
});

describe("đã chọn lớp", () => {
  it("Thêm giỏ gửi class_id", async () => {
    renderSidebar({ classId: "k1", className: "Lớp tối", required: true });
    expect(addToCart().disabled).toBe(false);
    fireEvent.click(addToCart());
    await waitFor(() => expect(cartService.addToCart).toHaveBeenCalledWith("course-1", "k1"));
  });

  it("Thêm giỏ không chọn lớp thì gọi như cũ (chỉ courseId)", async () => {
    renderSidebar({ classId: null, required: false });
    fireEvent.click(addToCart());
    await waitFor(() => expect(cartService.addToCart).toHaveBeenCalledWith("course-1"));
  });

  it("Mua ngay gửi class_selections cùng course_ids", async () => {
    vi.mocked(orderService.createOrder).mockResolvedValue({
      id: "o1", order_number: "ORD-1", subtotal: 0, discount_amount: 0, tax_amount: 0, total_amount: 0,
      currency: "VND", status: "completed", items: [], created_at: "2026-01-01T00:00:00Z",
    } as Order);
    renderSidebar({ classId: "k1", className: "Lớp tối", required: true });
    fireEvent.click(buyNow());
    await waitFor(() => screen.getByText("Xác nhận mua khoá học"));
    fireEvent.click(screen.getByRole("button", { name: /Thanh toán/ }));
    await waitFor(() => expect(orderService.createOrder).toHaveBeenCalledTimes(1));
    const dto = vi.mocked(orderService.createOrder).mock.calls[0][0] as CreateOrderDTO;
    expect(dto).toMatchObject({
      source: "buy_now",
      course_ids: ["course-1"],
      class_selections: [{ course_id: "course-1", class_id: "k1" }],
    });
  });

  it("409 CLASS_FULL lúc tạo đơn: đóng modal, báo tên lớp, tải lại danh sách lớp, không toast chung", async () => {
    vi.mocked(orderService.createOrder).mockRejectedValueOnce(new ApiError(409, "CLASS_FULL", "class is full"));
    const { invalidate } = renderSidebar({ classId: "k1", className: "Lớp tối", required: true });
    fireEvent.click(buyNow());
    await waitFor(() => screen.getByText("Xác nhận mua khoá học"));
    fireEvent.click(screen.getByRole("button", { name: /Thanh toán/ }));

    await waitFor(() => expect(screen.queryByText("Xác nhận mua khoá học")).toBeNull());
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Lớp Lớp tối vừa hết chỗ, chọn lớp khác.");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes"] });
  });
});
