/**
 * "Đơn hàng của tôi" (B3, QA vòng 2 N1): đơn còn mở phải tiếp tục thanh toán và huỷ được; đơn đã
 * xong/đã quá hạn thì không còn nút hành động.
 */

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "@/lib/errors";
import type { Order } from "@/services/order.service";
import MyOrdersPage from "./page";

const mockCancel = vi.fn();
const mockRefetch = vi.fn();
const mockCreateOrder = vi.fn();
const mockCheckPayment = vi.fn();
let mockOrders: Order[] = [];

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/hooks/queries/use-orders", () => ({
  useMyOrders: () => ({
    data: { orders: mockOrders, total_count: mockOrders.length, page: 1, limit: 10, total_pages: 1 },
    isLoading: false,
    isError: false,
    error: null,
    refetch: mockRefetch,
  }),
  useCancelOrder: () => ({ mutate: mockCancel, isPending: false }),
  useCreateOrder: () => ({ mutate: mockCreateOrder, isPending: false }),
  useCheckPayment: () => ({ mutateAsync: mockCheckPayment, isPending: false }),
  PAYMENT_RECONCILING_NOTICE: "Đơn đang được đối chiếu, bạn có thể đóng cửa sổ và xem lại tại Đơn hàng của tôi.",
  REFUND_NEEDED_NOTICE: "Đã nhận tiền sau khi đơn đóng, ForteX sẽ hoàn tiền cho bạn",
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Hộp thanh toán thật gọi API — ở đây chỉ cần biết trang mở nó cho ĐÚNG đơn.
vi.mock("@/components/checkout/order-payment-dialog", () => ({
  OrderPaymentDialog: ({ orderId, open }: { orderId: string | null; open: boolean }) =>
    open ? <div data-testid="payment-dialog">{orderId}</div> : null,
}));

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: "order-1",
    order_number: "ORD-QA-1",
    subtotal: 499000,
    discount_amount: 0,
    tax_amount: 0,
    total_amount: 499000,
    currency: "VND",
    status: "pending",
    items: [
      { id: "item-1", course_id: "course-1", course_name: "Lập trình Go", price: 499000, discount_amount: 0, final_price: 499000 },
    ],
    created_at: "2026-09-28T08:00:00+07:00",
    expires_at: new Date(Date.now() + 3 * 3600_000).toISOString(),
    ...overrides,
  };
}

describe("MyOrdersPage", () => {
  beforeEach(() => {
    mockCancel.mockReset();
    mockRefetch.mockReset();
    mockCreateOrder.mockReset();
    mockCheckPayment.mockReset();
    vi.mocked(toast.info).mockClear();
    mockOrders = [];
  });

  // Review backend #76 MAJOR 2: đơn hết hạn (đã "expired" hoặc quá hạn giữ) → "Tạo đơn mới" cho
  // đúng các khoá của đơn đó, rồi mở thanh toán cho ĐƠN MỚI. Re-review vòng 2: đơn từng có mã phải
  // được backend đối chiếu lần cuối (check-payment) TRƯỚC khi tạo đơn mới.
  it("đơn hết hạn có nút Tạo đơn mới: đối chiếu trước, tạo đơn cho đúng khoá rồi mở thanh toán đơn mới", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "old-expired", status: "expired", amount: 499000 });
    mockOrders = [
      makeOrder({ id: "old-expired", status: "expired", expires_at: null }),
      makeOrder({ id: "done", order_number: "ORD-QA-2", status: "completed", expires_at: null }),
    ];
    render(<MyOrdersPage />);

    const buttons = screen.getAllByRole("button", { name: "Tạo đơn mới" });
    expect(buttons).toHaveLength(1);
    expect(screen.getByText(/Đơn đã hết hạn giữ chỗ/)).toBeTruthy();

    fireEvent.click(buttons[0]);
    await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
    expect(mockCheckPayment).toHaveBeenCalledWith("old-expired");
    const [dto, callbacks] = mockCreateOrder.mock.calls[0];
    expect(dto).toMatchObject({ source: "buy_now", course_ids: ["course-1"] });
    expect(typeof dto.idempotency_key).toBe("string");

    act(() => callbacks.onSuccess(makeOrder({ id: "order-new", status: "pending" })));
    expect(screen.getByTestId("payment-dialog").textContent).toBe("order-new");
  });

  // Review web #163 M2: buy_now chỉ nhận lớp qua class_selections, nên đặt lại phải gửi lớp đã chọn ở đơn cũ.
  it("đặt lại đơn hết hạn: gửi lại lớp đã chọn của từng khoá (class_selections), khoá không có lớp thì bỏ qua", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "old", status: "expired", amount: 1 });
    mockOrders = [
      makeOrder({
        id: "old",
        status: "expired",
        expires_at: null,
        items: [
          { id: "i1", course_id: "course-1", course_name: "A", price: 1, discount_amount: 0, final_price: 1, class_id: "k1", class_name: "Lớp tối" },
          { id: "i2", course_id: "course-2", course_name: "B", price: 1, discount_amount: 0, final_price: 1, class_id: null },
        ],
      }),
    ];
    render(<MyOrdersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tạo đơn mới" }));
    await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
    expect(mockCreateOrder.mock.calls[0][0]).toMatchObject({
      course_ids: ["course-1", "course-2"],
      class_selections: [{ course_id: "course-1", class_id: "k1" }],
    });
  });

  it("đặt lại đơn không có lớp: KHÔNG gửi class_selections (payload cũ)", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "old", status: "expired", amount: 1 });
    mockOrders = [makeOrder({ id: "old", status: "expired", expires_at: null })];
    render(<MyOrdersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tạo đơn mới" }));
    await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
    expect(mockCreateOrder.mock.calls[0][0]).not.toHaveProperty("class_selections");
  });

  it("lớp cũ đã đầy (409 CLASS_FULL): useCreateOrder không toast nên trang tự báo tên lớp và chỉ đường về trang khoá học", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "old", status: "expired", amount: 1 });
    mockOrders = [
      makeOrder({
        id: "old",
        status: "expired",
        expires_at: null,
        items: [{ id: "i1", course_id: "course-1", course_name: "A", price: 1, discount_amount: 0, final_price: 1, class_id: "k1", class_name: "Lớp tối" }],
      }),
    ];
    render(<MyOrdersPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tạo đơn mới" }));
    await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
    act(() => mockCreateOrder.mock.calls[0][1].onError(new ApiError(409, "CLASS_FULL", "full", undefined, { class_id: "k1" })));
    expect(toast.error).toHaveBeenCalledWith("Lớp Lớp tối vừa hết chỗ, chọn lớp khác ở trang khoá học rồi đặt lại.");
  });

  it("khoá học theo lớp vừa hết lớp mở (409 COURSE_NO_OPEN_CLASS): báo kèm nút 'Xem khoá học' về đúng khoá", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "old", status: "expired", amount: 1 });
    mockOrders = [
      makeOrder({
        id: "old",
        status: "expired",
        expires_at: null,
        items: [{ id: "i1", course_id: "course-1", course_name: "A", price: 1, discount_amount: 0, final_price: 1, class_id: null }],
      }),
    ];
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    try {
      render(<MyOrdersPage />);
      fireEvent.click(screen.getByRole("button", { name: "Tạo đơn mới" }));
      await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
      act(() => mockCreateOrder.mock.calls[0][1].onError(new ApiError(409, "COURSE_NO_OPEN_CLASS", "no class")));
      const [message, options] = vi.mocked(toast.error).mock.calls.at(-1) as [string, { action: { label: string; onClick: () => void } }];
      expect(message).toBe("Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng");
      expect(options.action.label).toBe("Xem khoá học");
      options.action.onClick();
      expect(assign).toHaveBeenCalledWith("/courses/course-1");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["đã thanh toán trong hạn", { status: "completed" }],
    ["nhận tiền sau hạn (chờ hoàn tiền)", { status: "expired", late_payment_received: true }],
    ["chưa xác minh được", { status: "processing" }],
    // Review #76 final: đơn đã expired (vd chốt khi ngân hàng lỗi 24h) mà lần kiểm này ngân hàng vẫn
    // lỗi: chưa biết tiền đã về chưa, không được tạo đơn mới.
    ["ngân hàng lỗi (đơn expired)", { status: "expired", bank_unavailable: true }],
  ])("đơn hết hạn từng có mã, backend báo %s → KHÔNG tạo đơn mới", async (_label, checked) => {
    mockCheckPayment.mockResolvedValue({ order_id: "had-code", amount: 499000, ...checked });
    mockOrders = [makeOrder({ id: "had-code", status: "expired", expires_at: null })];
    render(<MyOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Tạo đơn mới" }));
    await waitFor(() => expect(mockCheckPayment).toHaveBeenCalledWith("had-code"));
    await act(async () => {});
    expect(mockCreateOrder).not.toHaveBeenCalled();
  });

  // Review #76 vòng 3: đơn processing quá hạn mã = đang đối chiếu. Chỉ có "Kiểm tra thanh toán":
  // hỏi backend rồi tải lại danh sách, TUYỆT ĐỐI không tạo đơn mới hay huỷ.
  it("đơn đang đối chiếu: Kiểm tra thanh toán gọi check-payment, tải lại, không tạo đơn / không huỷ", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "reconciling", status: "processing", amount: 499000, reconciling: true });
    mockOrders = [makeOrder({ id: "reconciling", status: "processing", expires_at: new Date(Date.now() - 60_000).toISOString() })];
    render(<MyOrdersPage />);

    expect(screen.getByText("Đang đối chiếu")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Huỷ đơn" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tạo đơn mới" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra thanh toán" }));
    await waitFor(() => expect(mockCheckPayment).toHaveBeenCalledWith("reconciling"));
    await waitFor(() => expect(mockRefetch).toHaveBeenCalled());
    expect(mockCreateOrder).not.toHaveBeenCalled();
    expect(mockCancel).not.toHaveBeenCalled();
  });

  // Review #76 final: ngân hàng lỗi ≠ chưa có giao dịch. useCheckPayment đã toast "ngân hàng lỗi,
  // thử lại sau"; trang không được báo thêm "Chưa ghi nhận giao dịch".
  it.each([
    ["cancelled", /Chưa ghi nhận giao dịch/],
    ["expired", /Không tìm thấy giao dịch/],
  ] as const)("kiểm tra đơn %s khi ngân hàng lỗi: không báo 'chưa có giao dịch'", async (status, notFoundText) => {
    mockCheckPayment.mockResolvedValue({ order_id: "closed", status, amount: 499000, bank_unavailable: true });
    mockOrders = [makeOrder({ id: "closed", status, expires_at: null, payment_code_issued: true })];
    render(<MyOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra thanh toán" }));
    await waitFor(() => expect(mockRefetch).toHaveBeenCalled());
    const infoTexts = vi.mocked(toast.info).mock.calls.map((c) => String(c[0]));
    expect(infoTexts.some((t) => notFoundText.test(t))).toBe(false);
  });

  it("kiểm tra đơn đã huỷ, ngân hàng trả không có giao dịch: báo chưa ghi nhận giao dịch", async () => {
    mockCheckPayment.mockResolvedValue({ order_id: "closed", status: "cancelled", amount: 499000 });
    mockOrders = [makeOrder({ id: "closed", status: "cancelled", expires_at: null, payment_code_issued: true })];
    render(<MyOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra thanh toán" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Chưa ghi nhận giao dịch nào cho đơn đã huỷ này."));
  });

  it("hiện tên khoá, ngày tạo và 2 hành động cho đơn đang chờ", () => {
    mockOrders = [makeOrder({})];
    render(<MyOrdersPage />);

    expect(screen.getByText("Lập trình Go")).toBeTruthy();
    // Ngày tạo lấy đúng created_at của backend (giờ Việt Nam), không phải thời điểm render.
    expect(screen.getByText("28/09/2026 08:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tiếp tục thanh toán" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Huỷ đơn" })).toBeTruthy();
  });

  it("Tiếp tục thanh toán mở hộp thanh toán cho đúng đơn", () => {
    mockOrders = [makeOrder({ id: "order-processing", status: "processing" })];
    render(<MyOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục thanh toán" }));
    expect(screen.getByTestId("payment-dialog").textContent).toBe("order-processing");
  });

  it("Huỷ đơn phải xác nhận rồi mới gọi huỷ đúng đơn", () => {
    mockOrders = [makeOrder({ id: "order-cancel" })];
    render(<MyOrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Huỷ đơn" }));
    expect(mockCancel).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Huỷ đơn" }));
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockCancel.mock.calls[0][0]).toBe("order-cancel");
  });

  it("đơn đã hoàn tất hoặc đã quá hạn giữ thì không còn nút hành động", () => {
    mockOrders = [
      makeOrder({ id: "done", status: "completed", expires_at: null }),
      makeOrder({ id: "late", order_number: "ORD-QA-2", expires_at: new Date(Date.now() - 60_000).toISOString() }),
    ];
    render(<MyOrdersPage />);

    expect(screen.queryByRole("button", { name: "Tiếp tục thanh toán" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Huỷ đơn" })).toBeNull();
    const cards = screen.getAllByRole("article");
    expect(within(cards[0]).getByText("Hoàn tất")).toBeTruthy();
    expect(within(cards[1]).getByText("Hết hạn")).toBeTruthy();
  });
});
