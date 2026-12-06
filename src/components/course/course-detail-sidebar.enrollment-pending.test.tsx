/**
 * Danh sách khoá đã ghi danh chưa tải xong thì chưa biết học viên đã mua khoá này chưa: thanh bên không được hiện
 * "Mua ngay" rồi đổi thành "Vào học". Lúc đó thay cụm nút bằng khung chờ.
 */
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseDetailSidebar } from "./course-detail-sidebar";
import { useAuthStore } from "@/stores/auth.store";
import type { CourseDetail } from "@/types/course";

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
    addToCart: vi.fn(),
    isInCart: vi.fn().mockResolvedValue(false),
    removeFromCart: vi.fn(),
    clearCart: vi.fn(),
  },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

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

function renderSidebar(props: { isEnrolled: boolean; enrollmentPending?: boolean }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <CourseDetailSidebar
        course={course}
        isEnrolled={props.isEnrolled}
        enrollmentPending={props.enrollmentPending}
        progress={0}
        onEnroll={vi.fn()}
        onStartLearning={vi.fn()}
        onTrial={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useAuthStore.setState({
    isAuthenticated: true,
    hasHydrated: true,
    sessionStatus: "authenticated",
    user: { id: "user-1", email: "s@demo.com", name: "S" },
  });
});
afterEach(() => useAuthStore.getState().clearServerSession());

describe("CourseDetailSidebar — đang kiểm tra ghi danh", () => {
  it("đang kiểm tra: khung chờ, không có nút Mua ngay / Thêm giỏ / ô mã giảm giá", () => {
    renderSidebar({ isEnrolled: false, enrollmentPending: true });
    expect(screen.getByText("Đang kiểm tra trạng thái ghi danh…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mua ngay" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Thêm vào giỏ hàng/ })).toBeNull();
    expect(screen.queryByText("Mã giảm giá")).toBeNull();
  });

  it("kiểm tra xong, chưa ghi danh: nút Mua ngay hiện", () => {
    renderSidebar({ isEnrolled: false, enrollmentPending: false });
    expect(screen.getByRole("button", { name: "Mua ngay" })).toBeTruthy();
    expect(screen.queryByText("Đang kiểm tra trạng thái ghi danh…")).toBeNull();
  });

  it("kiểm tra xong, đã ghi danh: nút vào học, không có Mua ngay", () => {
    renderSidebar({ isEnrolled: true, enrollmentPending: false });
    expect(screen.getByRole("button", { name: /Bắt đầu học/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mua ngay" })).toBeNull();
  });
});
