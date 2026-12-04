/**
 * Giỏ hàng + chọn lớp (contract class-selection, Web mục 2): mỗi dòng hiện lớp đã chọn kèm ô đổi (PUT /cart/:id/class);
 * dòng có lớp chọn được mà chưa chọn thì cảnh báo và CHẶN thanh toán.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CartPage from "./page";
import { makeOpenClass } from "@/test/open-class-fixture";
import type { Cart } from "@/services/cart.service";
import type { OpenClassesEntry } from "@/hooks/queries/use-class-selection";

const state = vi.hoisted(() => ({ cart: null as unknown, byCourse: {} as Record<string, unknown>, loading: false }));
const mutate = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/queries/use-cart", () => ({
  useCart: () => ({ data: state.cart, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  useRemoveFromCart: () => ({ mutate: vi.fn(), isPending: false }),
  useClearCart: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: () => ({ byCourse: state.byCourse, isLoading: state.loading }),
  useSetCartItemClass: () => ({ mutate, isPending: false }),
}));
vi.mock("@/components/checkout/voucher-input", () => ({ VoucherInput: () => null }));

const entry = (classes: OpenClassesEntry["classes"]): OpenClassesEntry => ({ classes, isError: false, isLoading: false, refetch: vi.fn() });
const cartOf = (items: Cart["items"]): Cart => ({ items, total: 0, total_item: items.length });
const item = (id: string, over: Partial<Cart["items"][number]> = {}): Cart["items"][number] => ({
  id: `ci-${id}`,
  course_id: id,
  course: { id, title: `Khoá ${id}`, price: 100000, delivery_mode: "cohort" },
  ...over,
});

const payButton = () => screen.getByRole("button", { name: /Thanh toán/ }) as HTMLButtonElement;

beforeEach(() => {
  mutate.mockReset();
  state.loading = false;
  state.byCourse = {};
});

describe("CartPage — chọn lớp", () => {
  it("dòng có lớp còn chỗ mà chưa chọn: cảnh báo, nút Thanh toán khoá và không còn là liên kết", () => {
    state.cart = cartOf([item("c1")]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" })]) };
    render(<CartPage />);
    expect(screen.getByText("Chọn lớp để thanh toán.")).toBeTruthy();
    expect(payButton().disabled).toBe(true);
    expect(payButton().closest("a")).toBeNull();
    expect(screen.getByTestId("cart-class-hint").textContent).toContain("Chọn lớp");
    expect(payButton().getAttribute("aria-describedby")).toBe("cart-class-hint");
  });

  it("đã chọn lớp: không cảnh báo, Thanh toán đi tiếp tới /checkout", () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" })]) };
    render(<CartPage />);
    expect(screen.getByRole("combobox").textContent).toContain("Lớp tối");
    expect(payButton().disabled).toBe(false);
    expect(payButton().closest("a")?.getAttribute("href")).toContain("/checkout");
    expect(screen.queryByTestId("cart-class-hint")).toBeNull();
  });

  it("đổi lớp ở ô chọn gọi PUT /cart/:courseId/class (mutation) với classId mới", async () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = {
      c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" }), makeOpenClass({ id: "k3", name: "Lớp cuối tuần" })]),
    };
    render(<CartPage />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: /Lớp cuối tuần/ }));
    expect(mutate).toHaveBeenCalledWith({ courseId: "c1", classId: "k3" });
  });

  it("lớp đã chọn vừa hết chỗ: chặn thanh toán tới khi chọn lại", () => {
    state.cart = cartOf([item("c1", { class_id: "k1", class_name: "Lớp tối" })]);
    state.byCourse = {
      c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối", is_full: true, seats_left: 0 }), makeOpenClass({ id: "k3", name: "Lớp khác" })]),
    };
    render(<CartPage />);
    expect(screen.getByText(/đã hết chỗ hoặc không còn mở/)).toBeTruthy();
    // Một vùng live chung cho cả giỏ, không phải một vùng mỗi dòng.
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(payButton().disabled).toBe(true);
  });

  it("chỉ tính các dòng ĐANG CHỌN: bỏ tick dòng thiếu lớp thì thanh toán được", () => {
    state.cart = cartOf([item("c1"), item("c2", { class_id: "k2", class_name: "Lớp B" })]);
    state.byCourse = {
      c1: entry([makeOpenClass({ id: "k1" })]),
      c2: entry([makeOpenClass({ id: "k2", name: "Lớp B" })]),
    };
    render(<CartPage />);
    expect(payButton().disabled).toBe(true);
    fireEvent.click(screen.getAllByRole("checkbox")[1]); // bỏ tick Khoá c1 (thiếu lớp)
    expect(payButton().disabled).toBe(false);
  });

  it("khoá tự học / backend không có endpoint lớp: không bắt chọn", () => {
    state.cart = cartOf([item("c1", { course: { id: "c1", title: "Khoá c1", price: 100000, delivery_mode: "self_paced" } }), item("c2")]);
    state.byCourse = { c2: entry(null) };
    render(<CartPage />);
    expect(payButton().disabled).toBe(false);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("đang tải danh sách lớp: giữ nút khoá kèm 'Đang tải danh sách lớp…' (không cho đặt đơn thiếu lớp)", () => {
    state.cart = cartOf([item("c1")]);
    state.loading = true;
    render(<CartPage />);
    expect(payButton().disabled).toBe(true);
    expect(screen.getByTestId("cart-class-hint").textContent).toContain("Đang tải danh sách lớp");
  });

  it("khoá theo lớp chưa mở lớp: cảnh báo kèm link về trang khoá, chặn thanh toán; bỏ chọn khoá đó thì thanh toán được", () => {
    state.cart = cartOf([
      item("c1", { course: { id: "c1", title: "Khoá lớp", price: 100000, slug: "khoa-lop", delivery_mode: "cohort" } }),
      item("c2", { course: { id: "c2", title: "Khoá tự học", price: 100000, delivery_mode: "self_paced" } }),
    ]);
    state.byCourse = { c1: entry([]), c2: entry([]) };
    render(<CartPage />);
    expect(screen.getByText(/Khoá học chưa mở lớp\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem khoá học" }).getAttribute("href")).toBe("/courses/khoa-lop");
    expect(screen.queryByText(/Giáo viên sẽ xếp lớp/)).toBeNull();
    expect(payButton().disabled).toBe(true);
    expect(screen.getByTestId("cart-class-hint").textContent).toContain("chưa mở lớp");

    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn Khoá lớp" }));
    expect(payButton().disabled).toBe(false);
  });

  it("khoá tự học: không ô chọn lớp, không chặn thanh toán, kể cả khi dòng giỏ còn lớp cũ", () => {
    const selfPaced = { id: "c3", title: "Khoá tự học", price: 100000, delivery_mode: "self_paced" };
    state.cart = cartOf([item("c3", { course: selfPaced, class_id: "k-old", class_name: "Lớp cũ" })]);
    state.byCourse = {};
    render(<CartPage />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(/Lớp cũ/)).toBeNull();
    expect(payButton().disabled).toBe(false);
  });
});
