/**
 * Khu mua của khoá học theo lớp chưa mở lớp (contract course-delivery-mode, Web mục 2, 3, 5 và 6):
 * - `intakeOnly`: ẩn thêm giỏ / mua ngay / đăng ký miễn phí / thanh mua mobile / mã giảm giá, hiện "Khoá học chưa mở lớp";
 * - khách: nút đăng ký nhận thông báo sang đăng nhập kèm đường quay lại; đã đăng nhập: đăng ký, "Đã đăng ký" + "Huỷ";
 * - backend chưa có endpoint (404): không có nút; 409 COURSE_NO_OPEN_CLASS lúc Mua ngay: báo + đóng modal.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CourseDetailSidebar } from "./course-detail-sidebar";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError, NotFoundError } from "@/lib/errors";
import type { CourseDetail } from "@/types/course";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));
vi.mock("@/services/course-intake.service", () => ({
  courseIntakeService: { get: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() },
}));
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

import { courseIntakeService } from "@/services/course-intake.service";
import { orderService } from "@/services/order.service";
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

function renderSidebar(over: { price?: number; selection?: typeof INTAKE | { classId: string | null; required: boolean } } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  render(
    <QueryClientProvider client={qc}>
      <CourseDetailSidebar
        course={{ ...course, price: over.price ?? course.price }}
        isEnrolled={false}
        progress={0}
        onEnroll={vi.fn()}
        onStartLearning={vi.fn()}
        onTrial={vi.fn()}
        classSelection={over.selection ?? INTAKE}
      />
    </QueryClientProvider>
  );
  return { invalidate };
}

const subscribeButton = () => screen.getByRole("button", { name: "Đăng ký nhận thông báo khai giảng" }) as HTMLButtonElement;

function signIn() {
  useAuthStore.setState({
    isAuthenticated: true,
    hasHydrated: true,
    sessionStatus: "authenticated",
    user: { id: "user-1", email: "s@demo.com", name: "S" },
  });
}

beforeEach(() => {
  signIn();
  push.mockReset();
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.success).mockReset();
  vi.mocked(courseIntakeService.get).mockReset().mockResolvedValue(false);
  vi.mocked(courseIntakeService.subscribe).mockReset().mockResolvedValue(true);
  vi.mocked(courseIntakeService.unsubscribe).mockReset().mockResolvedValue(false);
  vi.mocked(orderService.createOrder).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.getState().clearServerSession();
});

describe("khoá học theo lớp chưa mở lớp (intakeOnly)", () => {
  it("ẩn thêm giỏ, mua ngay, mã giảm giá và lời hoàn tiền; hiện 'Khoá học chưa mở lớp'", async () => {
    renderSidebar();
    expect(screen.getByText("Khoá học chưa mở lớp")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thêm vào giỏ hàng/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mua ngay" })).toBeNull();
    expect(screen.queryByText("Mã giảm giá")).toBeNull();
    expect(screen.queryByText(/hoàn tiền/)).toBeNull();
    await waitFor(() => expect(subscribeButton().disabled).toBe(false));
  });

  it("khoá miễn phí theo lớp: ẩn 'Đăng ký miễn phí'", async () => {
    renderSidebar({ price: 0 });
    expect(screen.queryByRole("button", { name: "Đăng ký miễn phí" })).toBeNull();
    await waitFor(() => expect(subscribeButton()).toBeTruthy());
  });

  it("ẩn cả thanh mua mobile (không có nút mua nào để hiện)", () => {
    vi.stubGlobal("innerHeight", 800);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ top: 2000 } as DOMRect);
    renderSidebar();
    expect(screen.queryByTestId("mobile-buy-bar")).toBeNull();
  });

  it("đã đăng nhập, chưa đăng ký: bấm đăng ký gọi POST rồi hiện 'Đã đăng ký' kèm nút 'Huỷ'", async () => {
    renderSidebar();
    await waitFor(() => expect(subscribeButton().disabled).toBe(false));
    fireEvent.click(subscribeButton());
    await waitFor(() => expect(courseIntakeService.subscribe).toHaveBeenCalledWith("course-1"));
    expect((await screen.findByRole("status")).textContent).toContain("Đã đăng ký nhận thông báo khai giảng");
    expect(screen.getByRole("button", { name: /Huỷ/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Đăng ký nhận thông báo khai giảng" })).toBeNull();
  });

  it("đã đăng ký sẵn: hiện 'Đã đăng ký' + 'Huỷ'; Huỷ gọi DELETE rồi quay về nút đăng ký", async () => {
    vi.mocked(courseIntakeService.get).mockResolvedValue(true);
    renderSidebar();
    expect((await screen.findByRole("status")).textContent).toContain("Đã đăng ký nhận thông báo khai giảng");
    fireEvent.click(screen.getByRole("button", { name: "Huỷ đăng ký nhận thông báo khai giảng" }));
    await waitFor(() => expect(courseIntakeService.unsubscribe).toHaveBeenCalledWith("course-1"));
    await waitFor(() => expect(subscribeButton()).toBeTruthy());
  });

  it("khách: nút đăng ký đưa sang đăng nhập kèm đường quay lại đúng khoá học, không gọi API", () => {
    useAuthStore.getState().clearServerSession();
    useAuthStore.setState({ isAuthenticated: false, hasHydrated: true, sessionStatus: "anonymous", user: null });
    renderSidebar();
    fireEvent.click(subscribeButton());
    expect(push).toHaveBeenCalledWith(`/login?redirect=${encodeURIComponent("/courses/toan-lop-9")}`);
    expect(courseIntakeService.get).not.toHaveBeenCalled();
    expect(courseIntakeService.subscribe).not.toHaveBeenCalled();
  });

  it("backend chưa có endpoint (GET 404): không có nút đăng ký, vẫn có lời báo chưa mở lớp", async () => {
    vi.mocked(courseIntakeService.get).mockResolvedValue(null);
    renderSidebar();
    await waitFor(() => expect(courseIntakeService.get).toHaveBeenCalled());
    expect(screen.getByText("Khoá học chưa mở lớp")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: /Đăng ký nhận thông báo khai giảng/ })).toBeNull());
    expect(screen.queryByRole("button", { name: /Huỷ/ })).toBeNull();
  });

  it("POST 404 (khoá không còn công khai): báo lỗi và ẩn nút", async () => {
    vi.mocked(courseIntakeService.subscribe).mockRejectedValueOnce(new NotFoundError("not found"));
    renderSidebar();
    await waitFor(() => expect(subscribeButton().disabled).toBe(false));
    fireEvent.click(subscribeButton());
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: /Đăng ký nhận thông báo khai giảng/ })).toBeNull());
  });

  it("409 COURSE_HAS_OPEN_CLASS: báo khoá vừa mở lớp, nút đăng ký còn nguyên (trang sẽ tải lại lớp)", async () => {
    vi.mocked(courseIntakeService.subscribe).mockRejectedValueOnce(
      new ApiError(409, "COURSE_HAS_OPEN_CLASS", "Course already has an open class")
    );
    const { invalidate } = renderSidebar();
    await waitFor(() => expect(subscribeButton().disabled).toBe(false));
    fireEvent.click(subscribeButton());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Khoá học vừa mở lớp, bạn có thể chọn lớp và đăng ký ngay.")
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "course-1"] });
  });

  it("lỗi tải trạng thái đăng ký (5xx): báo, có 'Thử lại' thay vì nút đăng ký", async () => {
    vi.mocked(courseIntakeService.get).mockRejectedValue(new ApiError(500, "UNKNOWN", "boom"));
    renderSidebar();
    expect(await screen.findByText("Không kiểm tra được trạng thái đăng ký.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});

describe("khoá học theo lớp CÓ lớp mở (không intakeOnly): bán như cũ", () => {
  it("vẫn có thêm giỏ + mua ngay, không có khối 'chưa mở lớp', không gọi API đăng ký", () => {
    renderSidebar({ selection: { classId: "k1", required: true } });
    expect((screen.getByRole("button", { name: "Mua ngay" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("button", { name: /Thêm vào giỏ hàng/ })).toBeTruthy();
    expect(screen.queryByText("Khoá học chưa mở lớp")).toBeNull();
    expect(courseIntakeService.get).not.toHaveBeenCalled();
  });
});

describe("409 COURSE_NO_OPEN_CLASS lúc Mua ngay (lớp cuối vừa đóng khi modal đang mở)", () => {
  it("đóng modal, báo 'Khoá học chưa mở lớp…', tải lại danh sách lớp, không toast chung", async () => {
    vi.mocked(orderService.createOrder).mockRejectedValueOnce(
      new ApiError(409, "COURSE_NO_OPEN_CLASS", "Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng")
    );
    const { invalidate } = renderSidebar({ selection: { classId: null, required: false } });
    fireEvent.click(screen.getByRole("button", { name: "Mua ngay" }));
    await waitFor(() => screen.getByText("Xác nhận mua khoá học"));
    fireEvent.click(screen.getByRole("button", { name: /Thanh toán/ }));

    await waitFor(() => expect(screen.queryByText("Xác nhận mua khoá học")).toBeNull());
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes"] });
  });
});
