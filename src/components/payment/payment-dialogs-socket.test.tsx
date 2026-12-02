/**
 * Thanh toán QR realtime: hộp thanh toán đang mở chuyển màn "thành công" ngay khi socket báo payment_status completed
 * cho đúng khoản của nó, không chờ lượt poll (poll vẫn là dự phòng). Sự kiện của khoản khác không đổi gì. Trong lúc mở,
 * hộp được đánh dấu để thông báo in-app đi kèm không bật thêm toast trùng.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/services/order.service", () => ({
  orderService: { createPaymentIntent: vi.fn(), getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
}));
const verify = vi.fn();
vi.mock("@/services/coin.service", () => ({
  coinService: { verifyPurchase: (...args: unknown[]) => verify(...args) },
}));
vi.mock("@/services/parent-tuition.service", () => ({
  parentTuitionService: { getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
}));

import { orderService } from "@/services/order.service";
import { parentTuitionService } from "@/services/parent-tuition.service";
import type { CoinPurchase } from "@/services/coin.service";
import { emitPaymentStatus, isPaymentDialogOpen } from "@/lib/payment-status-events";
import { OrderPaymentDialog } from "@/components/checkout/order-payment-dialog";
import { CoinPaymentDialog } from "@/components/coins/coin-payment-dialog";
import { ChildOrderPaymentDialog } from "@/components/parent/child-order-payment-dialog";

const clients: QueryClient[] = [];
function withQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  clients.push(qc);
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

const future = () => new Date(Date.now() + 10 * 60_000).toISOString();
const completed = (id: string, type = "order") => ({
  reference_type: type,
  reference_id: id,
  order_id: type === "order" ? id : undefined,
  status: "completed",
  amount: "499000",
  paid_at: "2026-12-02T03:00:00Z",
});

beforeEach(() => {
  vi.mocked(orderService.createPaymentIntent).mockReset();
  vi.mocked(orderService.getPaymentStatus).mockReset();
  vi.mocked(parentTuitionService.getPaymentStatus).mockReset();
  verify.mockReset();
});
afterEach(() => {
  for (const qc of clients.splice(0)) qc.clear();
});

describe("OrderPaymentDialog nghe socket payment_status", () => {
  it("socket báo hoàn tất: màn thành công + onPaid ngay, poll vẫn đang trả processing", async () => {
    vi.mocked(orderService.createPaymentIntent).mockResolvedValue({
      order_id: "o1", payment_code: "PAY1", amount: 499000, currency: "VND", expired_at: future(),
    });
    vi.mocked(orderService.getPaymentStatus).mockResolvedValue({ order_id: "o1", status: "processing", amount: 499000 });
    const onPaid = vi.fn();
    const view = render(
      withQuery(<OrderPaymentDialog orderId="o1" amount={499000} open onOpenChange={vi.fn()} onPaid={onPaid} onRetryExpired={vi.fn()} />)
    );
    await waitFor(() => expect(orderService.getPaymentStatus).toHaveBeenCalled());
    expect(isPaymentDialogOpen("o1")).toBe(true);

    act(() => emitPaymentStatus(completed("other-order")));
    expect(screen.queryByText("Thanh toán thành công!")).toBeNull();

    act(() => emitPaymentStatus(completed("o1")));
    await waitFor(() => expect(screen.getByText("Thanh toán thành công!")).toBeTruthy());
    expect(onPaid).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(isPaymentDialogOpen("o1")).toBe(false);
  });
});

describe("CoinPaymentDialog nghe socket payment_status", () => {
  const purchase: CoinPurchase = {
    id: "cp1", user_id: "u1", coin_amount: 100, bonus_amount: 10, price: 95000, currency: "VND", status: "PENDING",
    payment_reference: "COIN1", created_at: new Date().toISOString(),
    bank_transfer_info: { bank_name: "MB", account_number: "0123", account_name: "FORTEX", content: "40STUDY COIN1" },
  };

  it("job nền hoàn tất lượt mua khi học viên chưa bấm 'Tôi đã chuyển khoản': chuyển màn thành công", async () => {
    render(withQuery(<CoinPaymentDialog purchase={purchase} open onOpenChange={vi.fn()} />));
    expect(isPaymentDialogOpen("cp1")).toBe(true);

    act(() => emitPaymentStatus(completed("cp-other", "coin_purchase")));
    expect(screen.queryByText("Thanh toán thành công!")).toBeNull();

    act(() => emitPaymentStatus(completed("cp1", "coin_purchase")));
    await waitFor(() => expect(screen.getByText("Thanh toán thành công!")).toBeTruthy());
    expect(screen.getByText(/110 xu đã được cộng/)).toBeTruthy();
    expect(verify).not.toHaveBeenCalled();
  });
});

describe("ChildOrderPaymentDialog nghe socket payment_status", () => {
  it("phụ huynh trả hộ: socket báo hoàn tất thì chuyển màn thành công", async () => {
    vi.mocked(parentTuitionService.getPaymentStatus).mockResolvedValue({
      order_id: "o2", status: "processing", amount: 300000, payment_state: "pending",
    });
    render(
      withQuery(
        <ChildOrderPaymentDialog
          childId="child-1"
          orderId="o2"
          intent={{ order_id: "o2", payment_code: "PAY2", amount: 300000, currency: "VND", expired_at: future() }}
          open
          onOpenChange={vi.fn()}
        />
      )
    );
    await waitFor(() => expect(parentTuitionService.getPaymentStatus).toHaveBeenCalled());

    act(() => emitPaymentStatus(completed("o2")));
    await waitFor(() => expect(screen.getByText("Thanh toán hộ thành công!")).toBeTruthy());
  });
});
