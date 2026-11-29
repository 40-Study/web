/**
 * Học phí phụ huynh: xem và thanh toán hộ đơn con đã tạo (backend #164, API_DOCUMENTATION.md "Học phí phụ huynh").
 * Prefix `/parent/children/:id/orders`. KHÁC nhóm `/orders` (không envelope): ở đây có envelope `{message, data}`.
 * Phụ huynh không tạo đơn; mọi route chỉ đọc/trả đơn của con (C6 vẫn chặn phụ huynh ở `/orders`).
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import { extractErrorMessage } from "@/lib/extract-error-message";
import { BusinessApiError, businessRequest } from "./business-request";
import type { Order, OrderListResponse, PaymentIntent, PaymentStatus } from "./order.service";

/** Trạng thái thanh toán rút gọn cho phụ huynh (dto.PaymentState*). */
export type PaymentState = "pending" | "success" | "failed" | "unknown";

export type ParentChildOrder = Order & { payment_state: PaymentState };

export type ParentChildOrderList = Omit<OrderListResponse, "orders"> & { orders: ParentChildOrder[] };

export type ParentPaymentStatus = PaymentStatus & { payment_state: PaymentState };

export interface ChildOrdersParams {
  status?: string;
  page?: number;
  limit?: number;
}

export interface ReceiptFile {
  blob: Blob;
  filename: string;
}

/** `Content-Disposition: attachment; filename="bien-lai-<order_number>.pdf"` → tên file; thiếu thì tên mặc định. */
export function receiptFilename(disposition: unknown, fallback: string): string {
  const match = typeof disposition === "string" ? /filename="?([^";]+)"?/i.exec(disposition) : null;
  return match?.[1] ?? fallback;
}

/** Body lỗi của request blob cũng là Blob: đọc ra JSON để giữ `code` (409 ERR_RECEIPT_NOT_AVAILABLE...). */
async function blobErrorBody(data: unknown): Promise<Record<string, unknown> | undefined> {
  if (!(data instanceof Blob)) return data && typeof data === "object" ? (data as Record<string, unknown>) : undefined;
  try {
    return JSON.parse(await data.text()) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

const base = (childId: string) => `/parent/children/${childId}/orders`;

export const parentTuitionService = {
  listChildOrders: (childId: string, params: ChildOrdersParams = {}) =>
    businessRequest<ParentChildOrderList>({
      method: "GET",
      url: base(childId),
      // `status` rỗng = không lọc: không gửi tham số.
      params: params.status ? params : { page: params.page, limit: params.limit },
    }),

  getChildOrder: (childId: string, orderId: string) =>
    businessRequest<ParentChildOrder>({ method: "GET", url: `${base(childId)}/${orderId}` }),

  /**
   * Header `Idempotency-Key` bắt buộc. Nơi gọi giữ CÙNG key cho một lần bấm "Thanh toán hộ" và các lần thử lại của nó
   * (backend phát lại kết quả lần đầu, không cấp mã mới), và tạo key MỚI cho lần thanh toán mới.
   */
  createPaymentIntent: (childId: string, orderId: string, idempotencyKey: string) =>
    businessRequest<PaymentIntent>({
      method: "POST",
      url: `${base(childId)}/${orderId}/payment-intent`,
      headers: { "Idempotency-Key": idempotencyKey },
      // Cùng phương thức với luồng học viên (OrderPaymentDialog): backend trả bank_transfer_info để hiện thông tin chuyển
      // khoản. `qr_transfer` chỉ trả `qr_content` dạng JSON nội bộ, không phải mã VietQR quét được.
      data: { payment_method: "bank_transfer" },
    }),

  getPaymentStatus: (childId: string, orderId: string) =>
    businessRequest<ParentPaymentStatus>({ method: "GET", url: `${base(childId)}/${orderId}/payment-status` }),

  checkPayment: (childId: string, orderId: string) =>
    businessRequest<ParentPaymentStatus>({ method: "POST", url: `${base(childId)}/${orderId}/check-payment`, data: {} }),

  /** Biên lai PDF. Đơn chưa hoàn tất: 409 ERR_RECEIPT_NOT_AVAILABLE (ném BusinessApiError giữ code). */
  downloadReceipt: async (childId: string, orderId: string, fallbackName: string): Promise<ReceiptFile> => {
    const res = await api.request<Blob>({
      method: "GET",
      url: `${base(childId)}/${orderId}/receipt`,
      responseType: "blob",
      validateStatus: (s) => (s >= 200 && s < 300) || s === 400 || s === 403 || s === 404 || s === 409,
    });
    if (res.status >= 400) {
      const body = await blobErrorBody(res.data);
      const code = typeof body?.code === "string" ? body.code : "UNKNOWN";
      throw new BusinessApiError(res.status, code, extractErrorMessage(body, ""), undefined, undefined, body);
    }
    const headers = (res.headers ?? {}) as Record<string, unknown>;
    return { blob: res.data, filename: receiptFilename(headers["content-disposition"], fallbackName) };
  },
};

export const CHILD_PERMISSION_DENIED_CODE = "ERR_CHILD_PERMISSION_DENIED";
export const RECEIPT_NOT_AVAILABLE_CODE = "ERR_RECEIPT_NOT_AVAILABLE";

export function isChildPaymentPermissionDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === CHILD_PERMISSION_DENIED_CODE;
}

export const PAYMENT_PERMISSION_DENIED_MESSAGE =
  "Con chưa cho phép bạn thanh toán hộ. Nhờ con bật quyền \"Thanh toán\" cho phụ huynh trong mục Gia đình của tài khoản con.";

/** Câu tiếng Việt cho lỗi của các route thanh toán hộ (mã theo API_DOCUMENTATION.md). */
const TUITION_ERROR_MESSAGES: Record<string, string> = {
  ERR_CHILD_PERMISSION_DENIED: PAYMENT_PERMISSION_DENIED_MESSAGE,
  ERR_CHILD_NOT_LINKED: "Bạn chưa liên kết (hoặc liên kết chưa kích hoạt) với tài khoản này.",
  ERR_NOT_FOUND: "Không tìm thấy đơn hàng này của con.",
  ERR_ORDER_EXPIRED: "Đơn đã hết hạn giữ chỗ. Con cần tạo đơn mới để thanh toán.",
  ERR_ORDER_ALREADY_PAID: "Đơn này đã được thanh toán.",
  ERR_ORDER_NOT_PAYABLE: "Đơn này không còn thanh toán được (đã huỷ hoặc không ở trạng thái chờ thanh toán).",
  ERR_PAYMENT_VERIFYING: "Đơn đang được đối chiếu với ngân hàng. Nếu đã chuyển khoản, đừng chuyển lại; vui lòng kiểm tra lại sau ít phút.",
  COURSE_NOT_FOR_SALE: "Khoá học trong đơn hiện không còn mở bán.",
  ERR_PAYMENT_PROVIDER_UNAVAILABLE: "Ngân hàng đang gặp sự cố. Vui lòng thử lại sau ít phút.",
  IDEMPOTENCY_IN_PROGRESS: "Yêu cầu thanh toán trước đó vẫn đang được xử lý. Vui lòng chờ giây lát rồi thử lại.",
  IDEMPOTENCY_UNAVAILABLE: "Hệ thống thanh toán tạm thời gián đoạn. Vui lòng thử lại sau ít phút.",
  [RECEIPT_NOT_AVAILABLE_CODE]: "Biên lai chỉ có khi đơn đã thanh toán hoàn tất.",
};

export function parentTuitionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const known = TUITION_ERROR_MESSAGES[error.code];
    if (known) return known;
  }
  return fallback;
}
