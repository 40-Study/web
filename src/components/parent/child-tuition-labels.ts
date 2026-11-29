/**
 * Nhãn tiếng Việt cho học phí phụ huynh. `payment_state` là trạng thái rút gọn backend tính cho phụ huynh; `status` của
 * đơn vẫn dùng nhãn chung `ORDER_STATUS_LABEL` (services/order.service.ts).
 */

import type { PaymentState } from "@/services/parent-tuition.service";

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  pending: "Chưa thanh toán",
  success: "Đã thanh toán",
  failed: "Không thành công",
  unknown: "Đang đối soát",
};

/** Giải thích một dòng dưới nhãn, để phụ huynh biết cần làm gì. */
export const PAYMENT_STATE_HINT: Record<PaymentState, string> = {
  pending: "Đơn đang chờ thanh toán. Bạn có thể thanh toán hộ con.",
  success: "Đơn đã được thanh toán và khoá học đã có trong tài khoản của con.",
  failed: "Đơn đã huỷ hoặc hết hạn. Con cần tạo đơn mới nếu vẫn muốn mua.",
  unknown: "Hệ thống đang đối chiếu với ngân hàng. Nếu đã chuyển khoản, đừng chuyển lại.",
};

export const PAYMENT_STATE_BADGE: Record<PaymentState, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  success: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  failed: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  unknown: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
};

/** Bộ lọc theo `status` của đơn (query `?status=` của backend, cùng tập với /orders/me). */
export const ORDER_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "processing", label: "Đang chờ chuyển khoản" },
  { value: "completed", label: "Hoàn tất" },
  { value: "cancelled", label: "Đã huỷ" },
  { value: "expired", label: "Hết hạn" },
  { value: "refunded", label: "Đã hoàn tiền" },
];

export function paymentStateLabel(state: string | undefined): string {
  return (state && PAYMENT_STATE_LABEL[state as PaymentState]) || "Không rõ";
}

export function paymentStateBadge(state: string | undefined): string {
  return (state && PAYMENT_STATE_BADGE[state as PaymentState]) || PAYMENT_STATE_BADGE.unknown;
}
