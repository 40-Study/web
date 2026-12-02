/**
 * Khoá học theo lớp chưa có lớp mở, màn hẹp: nút "Đăng ký nhận thông báo khai giảng" nằm trong thẻ giá cuối trang, nên cần
 * một thanh cố định ở đáy (thay thanh "Mua ngay" vốn bị ẩn ở trạng thái này), ẩn khi thẻ giá đang hiện.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseDetailSidebar } from "./course-detail-sidebar";
import { useAuthStore } from "@/stores/auth.store";
import type { CourseDetail } from "@/types/course";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@/services/course-intake.service", () => ({
  courseIntakeService: { get: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() },
}));
vi.mock("@/services/order.service", () => ({
  orderService: { createOrder: vi.fn(), createPaymentIntent: vi.fn(), getPaymentStatus: vi.fn(), checkPayment: vi.fn(), cancelOrder: vi.fn() },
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

import { courseIntakeService } from "@/services/course-intake.service";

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
  deliveryMode: "cohort",
  language: "Tiếng Việt",
  duration: 60,
  lessonCount: 2,
  learningOutcomes: [],
  sections: [],
  reviews: [],
  ratingDistribution: {},
};

const INTAKE = { classId: null, required: false, pending: false, intakeOnly: true };
const VIEWPORT_HEIGHT = 800;
let cardTop = 2000;

function renderSidebar(over: { isEnrolled?: boolean; selection?: typeof INTAKE | { classId: string | null; required: boolean } } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <CourseDetailSidebar
        course={course}
        isEnrolled={over.isEnrolled ?? false}
        progress={0}
        onEnroll={vi.fn()}
        onStartLearning={vi.fn()}
        onTrial={vi.fn()}
        classSelection={over.selection ?? INTAKE}
      />
    </QueryClientProvider>
  );
}

function scrollCardTo(top: number) {
  cardTop = top;
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

const bar = () => screen.queryByTestId("mobile-intake-bar");
const barButton = () => screen.getByRole("button", { name: "Nhận thông báo khai giảng" });

function signIn(role = "student") {
  useAuthStore.setState({
    isAuthenticated: true,
    hasHydrated: true,
    sessionStatus: "authenticated",
    activeRole: role,
    user: { id: "user-1", email: "s@demo.com", name: "S" },
  });
}

beforeEach(() => {
  cardTop = 2000;
  push.mockReset();
  vi.stubGlobal("innerHeight", VIEWPORT_HEIGHT);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top: cardTop, bottom: cardTop + 400, left: 0, right: 0, width: 0, height: 400, x: 0, y: cardTop, toJSON: () => ({}) }) as DOMRect
  );
  vi.mocked(courseIntakeService.get).mockReset().mockResolvedValue(false);
  vi.mocked(courseIntakeService.subscribe).mockReset().mockResolvedValue(true);
  signIn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAuthStore.getState().clearServerSession();
});

describe("thanh thông báo khai giảng trên mobile (khoá theo lớp chưa mở lớp)", () => {
  it("hiện khi thẻ giá còn ở dưới, không có thanh Mua ngay; ẩn khi thẻ giá đang hiện hoặc đã cuộn qua", async () => {
    renderSidebar();
    await waitFor(() => expect(bar()).not.toBeNull());
    expect(screen.queryByTestId("mobile-buy-bar")).toBeNull();
    // Cùng vị trí/z-index với thanh mua: trên thanh điều hướng nổi (z-40), dưới hộp thoại (z-50).
    expect(bar()!.className).toContain("z-40");
    expect(bar()!.className).toContain("lg:hidden");

    scrollCardTo(300);
    expect(bar()).toBeNull();
    scrollCardTo(-400);
    expect(bar()).toBeNull();
    scrollCardTo(2000);
    expect(bar()).not.toBeNull();
  });

  it("đã đăng nhập: bấm đăng ký ngay trên thanh, rồi thanh báo đã đăng ký", async () => {
    renderSidebar();
    await waitFor(() => expect(barButton()).toBeTruthy());
    fireEvent.click(barButton());
    await waitFor(() => expect(courseIntakeService.subscribe).toHaveBeenCalledWith("course-1"));
    await waitFor(() => expect(bar()!.textContent).toContain("Đã đăng ký nhận thông báo khai giảng"));
  });

  it("khách: bấm sang đăng nhập và quay lại đúng khoá học", () => {
    useAuthStore.getState().clearServerSession();
    useAuthStore.setState({ hasHydrated: true, sessionStatus: "anonymous" });
    renderSidebar();
    fireEvent.click(barButton());
    expect(push).toHaveBeenCalledWith(`/login?redirect=${encodeURIComponent("/courses/toan-lop-9")}`);
    expect(courseIntakeService.subscribe).not.toHaveBeenCalled();
  });

  it("backend chưa có endpoint (404): không hiện thanh", async () => {
    vi.mocked(courseIntakeService.get).mockResolvedValue(null);
    renderSidebar();
    await waitFor(() => expect(courseIntakeService.get).toHaveBeenCalled());
    await waitFor(() => expect(bar()).toBeNull());
  });

  it("không hiện cho phụ huynh", () => {
    signIn("parent");
    renderSidebar();
    expect(bar()).toBeNull();
  });

  it("không hiện cho học viên đã ghi danh", () => {
    renderSidebar({ isEnrolled: true });
    expect(bar()).toBeNull();
  });

  it("khoá có lớp mở còn chỗ (không intakeOnly): không có thanh thông báo", () => {
    renderSidebar({ selection: { classId: null, required: true } });
    expect(bar()).toBeNull();
    expect(screen.getByTestId("mobile-buy-bar")).toBeTruthy();
  });
});
