/**
 * Order service
 * Endpoints: /orders
 *
 * LƯU Ý: khác với phần lớn API khác, các handler order/payment KHÔNG dùng
 * envelope {message, data} — trả thẳng OrderResponse/PaymentIntentResponse…
 * ở top-level JSON. Đã đối chiếu internal/handler/order_handler.go và
 * internal/dto/orderDTO.go (2026-09-09).
 *
 * createOrder / createPaymentIntent / checkPayment đi qua businessRequestRaw (không envelope) để giữ `code` của
 * 403 ERR_PARENT_CANNOT_PURCHASE mà interceptor chung làm rơi.
 */

import { api } from "@/lib/api-client";
import { businessRequestRaw } from "./business-request";
import { formatVnDateTime } from "@/lib/vn-datetime";

// ─── Types (khớp internal/dto/orderDTO.go) ─────────────────────────────────

export type OrderStatus =
  | "pending"
  | "processing"
  | "completed"
  | "cancelled"
  | "refunded"
  | "expired";
export type OrderSource = "buy_now" | "cart";

/** Nhãn tiếng Việt DUY NHẤT cho trạng thái đơn (trang học viên + admin dùng chung). */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Chờ thanh toán",
  processing: "Đang chờ chuyển khoản",
  completed: "Hoàn tất",
  cancelled: "Đã huỷ",
  refunded: "Đã hoàn tiền",
  expired: "Hết hạn",
};

/** "28/09/2026 14:05" (ngày trước giờ sau, giờ Việt Nam): ngày tạo/hạn đơn cần cả giờ. Dùng helper chung (QA7). */
export function formatOrderDateTime(iso: string): string {
  return formatVnDateTime(iso);
}

/** Đơn còn mở (chưa thanh toán) — được tiếp tục thanh toán hoặc huỷ nếu chưa quá hạn. */
export function isOrderOpen(order: Pick<Order, "status" | "expires_at">, now = Date.now()): boolean {
  if (order.status !== "pending" && order.status !== "processing") return false;
  return !order.expires_at || new Date(order.expires_at).getTime() > now;
}

export interface OrderItem {
  id: string;
  course_id: string;
  course_name: string;
  price: number;
  discount_amount: number;
  final_price: number;
  /** Lớp đã chọn lúc đặt (vắng/null = không chọn). */
  class_id?: string | null;
  class_name?: string | null;
  /**
   * Kết quả xếp lớp của khoá học theo lớp sau khi đơn hoàn tất: `assigned` = vào đúng lớp đã chọn, `reassigned` = lớp đã chọn đầy
   * nên được chuyển sang `class_name`, `pending` = chưa có lớp, chờ giáo viên xếp. Vắng = khoá tự học hoặc backend cũ.
   */
  class_placement?: ClassPlacement | null;
  /** Buổi học đầu tiên của lớp (RFC3339), null khi lớp chưa có lịch. */
  first_session_at?: string | null;
}

export type ClassPlacement = "assigned" | "reassigned" | "pending";

/**
 * Một khoản tiền về muộn của đơn (một giao dịch ngân hàng nhận cho mã của đơn đã đóng, hoặc chuyển dư
 * vào đơn đã hoàn tất). Khớp internal/dto/orderDTO.go LateRefundItem.
 */
export interface LateRefundItem {
  /** Khoá gửi lại ở POST /orders/admin/:id/late-refund (`refs`): mã giao dịch, hoặc "history:<id>" khi dòng cũ không có mã. */
  ref: string;
  transaction_id: string;
  /** Số tiền ngân hàng ghi nhận, dạng chuỗi số ("499000"). */
  amount: string;
  flagged_at: string;
  refunded: boolean;
  refunded_at?: string | null;
}

/** Các khoản tiền về muộn của đơn: backend chỉ trả cho admin, nil khi đơn chưa từng nhận tiền về muộn. */
export interface LateRefundSummary {
  pending_count: number;
  /** Tổng tiền các khoản còn chờ hoàn (decimal của backend, dạng chuỗi). */
  pending_amount: string | number;
  items: LateRefundItem[];
}

/** Người mua của đơn (contract 5, QA4-A08): admin luôn nhận; chủ đơn nhận chính mình. Backend cũ không trả. */
export interface OrderBuyer {
  id: string;
  full_name: string;
  email: string;
}

export interface Order {
  id: string;
  order_number: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  status: OrderStatus;
  payment_method?: string | null;
  payment_gateway?: string | null;
  paid_at?: string | null;
  coupon_id?: string | null;
  notes?: string | null;
  items: OrderItem[];
  created_at: string;
  /** Hạn giữ đơn còn mở — backend tính từ dữ liệu đã lưu (không tự gia hạn khi đọc lại). */
  expires_at?: string | null;
  /**
   * Đơn chưa hoàn tất từng được cấp mã chuyển khoản (review backend #76 vòng 4), nên có thể đã có
   * tiền về. Thẻ đơn đã huỷ có cờ này hiện nút "Kiểm tra thanh toán".
   */
  payment_code_issued?: boolean;
  /**
   * Đơn đã huỷ/hết hạn nhưng hệ thống nhận tiền cho mã của nó (quyết định chủ dự án, review #76
   * final): đơn KHÔNG được khôi phục, ForteX hoàn tiền thủ công. Thẻ đơn hiện dòng hoàn tiền, không
   * hiện nút "Kiểm tra thanh toán".
   */
  refund_needed?: boolean;
  /**
   * Admin đã xác nhận hoàn xong khoản tiền về muộn của đơn đã đóng (khi đó refund_needed = false).
   * Khác `refunded_at`: đơn không đổi sang trạng thái "refunded", chỉ ghi nhận đã hoàn tiền.
   */
  late_refunded_at?: string | null;
  /** Từng khoản tiền về muộn (chỉ admin nhận được). refund_needed / late_refunded_at giữ nguyên nghĩa. */
  late_refunds?: LateRefundSummary | null;
  /** Chỉ có khi đơn đã hoàn tiền (quyết định #1: ghi lý do + mã giao dịch chuyển khoản). */
  refund_reason?: string | null;
  refund_transaction_ref?: string | null;
  refunded_at?: string | null;
  buyer?: OrderBuyer | null;
  /**
   * Người đặt đơn. Bằng chủ đơn khi tự mua; là phụ huynh khi phụ huynh mua cho con. LƯU Ý: `buyer` (ở trên, tên cũ) là
   * CHỦ ĐƠN = người học, không phải người đặt.
   */
  purchaser_id?: string;
  /** Người được ghi danh (luôn là chủ đơn). */
  beneficiary_user_id?: string;
  /** Đơn do phụ huynh mua cho con (buyer_id khác chủ đơn). */
  purchased_by_parent?: boolean;
  /** Chỉ có ở chi tiết đơn phụ huynh mua: người mua. (`buyer` là chủ đơn = học viên.) */
  purchased_by?: OrderBuyer | null;
}

export interface OrderListResponse {
  orders: Order[];
  total_count: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface CreateOrderDTO {
  source: OrderSource;
  course_ids?: string[];
  coupon_code?: string;
  note?: string;
  /**
   * Lớp chọn theo khoá. Với source=cart, backend dùng lớp đã lưu ở dòng giỏ trừ khi được ghi đè ở đây; buy_now chỉ
   * có cách này. Vắng = không chọn lớp (backend vẫn nhận).
   */
  class_selections?: { course_id: string; class_id: string }[];
  idempotency_key: string;
}

export interface PaymentIntentDTO {
  payment_method: string;
  idempotency_key?: string;
}

export interface BankTransferInfo {
  bank_name: string;
  account_number: string;
  account_name: string;
  content: string;
}

export interface PaymentIntent {
  order_id: string;
  payment_code: string;
  qr_content?: string;
  bank_transfer_info?: BankTransferInfo;
  amount: number;
  currency: string;
  expired_at: string;
}

export interface PaymentStatus {
  order_id: string;
  status: string;
  paid_at?: string | null;
  amount: number;
  /**
   * Đơn "expired" nhưng hệ thống đã nhận tiền cho mã này sau hạn (backend ghi history để admin
   * hoàn tiền; cũng có với đơn đã huỷ). Đơn không được khôi phục: web báo "ForteX sẽ hoàn tiền cho
   * bạn", không mời tạo đơn mới rồi trả lần 2.
   */
  late_payment_received?: boolean;
  /**
   * Đơn "processing" chưa có kết quả đối chiếu cuối: mã đã hết hạn nhưng còn trong ân hạn 30 phút,
   * hoặc ngân hàng tạm lỗi (review backend #76 vòng 3). Không huỷ, không tạo đơn mới cho đơn này.
   */
  reconciling?: boolean;
  /**
   * Backend không đối chiếu được với ngân hàng (lỗi/timeout). Web báo "ngân hàng lỗi, thử lại sau",
   * không báo "chưa có giao dịch".
   */
  bank_unavailable?: boolean;
}

// ─── Service ────────────────────────────────────────────────────────────────

export const orderService = {
  /** POST /orders — create order (buy_now or cart). 402 nếu khoá học cần thanh toán trước. */
  createOrder: (dto: CreateOrderDTO) => businessRequestRaw<Order>({ method: "POST", url: "/orders", data: dto }),

  /** GET /orders/me?page=&limit=&status= */
  getMyOrders: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<OrderListResponse>("/orders/me", { params }).then((r) => r.data),

  /** GET /orders/:id */
  getOrder: (id: string) => api.get<Order>(`/orders/${id}`).then((r) => r.data),

  /** POST /orders/:id/cancel */
  cancelOrder: (id: string, reason?: string) =>
    api.post<{ message: string }>(`/orders/${id}/cancel`, { reason }).then((r) => r.data),

  /** POST /orders/:id/payment-intent */
  createPaymentIntent: (id: string, data: PaymentIntentDTO) =>
    businessRequestRaw<PaymentIntent>({ method: "POST", url: `/orders/${id}/payment-intent`, data }),

  /** GET /orders/:id/payment-status */
  getPaymentStatus: (id: string) =>
    api.get<PaymentStatus>(`/orders/${id}/payment-status`).then((r) => r.data),

  /** POST /orders/:id/check-payment */
  checkPayment: (id: string) =>
    businessRequestRaw<PaymentStatus>({ method: "POST", url: `/orders/${id}/check-payment`, data: {} }),
};
