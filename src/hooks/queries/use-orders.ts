/**
 * React Query hooks for order operations
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { orderService, type CreateOrderDTO, type PaymentIntentDTO, type PaymentStatus } from "@/services/order.service";
import { ApiError } from "@/lib/errors";
import { formatVnDate, formatVnDateTime } from "@/lib/vn-datetime";
import { isClassConflictError } from "@/lib/class-selection";
import { isNoOpenClassError } from "@/lib/course-delivery-mode";
import { cartKeyRoot, invalidateAfterEnrollment, openClassKeys } from "./open-class-keys";

/** HTTP 402 = khoá học trong đơn cần thanh toán trước khi enroll (backend trả message tiếng Việt). */
function orderErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}

/** 409 ERR_ORDER_IN_PROGRESS: đã có đơn còn hạn cho khoá này (backend B4). */
export const ORDER_IN_PROGRESS_CODE = "ERR_ORDER_IN_PROGRESS";

/**
 * Đơn đang mở do PHỤ HUYNH đặt cho học viên: học viên không tự huỷ (403 ERR_ORDER_CREATED_BY_PARENT) và không tạo được
 * đơn khác cho khoá đó (409 ERR_ORDER_IN_PROGRESS kèm `created_by_parent: true`). Học viên vẫn thanh toán được đơn đó.
 */
export const PARENT_CREATED_ORDER_MESSAGE = "Đơn này do phụ huynh tạo, nhờ phụ huynh huỷ nếu muốn tự mua.";

export function isParentCreatedOrderError(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  if (error.code === "ERR_ORDER_CREATED_BY_PARENT") return true;
  return error.code === ORDER_IN_PROGRESS_CODE && error.responseBody?.created_by_parent === true;
}

/**
 * 409 ERR_ORDER_EXPIRED: đơn đã quá hạn giữ, backend từ chối mở phiên thanh toán và chuyển đơn
 * sang "expired" (review backend #76 MAJOR 2). Hộp thanh toán hiện màn "hết hạn" + "Tạo đơn mới".
 */
export const ORDER_EXPIRED_CODE = "ERR_ORDER_EXPIRED";

export function isOrderExpiredError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409 && error.code === ORDER_EXPIRED_CODE;
}

/** 409 ERR_ORDER_ALREADY_PAID: đơn đã thanh toán xong (review backend #76 vòng 3). Coi như thành công. */
export const ORDER_ALREADY_PAID_CODE = "ERR_ORDER_ALREADY_PAID";

export function isOrderAlreadyPaidError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError && error.status === 409 && error.code === ORDER_ALREADY_PAID_CODE
  );
}

/**
 * 409 ERR_PAYMENT_VERIFYING: đơn có mã chuyển khoản đang được đối chiếu với ngân hàng (trong ân hạn
 * 30 phút sau hạn mã, hoặc ngân hàng tạm lỗi). Không mở phiên mới, không huỷ được, không tạo đơn mới.
 */
export const PAYMENT_VERIFYING_CODE = "ERR_PAYMENT_VERIFYING";

export function isPaymentVerifyingError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409 && error.code === PAYMENT_VERIFYING_CODE;
}

/**
 * QA5 S5-03: 409 ERR_PAYMENT_VERIFYING của đơn ĐÃ HUỶ kèm `retry_after_at` (RFC3339, backend QA5 C2): thời điểm
 * mua lại được. Trả câu "Có thể mua lại sau HH:mm"; thiếu/không hợp lệ (backend cũ) -> `null`, dùng câu backend.
 */
export function rebuyRetryMessage(error: unknown, now: Date = new Date()): string | null {
  if (!isPaymentVerifyingError(error)) return null;
  const raw = error.responseBody?.retry_after_at;
  if (typeof raw !== "string") return null;
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return null;
  // Giờ và "cùng ngày" đều theo giờ Việt Nam (formatter chung), không theo múi giờ máy người dùng.
  // formatVnDateTime trả "dd/MM/yyyy HH:mm".
  const [day, time] = formatVnDateTime(at).split(" ");
  const sameDay = day === formatVnDate(now);
  const when = sameDay ? time : `${time} ngày ${day.slice(0, 5)}`;
  return `Đơn trước của bạn đã huỷ. Có thể mua lại sau ${when}.`;
}

/**
 * 503 ERR_PAYMENT_PROVIDER_UNAVAILABLE khi huỷ đơn: ngân hàng không trả lời VÀ chủ đơn đã bấm "Tôi đã chuyển
 * khoản" (backend#143 Q8). Ngân hàng không trả lời mà chủ đơn chưa từng báo chuyển khoản thì huỷ được (200).
 */
export const PAYMENT_PROVIDER_UNAVAILABLE_CODE = "ERR_PAYMENT_PROVIDER_UNAVAILABLE";

export function isPaymentProviderUnavailableError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status === 503 &&
    error.code === PAYMENT_PROVIDER_UNAVAILABLE_CODE
  );
}

/**
 * Câu cho 3 kết quả lỗi của POST /orders/:id/cancel (kết quả thứ 4, huỷ được, là toast thành công). Mỗi câu nêu
 * đúng điều đã xảy ra: KHÔNG nói "đang đối chiếu" với người chưa từng báo chuyển khoản.
 */
export const CANCEL_ALREADY_PAID_MESSAGE =
  "Ngân hàng đã ghi nhận khoản chuyển khoản của bạn nên không thể huỷ đơn. Đơn đã được thanh toán và khoá học đã có trong tài khoản của bạn.";
export const CANCEL_PROVIDER_UNAVAILABLE_MESSAGE =
  "Ngân hàng đang gặp sự cố nên chưa kiểm tra được khoản chuyển khoản bạn đã báo. Để không huỷ nhầm đơn đã trả tiền, đơn được giữ nguyên. Vui lòng thử huỷ lại sau ít phút.";
export const CANCEL_VERIFYING_MESSAGE =
  "Ngân hàng đang có giao dịch liên quan đến đơn này (đang trong thời gian ân hạn hoặc số tiền chưa khớp) nên chưa thể huỷ lúc này. Vui lòng thử lại sau ít phút; nếu đã chuyển khoản, đừng chuyển lại.";

export function cancelOrderErrorMessage(error: unknown, fallback: string): string {
  if (isParentCreatedOrderError(error)) return PARENT_CREATED_ORDER_MESSAGE;
  if (isOrderAlreadyPaidError(error)) return CANCEL_ALREADY_PAID_MESSAGE;
  if (isPaymentProviderUnavailableError(error)) return CANCEL_PROVIDER_UNAVAILABLE_MESSAGE;
  if (isPaymentVerifyingError(error)) return CANCEL_VERIFYING_MESSAGE;
  return orderErrorMessage(error, fallback);
}

/** Câu hiện khi đơn còn đang đối chiếu mà hộp thanh toán đã hết cửa sổ chờ. */
export const PAYMENT_RECONCILING_NOTICE =
  "Đơn đang được đối chiếu, bạn có thể đóng cửa sổ và xem lại tại Đơn hàng của tôi.";

/**
 * Backend không đối chiếu được với ngân hàng (lỗi/timeout, `bank_unavailable`). Khác hẳn "chưa có
 * giao dịch": học viên có thể đã chuyển khoản, không được mời chuyển lại hay tạo đơn mới.
 */
export const BANK_UNAVAILABLE_NOTICE =
  "Ngân hàng đang gặp sự cố nên chưa kiểm tra được giao dịch. Nếu bạn đã chuyển khoản, đừng chuyển lại; vui lòng thử lại sau ít phút.";

/**
 * Quyết định chủ dự án (review #76 final): tiền về cho đơn đã huỷ/hết hạn KHÔNG khôi phục đơn, chỉ
 * gắn cờ cần hoàn tiền (`refund_needed` trên đơn, `late_payment_received` khi kiểm tra).
 */
export const REFUND_NEEDED_NOTICE = "Đã nhận tiền sau khi đơn đóng, ForteX sẽ hoàn tiền cho bạn";

export interface MyOrdersParams {
  page?: number;
  limit?: number;
  status?: string;
}

export const orderKeys = {
  all: ["orders"] as const,
  mine: () => [...orderKeys.all, "mine"] as const,
  mineList: (params: MyOrdersParams) => [...orderKeys.mine(), params] as const,
  detail: (id: string) => [...orderKeys.all, "detail", id] as const,
  paymentStatus: (id: string) => [...orderKeys.all, "payment-status", id] as const,
};

/** Đơn hàng của user hiện tại (phân trang, lọc trạng thái) — trang /orders. */
export function useMyOrders(params: MyOrdersParams = {}) {
  return useQuery({
    queryKey: orderKeys.mineList(params),
    queryFn: () => orderService.getMyOrders(params),
    placeholderData: keepPreviousData,
  });
}

/** Fetch a specific order by ID */
export function useOrder(id: string) {
  return useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: () => orderService.getOrder(id),
    enabled: !!id,
  });
}

/**
 * Poll trạng thái thanh toán chỉ còn là dự phòng: kết quả chính đến qua socket payment_status (backend đẩy ngay khi đơn
 * hoàn tất), và server đọc sao kê từ cache nên mỗi lượt poll cũng không gọi ngân hàng. 12s đủ bắt kịp khi socket rớt.
 */
export const PAYMENT_STATUS_POLL_INTERVAL_MS = 12_000;
const PAYMENT_TERMINAL_STATUSES = new Set([
  "completed",
  "paid",
  "cancelled",
  "refunded",
  "expired",
]);
/**
 * Re-review #76 vòng 2: hết hạn mã KHÔNG phải kết quả cuối. Backend đối chiếu ngân hàng lần cuối rồi
 * mới chốt completed/expired (và giữ nguyên trạng thái nếu chưa xác minh được), nên vẫn poll thêm
 * một khoảng sau hạn để nhận đúng kết quả đó thay vì tự coi là hết hạn.
 */
export const PAYMENT_FINAL_CHECK_WINDOW_MS = 10 * 60_000;

/**
 * Poll GET /orders/:id/payment-status mỗi PAYMENT_STATUS_POLL_INTERVAL_MS cho tới khi có kết quả cuối
 * (completed/cancelled/refunded/expired), hoặc quá `expiresAt` + PAYMENT_FINAL_CHECK_WINDOW_MS
 * (ISO string từ PaymentIntent.expired_at — mục 13 trong plans/reports/
 * web-core-developer-260909-1412-web-logic-fixes.md).
 */
/** Nhịp poll kế tiếp (ms) hoặc false để dừng: dừng khi có kết quả cuối hoặc quá hạn + cửa sổ đối chiếu. */
export function nextPaymentPollDelay(
  status: string | undefined,
  expiresAt?: string | null,
  now = Date.now()
): number | false {
  if (status && PAYMENT_TERMINAL_STATUSES.has(status)) return false;
  if (expiresAt && now > new Date(expiresAt).getTime() + PAYMENT_FINAL_CHECK_WINDOW_MS)
    return false;
  return PAYMENT_STATUS_POLL_INTERVAL_MS;
}

/**
 * Đã có kết quả "đã thanh toán" trong cache (vd socket payment_status vừa ghi vào) thì một lượt poll gửi đi TRƯỚC đó, về
 * sau với "processing", không được kéo hộp quay lại màn chờ.
 */
export function keepCompletedPaymentStatus<T extends PaymentStatus & { payment_state?: string }>(
  cached: T | undefined,
  fetched: T
): T {
  const done = (s?: T) => s?.payment_state === "success" || s?.status === "completed" || s?.status === "paid";
  return cached && done(cached) && !done(fetched) ? cached : fetched;
}

export function usePaymentStatus(id: string, enabled = false, expiresAt?: string | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: orderKeys.paymentStatus(id),
    queryFn: async () => {
      const fetched = await orderService.getPaymentStatus(id);
      return keepCompletedPaymentStatus(qc.getQueryData<PaymentStatus>(orderKeys.paymentStatus(id)), fetched);
    },
    staleTime: 4000,
    enabled: !!id && enabled,
    refetchInterval: (query) => nextPaymentPollDelay(query.state.data?.status, expiresAt),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

/** Create a new order */
export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateOrderDTO) => orderService.createOrder(dto),
    onSuccess: (order) => {
      qc.invalidateQueries({ queryKey: orderKeys.mine() });
      // Đơn 0đ được hoàn tất và ghi danh ngay (không qua hộp thanh toán): làm mới lớp ở mọi nơi đang hiện.
      if (order.status === "completed" || Number(order.total_amount) <= 0) {
        invalidateAfterEnrollment(qc, order.items?.map((item) => item.course_id));
      }
    },
    onError: (error) => {
      // Lớp đã chọn vừa hết chỗ/đóng (409 CLASS_FULL / 400 CLASS_NOT_OPEN): làm mới số chỗ ở mọi nơi đang hiện lớp.
      // KHÔNG toast ở đây: hai nơi gọi (Mua ngay, /checkout) tự báo kèm TÊN lớp, toast chung nữa chỉ thành hai thông báo chồng nhau.
      if (isClassConflictError(error)) {
        qc.invalidateQueries({ queryKey: openClassKeys.all });
        return;
      }
      // Khoá học theo lớp vừa hết lớp mở (409 COURSE_NO_OPEN_CLASS): cũng không toast ở đây, chỗ gọi báo kèm đường về trang khoá học.
      if (isNoOpenClassError(error)) {
        qc.invalidateQueries({ queryKey: openClassKeys.all });
        return;
      }
      // Đơn trùng khoá đang chờ chuyển khoản: chỉ user tự quyết tiếp tục hay huỷ đơn cũ, nên
      // dẫn thẳng sang "Đơn hàng của tôi" thay vì để user bấm lại "Mua ngay" vô ích.
      // Review #76 vòng 4: đơn trước cùng khoá đã cấp mã và đang đối chiếu (kể cả vừa huỷ) → 409
      // ERR_PAYMENT_VERIFYING, cũng dẫn về "Đơn hàng của tôi" để kiểm tra thanh toán.
      // Đơn đang mở do phụ huynh đặt cho mình: nói rõ ai huỷ được, vẫn dẫn sang "Đơn hàng của tôi" để thanh toán đơn đó.
      if (isParentCreatedOrderError(error)) {
        toast.error(PARENT_CREATED_ORDER_MESSAGE, {
          action: { label: "Xem đơn hàng", onClick: () => window.location.assign("/orders") },
        });
        return;
      }
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        (error.code === ORDER_IN_PROGRESS_CODE || error.code === PAYMENT_VERIFYING_CODE)
      ) {
        toast.error(rebuyRetryMessage(error) ?? error.message, {
          action: { label: "Xem đơn hàng", onClick: () => window.location.assign("/orders") },
        });
        return;
      }
      // Khoá đã học còn nằm trong giỏ (409 ERR_ALREADY_ENROLLED, message nêu tên khoá): làm mới giỏ để dòng đó được đánh dấu.
      if (error instanceof ApiError && error.status === 409 && error.code === "ERR_ALREADY_ENROLLED") {
        qc.invalidateQueries({ queryKey: cartKeyRoot });
      }
      toast.error(orderErrorMessage(error, "Không thể tạo đơn hàng"));
    },
  });
}

/** Cancel an existing order */
export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => orderService.cancelOrder(id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: orderKeys.mine() });
      qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
      toast.success("Đã huỷ đơn hàng");
    },
    onError: (error, id) => {
      // Backend đối chiếu ngân hàng trước khi huỷ (review #76 vòng 3): đơn có thể vừa được hoàn tất
      // (ERR_ORDER_ALREADY_PAID) hoặc đang đối chiếu (ERR_PAYMENT_VERIFYING). Làm mới để thẻ đơn
      // hiện đúng trạng thái; message tiếng Việt của backend nói rõ lý do.
      if (isOrderAlreadyPaidError(error) || isPaymentVerifyingError(error)) {
        qc.invalidateQueries({ queryKey: orderKeys.mine() });
        qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
      }
      // Đơn vừa được hoàn tất là tin tốt, không phải lỗi: toast thông tin thay vì toast đỏ.
      if (isOrderAlreadyPaidError(error)) {
        toast.info(CANCEL_ALREADY_PAID_MESSAGE);
        return;
      }
      toast.error(cancelOrderErrorMessage(error, "Không thể huỷ đơn hàng"));
    },
  });
}

/** Tạo phiên thanh toán (bank_transfer/qr_transfer) cho một order — chỉ gọi được 1 lần khi order còn "pending". */
export function useCreatePaymentIntent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: PaymentIntentDTO }) =>
      orderService.createPaymentIntent(id, data),
    onError: (error) => {
      // Đơn hết hạn: backend vừa chuyển đơn sang "expired" nên làm mới danh sách; hộp thanh toán
      // tự hiện thông báo + nút "Tạo đơn mới", không toast thêm cho trùng lặp.
      // Review #76 vòng 3: đã thanh toán / đang đối chiếu cũng do hộp thanh toán tự hiện màn riêng.
      if (
        isOrderExpiredError(error) ||
        isOrderAlreadyPaidError(error) ||
        isPaymentVerifyingError(error)
      ) {
        qc.invalidateQueries({ queryKey: orderKeys.mine() });
        return;
      }
      toast.error(orderErrorMessage(error, "Không thể tạo phiên thanh toán"));
    },
  });
}

/** Ép kiểm tra giao dịch ngân hàng ngay (nút "Tôi đã chuyển khoản") */
export function useCheckPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => orderService.checkPayment(id),
    onSuccess: (data, id) => {
      // Làm mới ngay trạng thái thanh toán để dialog chuyển màn thành công
      // mà không phải chờ nhịp poll kế tiếp.
      qc.setQueryData(orderKeys.paymentStatus(id), data);
      // Toast ở đây (một chỗ cho cả hộp thanh toán lẫn trang đơn hàng): caller thấy bank_unavailable
      // thì không báo thêm "chưa có giao dịch".
      if (data.bank_unavailable) toast.warning(BANK_UNAVAILABLE_NOTICE);
      if (data.status === "completed" || data.status === "paid") {
        qc.invalidateQueries({ queryKey: orderKeys.detail(id) });
        qc.invalidateQueries({ queryKey: orderKeys.mine() });
        // Thanh toán vừa được xác nhận: học viên có thể vừa được xếp lớp.
        invalidateAfterEnrollment(qc);
      }
    },
    onError: (error) => {
      // "payment amount mismatch" khi user chuyển sai số tiền — hiện đúng
      // message thay vì im lặng như trước.
      toast.error(orderErrorMessage(error, "Chưa xác nhận được giao dịch, thử lại sau"));
    },
  });
}
