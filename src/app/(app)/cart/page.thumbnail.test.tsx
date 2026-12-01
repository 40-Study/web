import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import CartPage from "./page";
import type { Cart } from "@/services/cart.service";

// F-16: khoá chưa có thumbnail từng hiện khối gradient xanh; phải dùng placeholder giống thẻ khoá học.
const cart: Cart = {
  items: [
    { id: "ci-1", course_id: "c1", course: { id: "c1", title: "Khoá không ảnh", price: 100000 } },
    { id: "ci-2", course_id: "c2", course: { id: "c2", title: "Khoá không ảnh 2", price: 200000 } },
    // Host chưa có trong next.config images (MinIO nội bộ): next/image sẽ ném lỗi và sập cả trang.
    {
      id: "ci-3",
      course_id: "c3",
      course: { id: "c3", title: "Khoá ảnh MinIO", price: 100000, thumbnail: "http://172.18.0.4:9000/media/cover.png" },
    },
  ],
  total: 400000,
  total_item: 3,
};

// Chọn lớp (contract class-selection): các test này không bàn về lớp nên khoá không có lớp mở nào.
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: () => ({ byCourse: {}, isLoading: false }),
  useSetCartItemClass: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-cart", () => ({
  useCart: () => ({ data: cart, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  useRemoveFromCart: () => ({ mutate: vi.fn(), isPending: false }),
  useClearCart: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/checkout/voucher-input", () => ({ VoucherInput: () => null }));

describe("CartPage — placeholder thumbnail", () => {
  it("mỗi dòng thiếu ảnh hiện placeholder chuẩn, không còn gradient xanh", () => {
    const { container } = render(<CartPage />);
    expect(screen.getAllByTestId("course-thumbnail-placeholder")).toHaveLength(2);
    expect(container.innerHTML).not.toContain("from-primary-400");
  });

  it("ảnh từ host chưa cấu hình cho next/image không làm sập trang: vẽ <img> thường", () => {
    render(<CartPage />);
    expect(screen.getByRole("heading", { name: "Giỏ hàng" })).toBeTruthy();
    expect(screen.getByAltText("Khoá ảnh MinIO").getAttribute("src")).toBe("http://172.18.0.4:9000/media/cover.png");
  });
});
