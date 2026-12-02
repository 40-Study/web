/**
 * Checkout + chọn lớp (contract class-selection, Web mục 3): hiện lớp từng dòng, gửi class_selections,
 * chặn khi thiếu lớp, và 409 CLASS_FULL / 400 CLASS_NOT_OPEN thành câu rõ ràng (nêu tên lớp) với giỏ + lớp tải lại.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CheckoutPage from "./page";
import { ApiError } from "@/lib/errors";
import { makeOpenClass } from "@/test/open-class-fixture";
import type { Cart } from "@/services/cart.service";
import type { OpenClassesEntry } from "@/hooks/queries/use-class-selection";
import type { CreateOrderDTO } from "@/services/order.service";

const state = vi.hoisted(() => ({ cart: null as unknown, byCourse: {} as Record<string, unknown>, fresh: {} as Record<string, unknown> }));
const refetch = vi.hoisted(() => vi.fn(async () => undefined));
const mutateAsync = vi.hoisted(() => vi.fn());
const refreshOpenClasses = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/queries/use-cart", () => ({
  useCart: () => ({ data: state.cart, isLoading: false, isError: false, error: null, refetch }),
  cartKeys: { all: ["cart"] },
}));
vi.mock("@/hooks/queries/use-orders", () => ({ useCreateOrder: () => ({ mutateAsync, isPending: false }) }));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: () => ({ byCourse: state.byCourse, isLoading: false }),
  refreshOpenClasses,
}));
vi.mock("@/components/checkout/voucher-input", () => ({ VoucherInput: () => null }));
vi.mock("@/components/checkout/order-payment-dialog", () => ({ OrderPaymentDialog: () => null }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const entry = (classes: OpenClassesEntry["classes"]): OpenClassesEntry => ({ classes, isError: false, isLoading: false, refetch: vi.fn() });
const item = (id: string, over: Partial<Cart["items"][number]> = {}): Cart["items"][number] => ({
  id: `ci-${id}`,
  course_id: id,
  course: { id, title: `Khoá ${id}`, price: 100000, delivery_mode: "cohort" },
  ...over,
});
const cartOf = (items: Cart["items"]): Cart => ({ items, total: 0, total_item: items.length });

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CheckoutPage />
    </QueryClientProvider>
  );
const payButton = () => screen.getByRole("button", { name: /Thanh toán/ }) as HTMLButtonElement;

beforeEach(() => {
  mutateAsync.mockReset();
  refetch.mockClear();
  refreshOpenClasses.mockReset();
  state.byCourse = {};
  state.fresh = {};
});

describe("/checkout — chọn lớp", () => {
  it("hiện lớp đã chọn của từng dòng", () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" })]) };
    renderPage();
    expect(screen.getByText("Lớp: Lớp tối")).toBeTruthy();
    expect(payButton().disabled).toBe(false);
  });

  it("gửi class_selections của các dòng khoá theo lớp đã chọn lớp; khoá tự học bỏ qua dù dòng giỏ còn lớp cũ", async () => {
    const selfPaced = { id: "c2", title: "Khoá c2", price: 100000, delivery_mode: "self_paced" };
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" }), item("c2", { course: selfPaced, class_id: "k-old", class_name: "Lớp cũ" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1" })]) };
    mutateAsync.mockResolvedValue({ id: "o1", status: "pending", total_amount: 200000, order_number: "ORD-1" });
    renderPage();
    fireEvent.click(payButton());
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const dto = mutateAsync.mock.calls[0][0] as CreateOrderDTO;
    expect(dto.source).toBe("cart");
    expect(dto.course_ids).toEqual(["c1", "c2"]);
    expect(dto.class_selections).toEqual([{ course_id: "c1", class_id: "k1" }]);
    // Dòng tự học không hiện lớp cũ.
    expect(screen.queryByText("Lớp: Lớp cũ")).toBeNull();
  });

  it("không dòng nào chọn lớp: KHÔNG gửi class_selections (giữ payload cũ)", async () => {
    state.cart = cartOf([item("c1")]);
    state.byCourse = { c1: entry(null) };
    mutateAsync.mockResolvedValue({ id: "o1", status: "pending", total_amount: 100000, order_number: "ORD-1" });
    renderPage();
    fireEvent.click(payButton());
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0]).not.toHaveProperty("class_selections");
  });

  it("thiếu lớp: khoá nút, nói vì sao, dẫn về giỏ hàng", () => {
    state.cart = cartOf([item("c1")]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1" })]) };
    renderPage();
    expect(payButton().disabled).toBe(true);
    const notice = document.getElementById("checkout-class-notice");
    expect(notice?.textContent).toContain("Chọn lớp cho các khoá học");
    expect(payButton().getAttribute("aria-describedby")).toBe("checkout-class-notice");
    expect(notice?.querySelector("a")?.getAttribute("href")).toBe("/cart");
  });

  it("409 CLASS_FULL: câu báo nêu TÊN lớp vừa hết chỗ, giỏ + lớp được tải lại", async () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" })]) };
    mutateAsync.mockRejectedValue(new ApiError(409, "CLASS_FULL", "class is full"));
    refreshOpenClasses.mockResolvedValue([makeOpenClass({ id: "k1", name: "Lớp tối", is_full: true, seats_left: 0 })]);
    renderPage();
    fireEvent.click(payButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Lớp Lớp tối vừa hết chỗ, chọn lớp khác trong giỏ hàng.");
    expect(refetch).toHaveBeenCalled();
    expect(refreshOpenClasses).toHaveBeenCalledWith(expect.anything(), "c1");
  });

  it("409 kèm class_name trong body: dùng luôn tên đó, KHÔNG tải lại từng danh sách lớp để đoán", async () => {
    state.cart = cartOf([
      item("c1", { class_id: "k1", class_name: "Lớp tối" }),
      item("c2", { class_id: "k2", class_name: "Lớp sáng" }),
    ]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1" })]), c2: entry([makeOpenClass({ id: "k2" })]) };
    mutateAsync.mockRejectedValue(
      new ApiError(409, "CLASS_FULL", "class is full", undefined, { course_id: "c2", class_id: "k2", class_name: "Lớp sáng" })
    );
    renderPage();
    fireEvent.click(payButton());
    expect((await screen.findByRole("alert")).textContent).toBe("Lớp Lớp sáng vừa hết chỗ, chọn lớp khác trong giỏ hàng.");
    expect(refreshOpenClasses).not.toHaveBeenCalled();
    expect(refetch).toHaveBeenCalled();
  });

  it("400 CLASS_NOT_OPEN: câu báo nói lớp không còn mở", async () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" })]) };
    mutateAsync.mockRejectedValue(new ApiError(400, "CLASS_NOT_OPEN", "closed"));
    refreshOpenClasses.mockResolvedValue([]);
    renderPage();
    fireEvent.click(payButton());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Lớp Lớp tối không còn mở đăng ký, chọn lớp khác trong giỏ hàng."
    );
  });

  it("không tải lại được danh sách lớp: vẫn báo lỗi, dùng câu chung thay vì đoán tên lớp", async () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1" })]) };
    mutateAsync.mockRejectedValue(new ApiError(409, "CLASS_FULL", "class is full"));
    refreshOpenClasses.mockRejectedValue(new Error("offline"));
    renderPage();
    fireEvent.click(payButton());
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Một lớp bạn chọn vừa hết chỗ, chọn lớp khác trong giỏ hàng."
    );
  });
});
