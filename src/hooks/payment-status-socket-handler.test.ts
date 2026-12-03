/**
 * Sự kiện socket payment_status (kể cả khi hộp thanh toán đã đóng): làm mới danh sách đơn, đơn của con, khoá học vừa
 * ghi danh, hoặc ví xu; và báo cho hộp đang mở qua bus.
 */
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { onPaymentStatus } from "@/lib/payment-status-events";
import { handlePaymentStatusMessage } from "./payment-status-socket-handler";

function invalidatedKeys(qc: QueryClient) {
  const spy = vi.spyOn(qc, "invalidateQueries");
  return () => spy.mock.calls.map(([filters]) => JSON.stringify((filters as { queryKey?: unknown })?.queryKey));
}

describe("handlePaymentStatusMessage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("đơn hoàn tất: làm mới đơn, đơn của con, lớp/khoá vừa ghi danh, và báo bus", () => {
    const qc = new QueryClient();
    const keys = invalidatedKeys(qc);
    const heard = vi.fn();
    const off = onPaymentStatus(heard);
    handlePaymentStatusMessage(qc, { reference_type: "order", reference_id: "o1", order_id: "o1", status: "completed", amount: "1" });
    off();

    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ reference_id: "o1" }));
    expect(keys()).toEqual(expect.arrayContaining(['["orders"]', '["parent-tuition"]']));
    expect(keys().length).toBeGreaterThan(2); // + cache lớp/khoá của invalidateAfterEnrollment
    expect(keys()).not.toContain('["coins"]');
  });

  it("mua xu hoàn tất: làm mới ví xu", () => {
    const qc = new QueryClient();
    const keys = invalidatedKeys(qc);
    handlePaymentStatusMessage(qc, { reference_type: "coin_purchase", reference_id: "c1", status: "completed" });
    expect(keys()).toEqual(['["coins"]']);
  });

  it("hoá đơn phí sàn được ghi nhận: làm mới dữ liệu phí sàn (hạn mới, mở khoá)", () => {
    const qc = new QueryClient();
    const keys = invalidatedKeys(qc);
    handlePaymentStatusMessage(qc, { reference_type: "platform_fee_invoice", reference_id: "i1", status: "completed" });
    expect(keys()).toEqual(['["platform-fee"]']);
  });

  it("payload hỏng: bỏ qua, không làm mới, không báo bus", () => {
    const qc = new QueryClient();
    const keys = invalidatedKeys(qc);
    const heard = vi.fn();
    const off = onPaymentStatus(heard);
    handlePaymentStatusMessage(qc, { status: "completed" });
    off();
    expect(heard).not.toHaveBeenCalled();
    expect(keys()).toEqual([]);
  });
});
