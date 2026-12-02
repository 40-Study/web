/** Poll trạng thái thanh toán hộ: dừng khi payment_state là kết quả cuối, chạy tiếp khi còn chờ/đang đối soát. */
import { describe, expect, it } from "vitest";
import type { ParentPaymentStatus } from "@/services/parent-tuition.service";
import { PAYMENT_FINAL_CHECK_WINDOW_MS, PAYMENT_STATUS_POLL_INTERVAL_MS, keepCompletedPaymentStatus } from "./use-orders";
import { nextParentPaymentPollDelay } from "./use-parent-tuition";

const NOW = Date.parse("2026-11-29T10:00:00Z");
const EXPIRES = "2026-11-29T10:30:00Z";

describe("nextParentPaymentPollDelay", () => {
  it("dừng khi success hoặc failed, kể cả status thô vẫn là processing", () => {
    expect(nextParentPaymentPollDelay({ status: "processing", payment_state: "success" }, EXPIRES, NOW)).toBe(false);
    expect(nextParentPaymentPollDelay({ status: "processing", payment_state: "failed" }, EXPIRES, NOW)).toBe(false);
  });

  it("poll tiếp 5s khi pending / unknown (đang đối soát) và chưa quá cửa sổ", () => {
    expect(nextParentPaymentPollDelay({ status: "processing", payment_state: "pending" }, EXPIRES, NOW)).toBe(PAYMENT_STATUS_POLL_INTERVAL_MS);
    expect(nextParentPaymentPollDelay({ status: "processing", payment_state: "unknown" }, EXPIRES, NOW)).toBe(PAYMENT_STATUS_POLL_INTERVAL_MS);
    expect(nextParentPaymentPollDelay(undefined, EXPIRES, NOW)).toBe(PAYMENT_STATUS_POLL_INTERVAL_MS);
  });

  it("dừng sau hạn mã + cửa sổ đối chiếu dù chưa có kết quả cuối", () => {
    const after = Date.parse(EXPIRES) + PAYMENT_FINAL_CHECK_WINDOW_MS + 1;
    expect(nextParentPaymentPollDelay({ status: "processing", payment_state: "unknown" }, EXPIRES, after)).toBe(false);
  });
});

describe("keepCompletedPaymentStatus", () => {
  const done: ParentPaymentStatus = { order_id: "o", status: "completed", amount: 1, payment_state: "success" };
  const waiting: ParentPaymentStatus = { order_id: "o", status: "processing", amount: 1, payment_state: "pending" };
  it("không hạ từ đã thanh toán về đang chờ; còn lại lấy kết quả mới", () => {
    expect(keepCompletedPaymentStatus(done, waiting)).toBe(done);
    expect(keepCompletedPaymentStatus(waiting, done)).toBe(done);
    expect(keepCompletedPaymentStatus(undefined, waiting)).toBe(waiting);
  });
});
