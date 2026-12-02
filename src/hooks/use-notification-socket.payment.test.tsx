/**
 * Thanh toán QR realtime qua socket thông báo:
 * - sự kiện payment_status được chuyển cho hộp thanh toán (bus) và làm mới dữ liệu;
 * - thông báo in-app payment_success bật toast khi hộp đã đóng (người dùng vẫn được báo), nhưng không bật trùng khi hộp
 *   của đúng khoản đó đang mở (hộp đã hiện màn thành công).
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: vi.fn() }));

import { toast } from "sonner";
import { markPaymentDialogOpen, onPaymentStatus } from "@/lib/payment-status-events";
import { useAuthStore } from "@/stores/auth.store";
import { createWrapper } from "@/test-utils/query-wrapper";
import { useNotificationSocket } from "./use-notification-socket";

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
  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }
  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const paymentSuccess = (referenceId: string) => ({
  event: "notification",
  payload: {
    id: "n-" + referenceId,
    title: "Thanh toán thành công",
    content: "Đơn hàng ORD-1 đã nhận 499.000đ.",
    notification_type: "payment_success",
    reference_type: "order",
    reference_id: referenceId,
    created_at: "2026-12-02T03:00:00Z",
  },
});

describe("useNotificationSocket — thanh toán", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.mocked(toast).mockReset();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "ws://test.local/api/ws");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    useAuthStore.getState().setSessionStatus("authenticated");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    useAuthStore.getState().reset();
  });

  function connected() {
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper() });
    const ws = FakeWebSocket.instances[0];
    act(() => ws.open());
    return ws;
  }

  it("payment_status được chuyển cho hộp thanh toán đang nghe", () => {
    const ws = connected();
    const heard = vi.fn();
    const off = onPaymentStatus(heard);
    act(() => ws.receive({ event: "payment_status", payload: { reference_type: "order", reference_id: "o1", order_id: "o1", status: "completed", amount: "499000" } }));
    off();
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ reference_id: "o1", status: "completed" }));
  });

  it("hộp đã đóng: thông báo thanh toán thành công vẫn bật toast, có nút Xem", () => {
    const ws = connected();
    act(() => ws.receive(paymentSuccess("o-closed")));
    expect(toast).toHaveBeenCalledTimes(1);
    expect(vi.mocked(toast).mock.calls[0][0]).toBe("Thanh toán thành công");
    expect(vi.mocked(toast).mock.calls[0][1]).toMatchObject({ action: { label: "Xem" } });
  });

  it("hộp của đúng khoản đang mở: không bật toast trùng; khoản khác vẫn bật", () => {
    const ws = connected();
    const unmark = markPaymentDialogOpen("o-open");
    act(() => ws.receive(paymentSuccess("o-open")));
    expect(toast).not.toHaveBeenCalled();
    act(() => ws.receive(paymentSuccess("o-elsewhere")));
    expect(toast).toHaveBeenCalledTimes(1);
    unmark();
  });
});
