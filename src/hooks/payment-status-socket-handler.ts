import type { QueryClient } from "@tanstack/react-query";
import { emitPaymentStatus, parsePaymentStatusEvent } from "@/lib/payment-status-events";
import { invalidateAfterEnrollment } from "./queries/open-class-keys";
import { coinKeys } from "./queries/use-coins";
import { orderKeys } from "./queries/use-orders";
import { parentTuitionKeys } from "./queries/use-parent-tuition";
import { platformFeeKeys } from "./queries/use-platform-fee";

/**
 * Xử lý sự kiện socket `payment_status`: báo cho hộp thanh toán đang mở (nếu có) rồi làm mới dữ liệu liên quan, để cả
 * khi hộp đã đóng thì danh sách đơn, "Khoá học của tôi", ví xu và đơn của con đều đúng mà không cần tải lại trang.
 * Toast "Thanh toán thành công" đến từ thông báo in-app backend tạo cùng lúc (sự kiện `notification`).
 */
export function handlePaymentStatusMessage(qc: QueryClient, payload: unknown) {
  const event = parsePaymentStatusEvent(payload);
  if (!event) return;
  emitPaymentStatus(event);
  if (event.status !== "completed") return;
  switch (event.reference_type) {
    case "order":
      void qc.invalidateQueries({ queryKey: orderKeys.all });
      void qc.invalidateQueries({ queryKey: parentTuitionKeys.all });
      invalidateAfterEnrollment(qc);
      break;
    case "coin_purchase":
      void qc.invalidateQueries({ queryKey: coinKeys.all });
      break;
    case "platform_fee_invoice":
      // Hạn mới, mở khoá (banner / chuyển trang của PlatformFeeLockGuard), danh sách hoá đơn.
      void qc.invalidateQueries({ queryKey: platformFeeKeys.all });
      break;
  }
}
