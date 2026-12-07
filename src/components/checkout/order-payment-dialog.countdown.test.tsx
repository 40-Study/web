/**
 * Đặt đơn, huỷ đơn rồi đặt lại: đồng hồ "Hết hạn sau" của đơn mới phải chạy từ hạn của đơn mới, không dính hạn / trạng
 * thái của đơn cũ.
 */

import { act, cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/services/order.service", () => ({
  orderService: { createPaymentIntent: vi.fn(), getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
}));

import { orderService } from "@/services/order.service";
import { OrderPaymentDialog } from "./order-payment-dialog";

const MINUTE = 60_000;

function intentFor(orderId: string, expiresInMs: number) {
  return {
    order_id: orderId,
    payment_code: `FX${orderId}`,
    amount: 499000,
    currency: "VND",
    expired_at: new Date(Date.now() + expiresInMs).toISOString(),
    bank_transfer_info: { bank_name: "MB Bank", account_number: "0123456789", account_name: "FORTEX", content: `FX${orderId}` },
  };
}

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const ui = (orderId: string | null, open: boolean) => (
    <QueryClientProvider client={qc}>
      <OrderPaymentDialog
        orderId={orderId}
        amount={499000}
        open={open}
        onOpenChange={vi.fn()}
        onPaid={vi.fn()}
        onRetryExpired={vi.fn()}
      />
    </QueryClientProvider>
  );
  const view = render(ui("order-a", true));
  return { rerenderWith: (orderId: string | null, open: boolean) => view.rerender(ui(orderId, open)) };
}

const countdownText = () => screen.getByText(/Hết hạn sau/).textContent;
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

describe("OrderPaymentDialog: đồng hồ đếm ngược sau khi huỷ rồi đặt lại", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
    vi.mocked(orderService.createPaymentIntent).mockReset();
    vi.mocked(orderService.getPaymentStatus).mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("đơn mới chạy từ hạn của đơn mới và tiếp tục giảm từng giây", async () => {
    vi.mocked(orderService.createPaymentIntent).mockImplementation(async (id: string) =>
      id === "order-a" ? intentFor("order-a", 30 * MINUTE) : intentFor("order-b", 90 * MINUTE)
    );
    vi.mocked(orderService.getPaymentStatus).mockImplementation(async (id) => ({ order_id: id, status: "processing", amount: 499000 }));
    const { rerenderWith } = setup();
    await flush();
    expect(countdownText()).toContain("30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(countdownText()).toContain("29:57");

    // Huỷ đơn A: hộp đóng; đặt lại: đơn B mở hộp.
    rerenderWith(null, false);
    await flush();
    rerenderWith("order-b", true);
    await flush();
    expect(countdownText()).toContain("01:30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(countdownText()).toContain("01:29:55");
  });

  it("đổi thẳng sang đơn khác khi hộp vẫn mở: đồng hồ theo đơn mới", async () => {
    vi.mocked(orderService.createPaymentIntent).mockImplementation(async (id: string) =>
      id === "order-a" ? intentFor("order-a", 30 * MINUTE) : intentFor("order-b", 90 * MINUTE)
    );
    vi.mocked(orderService.getPaymentStatus).mockImplementation(async (id) => ({ order_id: id, status: "processing", amount: 499000 }));
    const { rerenderWith } = setup();
    await flush();
    rerenderWith("order-b", true);
    await flush();
    expect(countdownText()).toContain("01:30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(countdownText()).toContain("01:29:58");
  });

  it("đơn cũ đã hết hạn (đồng hồ về 0, đối chiếu lần cuối): đơn mới vẫn đếm lại từ đầu", async () => {
    vi.mocked(orderService.createPaymentIntent).mockImplementation(async (id: string) =>
      id === "order-a" ? intentFor("order-a", 2000) : intentFor("order-b", 90 * MINUTE)
    );
    vi.mocked(orderService.getPaymentStatus).mockImplementation(async (id) => ({ order_id: id, status: "processing", amount: 499000 }));
    const { rerenderWith } = setup();
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(screen.getByText(/Đã hết thời gian chuyển khoản/)).toBeTruthy();
    rerenderWith(null, false);
    await flush();
    rerenderWith("order-b", true);
    await flush();
    expect(countdownText()).toContain("01:30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(countdownText()).toContain("01:29:56");
  });

  it("đơn cũ bị từ chối vì hết hạn giữ chỗ: đơn mới không dính màn hết hạn và đếm lại", async () => {
    const { ApiError } = await import("@/lib/errors");
    vi.mocked(orderService.createPaymentIntent).mockImplementation(async (id: string) => {
      if (id === "order-a") throw new ApiError(409, "ERR_ORDER_EXPIRED", "Đơn hàng đã hết hạn giữ chỗ.");
      return intentFor("order-b", 90 * MINUTE);
    });
    vi.mocked(orderService.getPaymentStatus).mockImplementation(async (id) => ({ order_id: id, status: "processing", amount: 499000 }));
    const { rerenderWith } = setup();
    await flush();
    expect(screen.getByText("Đơn hàng đã hết hạn")).toBeTruthy();
    rerenderWith("order-b", true);
    await flush();
    expect(countdownText()).toContain("01:30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(countdownText()).toContain("01:29:58");
  });

  it("đóng rồi mở lại hộp: hỏi lại server và đếm theo hạn server trả về lần này", async () => {
    let call = 0;
    vi.mocked(orderService.createPaymentIntent).mockImplementation(async (id: string) => {
      call += 1;
      return intentFor(id, call === 1 ? 30 * MINUTE : 90 * MINUTE);
    });
    vi.mocked(orderService.getPaymentStatus).mockImplementation(async (id) => ({ order_id: id, status: "processing", amount: 499000 }));
    const { rerenderWith } = setup();
    await flush();
    expect(countdownText()).toContain("30:00");
    rerenderWith("order-a", false);
    await flush();
    rerenderWith("order-a", true);
    await flush();
    expect(orderService.createPaymentIntent).toHaveBeenCalledTimes(2);
    expect(countdownText()).toContain("01:30:00");
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(countdownText()).toContain("01:29:57");
  });
});
