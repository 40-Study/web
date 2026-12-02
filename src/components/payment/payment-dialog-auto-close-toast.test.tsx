/**
 * Luồng thật khi hộp thanh toán tự đóng lúc thành công: backend đẩy payment_status rồi vài ms sau mới tới thông báo
 * in-app payment_success. Hộp nhận payment_status, gọi onPaid, trang đóng hộp (bỏ dấu "đang mở") TRƯỚC khi thông báo
 * tới. Thông báo đó không được bật thêm toast "Thanh toán thành công" thứ hai; thông báo của khoản khác vẫn bật.
 *
 * Kèm: phụ huynh trả hộ, một lượt poll gửi đi trước khi socket báo xong, về sau với "processing", không kéo hộp về
 * màn chờ.
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toastMock = vi.hoisted(() =>
  Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() })
);
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/services/order.service", () => ({
  orderService: { createPaymentIntent: vi.fn(), getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
}));
vi.mock("@/services/parent-tuition.service", () => ({
  parentTuitionService: { getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
  parentTuitionErrorMessage: (_e: unknown, fallback: string) => fallback,
}));

import { orderService } from "@/services/order.service";
import { parentTuitionService, type ParentPaymentStatus } from "@/services/parent-tuition.service";
import { emitPaymentStatus } from "@/lib/payment-status-events";
import { useAuthStore } from "@/stores/auth.store";
import { useNotificationSocket } from "@/hooks/use-notification-socket";
import { OrderPaymentDialog } from "@/components/checkout/order-payment-dialog";
import { ChildOrderPaymentDialog } from "@/components/parent/child-order-payment-dialog";

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send() {}
  close() {
    this.readyState = 3;
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const future = () => new Date(Date.now() + 10 * 60_000).toISOString();
const statusFrame = (id: string) => ({
  event: "payment_status",
  payload: { reference_type: "order", reference_id: id, order_id: id, status: "completed", amount: "499000" },
});
const noticeFrame = (id: string) => ({
  event: "notification",
  payload: {
    id: "n-" + id, title: "Thanh toán thành công", content: "Đơn hàng đã nhận 499.000đ.",
    notification_type: "payment_success", reference_type: "order", reference_id: id, created_at: "2026-12-03T00:00:00Z",
  },
});

function Socket() {
  useNotificationSocket();
  return null;
}

/** Trang checkout: đóng hộp ngay khi onPaid, như checkout/page.tsx. */
function CheckoutPage({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Socket />
      <OrderPaymentDialog orderId={orderId} amount={499000} open={open} onOpenChange={setOpen} onPaid={() => setOpen(false)} onRetryExpired={vi.fn()} />
      <span data-testid="dialog-state">{open ? "open" : "closed"}</span>
    </>
  );
}

const clients: QueryClient[] = [];
function withQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  clients.push(qc);
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  FakeWebSocket.instances = [];
  toastMock.mockReset();
  vi.stubGlobal("WebSocket", FakeWebSocket);
  vi.stubEnv("NEXT_PUBLIC_WS_URL", "ws://test.local/api/ws");
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  useAuthStore.getState().setSessionStatus("authenticated");
  vi.mocked(orderService.createPaymentIntent).mockReset();
  vi.mocked(orderService.getPaymentStatus).mockReset();
  vi.mocked(parentTuitionService.getPaymentStatus).mockReset();
});
afterEach(() => {
  for (const qc of clients.splice(0)) qc.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  useAuthStore.getState().reset();
});

describe("hộp thanh toán tự đóng khi thành công", () => {
  it("thông báo payment_success tới sau khi hộp đã đóng: không bật toast trùng; khoản khác vẫn bật", async () => {
    vi.mocked(orderService.createPaymentIntent).mockResolvedValue({
      order_id: "o-auto", payment_code: "PAYA", amount: 499000, currency: "VND", expired_at: future(),
    });
    vi.mocked(orderService.getPaymentStatus).mockResolvedValue({ order_id: "o-auto", status: "processing", amount: 499000 });
    render(withQuery(<CheckoutPage orderId="o-auto" />));
    await waitFor(() => expect(orderService.getPaymentStatus).toHaveBeenCalled());
    const ws = FakeWebSocket.instances[0];

    act(() => ws.receive(statusFrame("o-auto")));
    await waitFor(() => expect(screen.getByTestId("dialog-state").textContent).toBe("closed"));
    act(() => ws.receive(noticeFrame("o-auto")));
    expect(toastMock).not.toHaveBeenCalled();

    act(() => ws.receive(noticeFrame("o-unrelated")));
    expect(toastMock).toHaveBeenCalledTimes(1);
  });
});

describe("phụ huynh trả hộ: poll cũ không kéo hộp về màn chờ", () => {
  it("socket báo xong, rồi lượt poll gửi trước đó về với processing: vẫn ở màn thành công", async () => {
    let resolvePoll: (v: ParentPaymentStatus) => void = () => undefined;
    vi.mocked(parentTuitionService.getPaymentStatus).mockImplementation(
      () => new Promise<ParentPaymentStatus>((resolve) => (resolvePoll = resolve))
    );
    render(
      withQuery(
        <ChildOrderPaymentDialog
          childId="child-1"
          orderId="o-parent"
          intent={{ order_id: "o-parent", payment_code: "PAYP", amount: 300000, currency: "VND", expired_at: future() }}
          open
          onOpenChange={vi.fn()}
        />
      )
    );
    await waitFor(() => expect(parentTuitionService.getPaymentStatus).toHaveBeenCalled());

    act(() => emitPaymentStatus(statusFrame("o-parent").payload));
    await waitFor(() => expect(screen.getByText("Thanh toán hộ thành công!")).toBeTruthy());
    await act(async () => {
      resolvePoll({ order_id: "o-parent", status: "processing", amount: 300000, payment_state: "pending" });
      await new Promise((r) => setTimeout(r, 50)); // để kết quả poll kịp ghi vào cache và render lại
    });
    expect(screen.getByText("Thanh toán hộ thành công!")).toBeTruthy();
  });
});
