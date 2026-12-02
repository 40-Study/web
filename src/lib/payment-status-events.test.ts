import { describe, expect, it, vi } from "vitest";
import {
  emitPaymentStatus,
  isPaymentDialogOpen,
  markPaymentDialogOpen,
  onPaymentStatus,
  parsePaymentStatusEvent,
} from "./payment-status-events";

describe("parsePaymentStatusEvent", () => {
  it("nhận payload của backend (đơn hàng và mua xu)", () => {
    expect(
      parsePaymentStatusEvent({ reference_type: "order", reference_id: "o1", order_id: "o1", status: "completed", amount: "499000", paid_at: "2026-12-02T03:00:00Z" })
    ).toMatchObject({ reference_type: "order", reference_id: "o1", status: "completed" });
    expect(parsePaymentStatusEvent({ reference_type: "coin_purchase", reference_id: "c1", status: "completed", amount: 10000 })).not.toBeNull();
  });

  it("payload hỏng thì null, không ném lỗi", () => {
    for (const bad of [null, undefined, "x", {}, { reference_type: "order", status: "completed" }, { reference_id: "o1", status: 1 }]) {
      expect(parsePaymentStatusEvent(bad)).toBeNull();
    }
  });
});

describe("bus payment_status", () => {
  it("gửi tới mọi người nghe, huỷ đăng ký thì thôi nhận; một người nghe lỗi không chặn người khác", () => {
    const first = vi.fn(() => {
      throw new Error("boom");
    });
    const second = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const offFirst = onPaymentStatus(first);
    const offSecond = onPaymentStatus(second);
    const ev = { reference_type: "order", reference_id: "o1", status: "completed" };

    emitPaymentStatus(ev);
    expect(first).toHaveBeenCalledWith(ev);
    expect(second).toHaveBeenCalledWith(ev);

    offFirst();
    offSecond();
    emitPaymentStatus(ev);
    expect(second).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});

describe("sổ hộp thanh toán đang mở", () => {
  it("đếm theo id: hai hộp cùng khoản, đóng một hộp vẫn còn mở; bỏ dấu hai lần không làm âm", () => {
    expect(isPaymentDialogOpen("o1")).toBe(false);
    const a = markPaymentDialogOpen("o1");
    const b = markPaymentDialogOpen("o1");
    a();
    a();
    expect(isPaymentDialogOpen("o1")).toBe(true);
    b();
    expect(isPaymentDialogOpen("o1")).toBe(false);
    expect(isPaymentDialogOpen(null)).toBe(false);
  });
});
