/**
 * Sự kiện socket `payment_status`: backend đẩy ngay khi một khoản chuyển khoản được xác nhận (đơn khoá học, mua xu,
 * phụ huynh trả hộ), dù do web hỏi, nút "Tôi đã chuyển khoản" hay job đối chiếu nền làm nó hoàn tất.
 *
 * - `use-notification-socket` (luôn chạy khi đăng nhập) parse rồi `emitPaymentStatus`.
 * - Hộp thanh toán đang mở nghe qua `usePaymentStatusEvent` để chuyển màn thành công ngay, không chờ lượt poll (poll
 *   vẫn chạy làm dự phòng khi socket rớt).
 * - Hộp đang mở cũng được ghi vào sổ `isPaymentDialogOpen`: thông báo in-app "Thanh toán thành công" đi kèm khi đó không
 *   bật thêm toast (hộp đã hiện màn thành công). Hộp đã đóng thì toast của thông báo hiện như mọi thông báo khác.
 */

import { z } from "zod";

const paymentStatusEventSchema = z.object({
  reference_type: z.string().min(1),
  reference_id: z.string().min(1),
  order_id: z.string().optional(),
  status: z.string().min(1),
  amount: z.union([z.string(), z.number()]).optional(),
  paid_at: z.string().optional(),
});

export type PaymentStatusEvent = z.infer<typeof paymentStatusEventSchema>;

/** Payload hợp lệ thì trả sự kiện, còn lại null (bỏ qua, không làm hỏng socket). */
export function parsePaymentStatusEvent(payload: unknown): PaymentStatusEvent | null {
  const parsed = paymentStatusEventSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

type Listener = (event: PaymentStatusEvent) => void;
const listeners = new Set<Listener>();

export function onPaymentStatus(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitPaymentStatus(event: PaymentStatusEvent): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener(event);
    } catch (error) {
      console.error("[payment_status] listener failed:", error);
    }
  }
}

// Đếm theo id: hai hộp cùng một khoản (hiếm) không xoá dấu của nhau.
const openDialogs = new Map<string, number>();

/** Đánh dấu hộp thanh toán của `referenceId` đang mở; trả hàm bỏ dấu. */
export function markPaymentDialogOpen(referenceId: string): () => void {
  openDialogs.set(referenceId, (openDialogs.get(referenceId) ?? 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (openDialogs.get(referenceId) ?? 1) - 1;
    if (left > 0) openDialogs.set(referenceId, left);
    else openDialogs.delete(referenceId);
  };
}

export function isPaymentDialogOpen(referenceId: string | null | undefined): boolean {
  return !!referenceId && openDialogs.has(referenceId);
}

/**
 * Khoản mà hộp thanh toán vừa tự hiện thành công (và có thể đã tự đóng): thông báo in-app tới sau vài ms không bật thêm
 * toast. Backend đẩy payment_status rồi mới tới notification, nên lúc notification tới hộp có thể đã đóng.
 */
export const PAYMENT_HANDLED_TTL_MS = 30_000;
const handledAt = new Map<string, number>();

export function markPaymentHandled(referenceId: string, now = Date.now()): void {
  handledAt.set(referenceId, now);
  for (const [id, at] of handledAt) if (now - at > PAYMENT_HANDLED_TTL_MS) handledAt.delete(id);
}

/** Hộp của khoản này đang mở, hoặc vừa hiện thành công trong PAYMENT_HANDLED_TTL_MS. */
export function isPaymentShownInDialog(referenceId: string | null | undefined, now = Date.now()): boolean {
  if (!referenceId) return false;
  if (openDialogs.has(referenceId)) return true;
  const at = handledAt.get(referenceId);
  return at !== undefined && now - at <= PAYMENT_HANDLED_TTL_MS;
}
