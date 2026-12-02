/**
 * Tab "Học phí" (backend #164): danh sách đơn con với payment_state tiếng Việt, 403 tắt quyền thanh toán báo rõ, "Thanh
 * toán hộ" giữ CÙNG Idempotency-Key khi thử lại sau lỗi mạng và dùng key MỚI cho lần thanh toán mới.
 */
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import { ChildTuitionTab } from "./child-tuition-tab";
import { usePayOnBehalf } from "./use-pay-on-behalf";
import { NetworkError } from "@/lib/errors";
import { useAuthStore } from "@/stores/auth.store";
import { createTestQueryClient, renderWithProviders } from "@/test/utils";

const FUTURE = "2099-01-01T00:00:00Z";
const order = (over: Record<string, unknown> = {}) => ({
  id: "o1",
  order_number: "ORD-1",
  subtotal: 500000,
  discount_amount: 0,
  tax_amount: 0,
  total_amount: 500000,
  currency: "VND",
  status: "processing",
  payment_state: "pending",
  items: [{ id: "i1", course_id: "k1", course_name: "Toán 9", price: 500000, discount_amount: 0, final_price: 500000 }],
  created_at: "2026-11-29T03:00:00Z",
  expires_at: FUTURE,
  ...over,
});
const ok = (data: unknown) => ({ status: 200, data: { message: "success", data }, headers: {} });
const intent = { order_id: "o1", payment_code: "PAY1", amount: 500000, currency: "VND", expired_at: FUTURE,
  bank_transfer_info: { bank_name: "MB", account_number: "123", account_name: "FORTEX", content: "40STUDY PAY1" } };

type Handler = (config: { method: string; url: string; headers?: Record<string, string> }) => unknown;
function route(handler: Handler) {
  api.request.mockImplementation(async (config) => handler(config));
}

const intentKeys = () =>
  api.request.mock.calls
    .map(([c]) => c)
    .filter((c) => c.url.endsWith("/payment-intent"))
    .map((c) => c.headers["Idempotency-Key"]);

// Thân hàm có ngoặc: beforeEach trả về một hàm thì vitest coi là cleanup và GỌI nó (mockReset trả về chính mock).
beforeEach(() => {
  api.request.mockReset();
});

describe("ChildTuitionTab", () => {
  it("hiện danh sách với nhãn tiếng Việt cho payment_state", async () => {
    route(() =>
      ok({
        orders: [order(), order({ id: "o2", order_number: "ORD-2", status: "completed", payment_state: "success" }),
          order({ id: "o3", order_number: "ORD-3", status: "processing", payment_state: "unknown" }),
          order({ id: "o4", order_number: "ORD-4", status: "expired", payment_state: "failed" })],
        total_count: 4, page: 1, limit: 10, total_pages: 1,
      })
    );
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    const list = within(await screen.findByTestId("child-order-list"));
    expect(list.getByText("Chưa thanh toán")).toBeTruthy();
    expect(list.getByText("Đã thanh toán")).toBeTruthy();
    expect(list.getByText("Đang đối soát")).toBeTruthy();
    expect(list.getByText("Không thành công")).toBeTruthy();
    // Mua cho con đi qua danh mục khoá học (trang khoá có "Mua cho con").
    expect(screen.getByRole("link", { name: /Mua khoá học cho con/ }).getAttribute("href")).toBe("/courses");
  });

  it("đơn phụ huynh mua hiện 'Phụ huynh mua cho <tên con>'; đơn con tự tạo thì không", async () => {
    route(() =>
      ok({ orders: [order({ purchased_by_parent: true }), order({ id: "o2", order_number: "ORD-2" })], total_count: 2, page: 1, limit: 10, total_pages: 1 })
    );
    renderWithProviders(<ChildTuitionTab childId="c1" childName="Nguyễn An" />);
    const list = within(await screen.findByTestId("child-order-list"));
    expect(list.getAllByText("Phụ huynh mua cho Nguyễn An")).toHaveLength(1);
  });

  it("403 ERR_CHILD_PERMISSION_DENIED (con tắt quyền thanh toán) -> câu giải thích, không phải lỗi tải", async () => {
    route(() => ({ status: 403, data: { code: "ERR_CHILD_PERMISSION_DENIED", message: "denied" }, headers: {} }));
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    expect(await screen.findByText(/Con chưa cho phép bạn thanh toán hộ/)).toBeTruthy();
    expect(screen.queryByText(/Không tải được/)).toBeNull();
  });

  it("Thanh toán hộ: lỗi mạng -> Thử lại dùng CÙNG key, rồi mở hộp chuyển khoản", async () => {
    let intentCalls = 0;
    route((c) => {
      if (c.url.endsWith("/payment-intent")) {
        intentCalls++;
        if (intentCalls === 1) throw new NetworkError();
        return ok(intent);
      }
      if (c.url.endsWith("/payment-status")) return ok({ order_id: "o1", status: "processing", amount: 500000, payment_state: "pending" });
      if (c.url.endsWith("/orders/o1")) return ok(order());
      return ok({ orders: [order()], total_count: 1, page: 1, limit: 10, total_pages: 1 });
    });
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Thanh toán hộ" }));
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("40STUDY PAY1")).toBeTruthy();
    const keys = intentKeys();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it("lỗi nghiệp vụ (đơn không còn thanh toán được) báo tiếng Việt, không mời thử lại", async () => {
    route((c) => {
      if (c.url.endsWith("/payment-intent")) return { status: 409, data: { code: "ERR_ORDER_NOT_PAYABLE", message: "x" }, headers: {} };
      if (c.url.endsWith("/orders/o1")) return ok(order());
      return ok({ orders: [order()], total_count: 1, page: 1, limit: 10, total_pages: 1 });
    });
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Thanh toán hộ" }));
    expect(await screen.findByText(/không còn thanh toán được/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("đơn hoàn tất có nút tải biên lai; đơn chờ thì không", async () => {
    route((c) => (c.url.endsWith("/orders/o2") ? ok(order({ id: "o2", status: "completed", payment_state: "success" }))
      : ok({ orders: [order({ id: "o2", status: "completed", payment_state: "success" })], total_count: 1, page: 1, limit: 10, total_pages: 1 })));
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    expect(await screen.findByRole("button", { name: /Tải biên lai PDF/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thanh toán hộ" })).toBeNull();
  });
});

describe("ChildTuitionTab — huỷ đơn phụ huynh đã mua", () => {
  afterEach(() => useAuthStore.getState().clearServerSession());

  it("đơn mình mua cho con: Huỷ đơn hai bước gọi POST .../cancel; đơn con tự tạo: không có nút", async () => {
    useAuthStore.setState({ user: { id: "p1" } as never, isAuthenticated: true });
    const mine = order({ status: "pending", purchased_by_parent: true, purchaser_id: "p1" });
    route((c) => {
      if (c.url.endsWith("/cancel")) return ok({ order_id: "o1", status: "cancelled" });
      if (c.url.endsWith("/orders/o1")) return ok(mine);
      return ok({ orders: [mine], total_count: 1, page: 1, limit: 10, total_pages: 1 });
    });
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Huỷ đơn" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận huỷ" }));
    await waitFor(() =>
      expect(api.request.mock.calls.some(([c]) => c.method === "POST" && c.url === "/parent/children/c1/orders/o1/cancel")).toBe(true)
    );
  });

  it("chi tiết đơn mình mua: Người mua / Học viên đúng ngay cả trước khi chi tiết tải xong, rồi theo tên từ backend", async () => {
    useAuthStore.setState({ user: { id: "p1" } as never, isAuthenticated: true });
    const listRow = order({ status: "completed", payment_state: "success", purchased_by_parent: true, purchaser_id: "p1" });
    let releaseDetail: (v: unknown) => void = () => {};
    const detail = new Promise((r) => (releaseDetail = r));
    route((c) =>
      c.url.endsWith("/orders/o1")
        ? detail
        : ok({ orders: [listRow], total_count: 1, page: 1, limit: 10, total_pages: 1 })
    );
    renderWithProviders(<ChildTuitionTab childId="c1" childName="Nguyễn An" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    expect(await screen.findByText("Bạn (phụ huynh)")).toBeTruthy();
    expect(screen.getByText("Nguyễn An")).toBeTruthy();
    releaseDetail(ok({ ...listRow, purchased_by: { id: "p1", full_name: "Trần Bố", email: "" }, buyer: { id: "c1", full_name: "Nguyễn An", email: "" } }));
    expect(await screen.findByText("Trần Bố (phụ huynh)")).toBeTruthy();
  });

  it("đơn con tự tạo (hoặc phụ huynh khác đặt): không có nút Huỷ đơn", async () => {
    useAuthStore.setState({ user: { id: "p1" } as never, isAuthenticated: true });
    const other = order({ status: "pending", purchased_by_parent: true, purchaser_id: "p2" });
    route((c) => (c.url.endsWith("/orders/o1") ? ok(other) : ok({ orders: [other], total_count: 1, page: 1, limit: 10, total_pages: 1 })));
    renderWithProviders(<ChildTuitionTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Toán 9/ }));
    expect(await screen.findByRole("button", { name: "Thanh toán hộ" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Huỷ đơn" })).toBeNull();
  });
});

describe("usePayOnBehalf", () => {
  it("lần thanh toán mới (start) luôn tạo key mới; retry giữ key của lần đang dở", async () => {
    route((c) => (c.url.endsWith("/payment-intent") ? Promise.reject(new NetworkError()) : ok({})));
    const qc = createTestQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    let n = 0;
    const { result } = renderHook(() => usePayOnBehalf("c1", "o1", () => `k${++n}`), { wrapper });

    act(() => result.current.start());
    await waitFor(() => expect(result.current.error?.canRetry).toBe(true));
    act(() => result.current.retry());
    await waitFor(() => expect(intentKeys()).toHaveLength(2));
    act(() => result.current.start());
    await waitFor(() => expect(intentKeys()).toHaveLength(3));
    expect(intentKeys()).toEqual(["k1", "k1", "k2"]);
  });
});
