/**
 * Tải lần đầu: khung bảng thay cho "Không có đơn hàng nào" (trước đây chỉ 3 khối xám chung chung, và
 * trạng thái rỗng có thể nháy lên trước dữ liệu). Đổi trang/bộ lọc: giữ dòng cũ, chỉ hiện "Đang cập nhật…".
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOrderListItem } from "@/services/admin-order.service";
import AdminOrdersPage from "./page";

let mockQuery: Record<string, unknown>;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/admin/orders",
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("@/hooks/queries/use-admin-orders", () => ({
  useAdminOrders: () => mockQuery,
}));

const order: AdminOrderListItem = {
  id: "o1",
  order_number: "ORD-LOADING-1",
  user_id: "u1",
  user_email: "hv@40study.test",
  total_amount: 499000,
  currency: "VND",
  status: "completed",
  created_at: "2026-09-28T01:00:00Z",
  items: [{ course_id: "c1", course_title: "Khoá A", final_price: 499000 }],
};

beforeEach(() => {
  mockQuery = { data: undefined, isLoading: false, isError: false, error: null, refetch: vi.fn() };
});

describe("AdminOrdersPage — trạng thái tải", () => {
  it("đang tải lần đầu: hiện khung chờ, không hiện trạng thái rỗng", () => {
    mockQuery = { ...mockQuery, isLoading: true };
    render(<AdminOrdersPage />);

    expect(screen.getByRole("status").textContent).toContain("Đang tải dữ liệu");
    expect(screen.queryByText("Không có đơn hàng nào")).toBeNull();
  });

  it("đổi trang: giữ dòng cũ và báo đang cập nhật, không thay bằng khung chờ", () => {
    mockQuery = {
      ...mockQuery,
      data: { items: [order], total_count: 1, page: 1, limit: 20, total_pages: 1 },
      isPlaceholderData: true,
    };
    render(<AdminOrdersPage />);

    expect(screen.getAllByText("ORD-LOADING-1").length).toBeGreaterThan(0);
    expect(screen.getByRole("status").textContent).toContain("Đang cập nhật");
    expect(screen.queryByText(/Đang tải dữ liệu/)).toBeNull();
  });

  it("tải xong có dữ liệu: không còn chỉ báo", () => {
    mockQuery = {
      ...mockQuery,
      data: { items: [order], total_count: 1, page: 1, limit: 20, total_pages: 1 },
      isPlaceholderData: false,
    };
    render(<AdminOrdersPage />);

    expect(screen.queryByRole("status")).toBeNull();
  });
});
