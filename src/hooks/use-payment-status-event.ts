import { useEffect, useRef } from "react";
import {
  markPaymentDialogOpen,
  markPaymentHandled,
  onPaymentStatus,
  type PaymentStatusEvent,
} from "@/lib/payment-status-events";

/**
 * Hộp thanh toán đang mở nghe sự kiện socket `payment_status` của đúng khoản `referenceId` (id đơn hoặc id lượt mua
 * xu) và gọi `onCompleted` khi backend báo đã hoàn tất. Trong lúc mở, và 30 giây sau khi hộp đã hiện thành công, thông
 * báo in-app đi kèm không bật thêm toast trùng (xem lib/payment-status-events).
 */
export function usePaymentStatusEvent(
  referenceId: string | null | undefined,
  open: boolean,
  onCompleted: (event: PaymentStatusEvent) => void
) {
  const callback = useRef(onCompleted);
  callback.current = onCompleted;

  useEffect(() => {
    if (!open || !referenceId) return;
    const unmark = markPaymentDialogOpen(referenceId);
    const unsubscribe = onPaymentStatus((event) => {
      if (event.status !== "completed") return;
      if (event.reference_id !== referenceId && event.order_id !== referenceId) return;
      // Hộp sẽ hiện thành công (và có thể tự đóng ngay): thông báo in-app tới sau không bật thêm toast.
      markPaymentHandled(referenceId);
      callback.current(event);
    });
    return () => {
      unsubscribe();
      unmark();
    };
  }, [referenceId, open]);
}
