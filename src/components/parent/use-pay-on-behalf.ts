"use client";

/**
 * Một lần "Thanh toán hộ" = một Idempotency-Key. TẠI SAO giữ key qua các lần thử lại: lỗi mạng/5xx có thể xảy ra SAU khi
 * backend đã cấp mã chuyển khoản; gửi lại cùng key thì backend phát lại đúng phản hồi lần đầu (header Idempotent-Replay)
 * thay vì chạy lại. Lần bấm "Thanh toán hộ" sau (đơn khác, hoặc sau khi lần trước đã xong/lỗi nghiệp vụ) là thanh toán
 * mới nên dùng key mới. Lỗi nghiệp vụ (hết hạn, đã trả, tắt quyền...) không mời thử lại: thử lại cũng ra cùng kết quả.
 */

import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { ApiError } from "@/lib/errors";
import { useParentCreatePaymentIntent, useInvalidateChildOrders } from "@/hooks/queries/use-parent-tuition";
import { parentTuitionErrorMessage } from "@/services/parent-tuition.service";
import type { PaymentIntent } from "@/services/order.service";

/** Lỗi tạm (mạng, 5xx, request trước còn chạy dở): đáng thử lại với CÙNG key. */
export function isTransientPaymentError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.code === "IDEMPOTENCY_IN_PROGRESS" || error.code === "IDEMPOTENCY_UNAVAILABLE") return true;
  if (error.code === "ERR_PAYMENT_PROVIDER_UNAVAILABLE") return true;
  return error.status >= 500 || error.status === 429;
}

/** Mã cho biết đơn vừa đổi trạng thái ở backend: làm mới thẻ đơn. */
const ORDER_CHANGED_CODES = new Set(["ERR_ORDER_EXPIRED", "ERR_ORDER_ALREADY_PAID", "ERR_ORDER_NOT_PAYABLE", "ERR_PAYMENT_VERIFYING"]);

export function usePayOnBehalf(childId: string, orderId: string, makeKey: () => string = uuidv4) {
  const mutation = useParentCreatePaymentIntent(childId);
  const invalidate = useInvalidateChildOrders(childId);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [error, setError] = useState<{ message: string; canRetry: boolean; code?: string } | null>(null);

  const send = (key: string) => {
    setError(null);
    mutation.mutate(
      { orderId, idempotencyKey: key },
      {
        onSuccess: (result) => {
          setIntent(result);
          // Lần thanh toán này đã xong: lần bấm sau là thanh toán mới, key mới.
          setPendingKey(null);
          invalidate();
        },
        onError: (err) => {
          const canRetry = isTransientPaymentError(err);
          if (!canRetry) setPendingKey(null);
          const code = err instanceof ApiError ? err.code : undefined;
          if (code && ORDER_CHANGED_CODES.has(code)) invalidate();
          setError({ message: parentTuitionErrorMessage(err, "Chưa mở được phiên thanh toán, vui lòng thử lại."), canRetry, code });
        },
      }
    );
  };

  return {
    intent,
    error,
    isPending: mutation.isPending,
    /** Lần thanh toán mới: key mới. */
    start: () => {
      const key = makeKey();
      setPendingKey(key);
      send(key);
    },
    /** Thử lại lần đang dở: cùng key. */
    retry: () => {
      if (pendingKey) send(pendingKey);
    },
  };
}
