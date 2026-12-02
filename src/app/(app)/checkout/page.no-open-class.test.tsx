/**
 * Checkout + khoá học theo lớp (contract course-delivery-mode, Web mục 3): 409 COURSE_NO_OPEN_CLASS thành câu báo inline
 * kèm đường về trang khoá học (hoặc giỏ hàng khi không biết khoá nào), không phải toast chung.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CheckoutPage from "./page";
import { ApiError } from "@/lib/errors";
import type { Cart } from "@/services/cart.service";

const state = vi.hoisted(() => ({ cart: null as unknown, byCourse: {} as Record<string, unknown> }));
const mutateAsync = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/queries/use-cart", () => ({
  useCart: () => ({ data: state.cart, isLoading: false, isError: false, error: null, refetch: vi.fn(async () => undefined) }),
  cartKeys: { all: ["cart"] },
}));
vi.mock("@/hooks/queries/use-orders", () => ({ useCreateOrder: () => ({ mutateAsync, isPending: false }) }));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: () => ({ byCourse: state.byCourse, isLoading: false }),
  refreshOpenClasses: vi.fn(),
}));
vi.mock("@/components/checkout/voucher-input", () => ({ VoucherInput: () => null }));
vi.mock("@/components/checkout/order-payment-dialog", () => ({ OrderPaymentDialog: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const item = (id: string): Cart["items"][number] => ({
  id: `ci-${id}`,
  course_id: id,
  course: { id, title: `Khoá ${id}`, price: 100000 },
});
const cartOf = (items: Cart["items"]): Cart => ({ items, total: 0, total_item: items.length });
const noClass = (body?: Record<string, unknown>) =>
  new ApiError(409, "COURSE_NO_OPEN_CLASS", "Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng", undefined, body);

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CheckoutPage />
    </QueryClientProvider>
  );
const pay = () => fireEvent.click(screen.getByRole("button", { name: /Thanh toán/ }));

beforeEach(() => {
  mutateAsync.mockReset();
  state.byCourse = {};
});

describe("/checkout — 409 COURSE_NO_OPEN_CLASS", () => {
  it("giỏ một khoá: câu báo inline kèm link 'Xem khoá học' về đúng trang khoá", async () => {
    state.cart = cartOf([item("c1")]);
    mutateAsync.mockRejectedValueOnce(noClass());
    renderPage();
    pay();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng");
    const link = screen.getByRole("link", { name: "Xem khoá học" });
    expect(link.getAttribute("href")).toBe("/courses/c1");
    expect(alert.contains(link)).toBe(true);
  });

  it("nhiều khoá, body nêu course_id: link về đúng khoá bị từ chối", async () => {
    state.cart = cartOf([item("c1"), item("c2")]);
    mutateAsync.mockRejectedValueOnce(noClass({ course_id: "c2" }));
    renderPage();
    pay();
    await screen.findByRole("alert");
    expect(screen.getByRole("link", { name: "Xem khoá học" }).getAttribute("href")).toBe("/courses/c2");
  });

  it("nhiều khoá, body không nêu khoá nào: không đoán, link về giỏ hàng", async () => {
    state.cart = cartOf([item("c1"), item("c2")]);
    mutateAsync.mockRejectedValueOnce(noClass());
    renderPage();
    pay();
    await screen.findByRole("alert");
    expect(screen.queryByRole("link", { name: "Xem khoá học" })).toBeNull();
    const alert = screen.getByRole("alert");
    expect(alert.querySelector("a")?.getAttribute("href")).toBe("/cart");
  });

  it("thử lại lần sau thành công hoặc lỗi khác: link cũ biến mất", async () => {
    state.cart = cartOf([item("c1")]);
    mutateAsync.mockRejectedValueOnce(noClass()).mockRejectedValueOnce(new ApiError(500, "UNKNOWN", "boom"));
    renderPage();
    pay();
    await screen.findByRole("link", { name: "Xem khoá học" });
    pay();
    await screen.findByText("Chưa tạo được đơn. Kiểm tra kết nối rồi thử lại.");
    expect(screen.queryByRole("link", { name: "Xem khoá học" })).toBeNull();
  });
});

describe("/checkout — khoá theo lớp chưa mở lớp (biết trước khi gửi đơn)", () => {
  it("dòng cohort không còn lớp mở: báo 'Khoá học chưa mở lớp' kèm link về trang khoá, nút thanh toán khoá", () => {
    state.cart = cartOf([
      { id: "ci-c1", course_id: "c1", course: { id: "c1", title: "Khoá lớp", price: 100000, slug: "khoa-lop", delivery_mode: "cohort" } },
    ]);
    state.byCourse = { c1: { classes: [], isError: false, isLoading: false, refetch: vi.fn() } };
    renderPage();
    expect(screen.getByRole("link", { name: "Xem khoá học" }).getAttribute("href")).toBe("/courses/khoa-lop");
    expect((screen.getByRole("button", { name: /Thanh toán/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("chưa mở lớp");
  });
});

describe("/checkout — ảnh khoá học từ host lạ", () => {
  it("host chưa cấu hình cho next/image không làm sập trang", () => {
    state.cart = cartOf([
      { id: "ci-c1", course_id: "c1", course: { id: "c1", title: "Khoá ảnh MinIO", price: 100000, thumbnail: "http://172.18.0.4:9000/m/c.png" } },
    ]);
    renderPage();
    expect(screen.getByAltText("Khoá ảnh MinIO").getAttribute("src")).toBe("http://172.18.0.4:9000/m/c.png");
    expect(screen.getByRole("button", { name: /Thanh toán/ })).toBeTruthy();
  });
});

describe("/checkout — đơn 0đ hoàn tất", () => {
  it("giỏ tải lại rỗng (backend đã gỡ khoá) trước khi chuyển trang: vẫn giữ danh sách, không nháy 'Không có khoá học'", async () => {
    state.cart = cartOf([item("c1")]);
    mutateAsync.mockResolvedValueOnce({ id: "o1", status: "completed", total_amount: 0, items: [{ course_id: "c1" }] });
    const view = renderPage();
    pay();
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    await act(async () => {});
    state.cart = cartOf([]);
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <CheckoutPage />
      </QueryClientProvider>
    );
    expect(screen.queryByText("Không có khoá học nào")).toBeNull();
    expect(screen.getByText("Khoá c1")).toBeTruthy();
  });
});
