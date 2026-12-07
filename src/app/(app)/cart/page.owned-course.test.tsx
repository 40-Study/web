/** Khoá đã học nằm trong giỏ: được đánh dấu, không chọn sẵn, không tính tiền và không gửi sang thanh toán (sẽ bị 409). */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CartPage from "./page";
import type { Cart } from "@/services/cart.service";

const cart: Cart = {
  items: [
    { id: "ci-1", course_id: "c1", already_enrolled: true, course: { id: "c1", title: "Khoá đã học", price: 300000 } },
    { id: "ci-2", course_id: "c2", course: { id: "c2", title: "Khoá chưa học", price: 200000 } },
  ],
  total: 200000,
  total_item: 2,
};

vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: () => ({ byCourse: {}, isLoading: false }),
  useSetCartItemClass: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-cart", () => ({
  useCart: () => ({ data: cart, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  useRemoveFromCart: () => ({ mutate: vi.fn(), isPending: false }),
  useClearCart: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/checkout/voucher-input", () => ({
  VoucherInput: ({ subtotal, courseIds }: { subtotal: number; courseIds: string[] }) => (
    <span data-testid="voucher">{subtotal}|{courseIds.join(",")}</span>
  ),
}));

describe("CartPage — khoá đã học", () => {
  it("đánh dấu khoá đã học, không chọn sẵn và chỉ tính khoá còn mua được", () => {
    render(<CartPage />);
    expect(screen.getByTestId("cart-owned-note").textContent).toContain("đã học");
    const owned = screen.getByRole("checkbox", { name: "Chọn Khoá đã học" }) as HTMLButtonElement;
    expect(owned.disabled).toBe(true);
    expect(owned.getAttribute("aria-checked") ?? owned.getAttribute("data-state")).toMatch(/false|unchecked/);
    expect(screen.getByTestId("voucher").textContent).toBe("200000|c2");
    expect(screen.getByText("Chọn tất cả (1 khoá học)")).toBeTruthy();
  });

  it("liên kết thanh toán chỉ mang khoá còn mua được", () => {
    render(<CartPage />);
    const link = screen.getByRole("link", { name: /Thanh toán/ });
    expect(new URL(link.getAttribute("href")!, "http://x").searchParams.get("items")).toBe("c2");
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn Khoá chưa học" }));
    expect(screen.getByTestId("cart-select-hint")).toBeTruthy();
  });
});
