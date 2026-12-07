"use client";

/**
 * Hộp chuyển khoản khi phụ huynh trả hộ đơn của con. Dùng lại `BankTransferDialog` (thuần hiển thị, nhận state qua props)
 * như luồng học viên `OrderPaymentDialog`, nhưng gọi các route `/parent/children/:id/orders/:orderId/*` và đọc
 * `payment_state`. KHÔNG sửa `BankTransferDialog`/`OrderPaymentDialog`. Phụ huynh không tạo đơn nên màn "hết hạn" không có
 * nút "Tạo đơn mới": con phải tự tạo đơn mới.
 */

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BankTransferDialog, type BankTransferDialogStatus } from "@/components/payment/bank-transfer-dialog";
import {
  BANK_UNAVAILABLE_NOTICE,
  PAYMENT_FINAL_CHECK_WINDOW_MS,
  REFUND_NEEDED_NOTICE,
} from "@/hooks/queries/use-orders";
import {
  parentTuitionKeys,
  useInvalidateChildOrders,
  useParentCheckPayment,
  useParentPaymentStatus,
} from "@/hooks/queries/use-parent-tuition";
import { usePaymentStatusEvent } from "@/hooks/use-payment-status-event";
import { markPaymentHandled } from "@/lib/payment-status-events";
import type { PaymentIntent } from "@/services/order.service";
import type { ParentPaymentStatus } from "@/services/parent-tuition.service";

export function ChildOrderPaymentDialog({
  childId,
  orderId,
  intent,
  open,
  onOpenChange,
}: {
  childId: string;
  orderId: string;
  intent: PaymentIntent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const checkPayment = useParentCheckPayment(childId);
  const invalidate = useInvalidateChildOrders(childId);
  const { data: latest, isFetching } = useParentPaymentStatus(childId, orderId, open && !checkPayment.isPending, intent.expired_at);
  const qc = useQueryClient();
  // Backend đẩy payment_status ngay khi đơn hoàn tất (kể cả do job nền): chuyển màn thành công không chờ lượt poll kế.
  usePaymentStatusEvent(orderId, open, (event) => {
    qc.setQueryData<ParentPaymentStatus>(parentTuitionKeys.paymentStatus(childId, orderId), (old) => ({
      ...old,
      order_id: orderId,
      status: "completed",
      payment_state: "success",
      paid_at: event.paid_at ?? old?.paid_at ?? null,
      amount: old?.amount ?? Number(event.amount ?? intent.amount),
    }));
  });
  const [finalWindowOver, setFinalWindowOver] = useState(false);
  const notified = useRef(false);

  // Hết hạn mã + cửa sổ đối chiếu mà vẫn chưa có kết quả cuối: chuyển màn "đang đối chiếu", không treo ở "kiểm tra lần cuối".
  useEffect(() => {
    setFinalWindowOver(false);
    const remaining = new Date(intent.expired_at).getTime() + PAYMENT_FINAL_CHECK_WINDOW_MS - Date.now();
    // setTimeout quá 2^31-1 ms (~24,8 ngày) bị tràn và chạy NGAY; hạn xa như vậy thì không cần hẹn giờ.
    if (!Number.isFinite(remaining) || remaining > 2_147_483_647) return;
    if (remaining <= 0) {
      setFinalWindowOver(true);
      return;
    }
    const timer = setTimeout(() => setFinalWindowOver(true), remaining);
    return () => clearTimeout(timer);
  }, [intent.expired_at]);

  const state = latest?.payment_state;
  const isSuccess = state === "success" || latest?.status === "completed" || latest?.status === "paid";
  const isExpired = latest?.status === "expired";
  const latePaymentReceived = isExpired && latest?.late_payment_received === true;

  useEffect(() => {
    if (isSuccess && !notified.current) {
      notified.current = true;
      markPaymentHandled(orderId);
      invalidate();
    }
  }, [isSuccess, invalidate, orderId]);

  const status: BankTransferDialogStatus = isSuccess
    ? "success"
    : isExpired
      ? "expired"
      : state === "failed"
        ? "error"
        : finalWindowOver
          ? "reconciling"
          : "pending";

  return (
    <BankTransferDialog
      open={open}
      onOpenChange={onOpenChange}
      amount={intent.amount}
      bankName={intent.bank_transfer_info?.bank_name}
      accountNumber={intent.bank_transfer_info?.account_number}
      accountName={intent.bank_transfer_info?.account_name}
      paymentContent={intent.bank_transfer_info?.content ?? intent.payment_code ?? ""}
      qrPaymentCode={intent.payment_code}
      expiresAt={intent.expired_at}
      status={status}
      errorMessage={
        status === "error"
          ? "Đơn đã huỷ hoặc thanh toán không thành công. Nếu bạn đã chuyển khoản đúng nội dung, vui lòng liên hệ hỗ trợ."
          : // Ngân hàng lỗi chỉ làm việc đối chiếu chậm: mã QR và thông tin chuyển khoản vẫn phải hiện để trả đơn mới tạo.
            status === "pending" && (latest?.bank_unavailable || state === "unknown")
            ? BANK_UNAVAILABLE_NOTICE
            : undefined
      }
      successTitle="Thanh toán hộ thành công!"
      successDescription={<>Khoá học đã được thêm vào tài khoản của con. Bạn có thể tải biên lai ở chi tiết đơn.</>}
      onCheckNow={() => {
        if (!checkPayment.isPending && !isFetching) checkPayment.mutate(orderId);
      }}
      isCheckingNow={checkPayment.isPending || isFetching}
      expiredTitle={latePaymentReceived ? "Đã nhận tiền sau khi đơn hết hạn" : "Đơn hàng đã hết hạn"}
      expiredDescription={
        latePaymentReceived
          ? `${REFUND_NEEDED_NOTICE}. Vui lòng không chuyển khoản lại.`
          : "Đơn đã hết hạn giữ chỗ. Con cần tạo đơn mới trên tài khoản của con để thanh toán."
      }
      // Đồng hồ về 0 chưa phải hết hạn thật: chờ server đối chiếu giao dịch lần cuối (như luồng học viên).
      awaitServerAfterExpiry
      reconcilingDescription={
        <>
          {latest?.bank_unavailable && <p>{BANK_UNAVAILABLE_NOTICE}</p>}
          <p>Đơn đang được đối chiếu, bạn có thể đóng cửa sổ và xem lại trong tab Học phí của con.</p>
        </>
      }
    />
  );
}
