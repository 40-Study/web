"use client";

/**
 * Nối luồng thanh toán đơn hàng khoá học (mục 13,
 * plans/reports/web-core-developer-260909-1412-web-logic-fixes.md).
 *
 * Trước đây `POST /orders` tạo xong là hết — không có cách nào trả tiền,
 * order kẹt ở status "pending" mãi mãi. Flow đúng theo backend
 * (internal/service/payment_service.go):
 * 1. POST /orders/:id/payment-intent (payment_method="bank_transfer") — CHỈ
 *    gọi được 1 lần khi order còn "pending" (backend chuyển sang
 *    "processing" ngay khi tạo intent, gọi lần 2 lỗi "invalid state
 *    transition") → trả bank_transfer_info + payment_code + expired_at.
 * 2. Nghe socket payment_status (backend đẩy ngay khi đơn hoàn tất) và poll
 *    GET /orders/:id/payment-status làm dự phòng (12s/lần) tới khi "completed"
 *    hoặc quá expired_at (usePaymentStatus, đã có logic dừng đúng chỗ).
 * 3. Nút "Tôi đã chuyển khoản" → POST /orders/:id/check-payment (ép kiểm
 *    tra ngay, dùng cùng useCheckPayment).
 * 4. Khi "completed", backend đã tự tạo enrollment — gọi onPaid() để
 *    checkout/page.tsx dọn giỏ hàng + chuyển sang success.
 */

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { v4 as uuidv4 } from "uuid";
import { invalidateAfterEnrollment } from "@/hooks/queries/open-class-keys";
import {
  BANK_UNAVAILABLE_NOTICE,
  PAYMENT_FINAL_CHECK_WINDOW_MS,
  PAYMENT_RECONCILING_NOTICE,
  REFUND_NEEDED_NOTICE,
  isOrderAlreadyPaidError,
  isOrderExpiredError,
  isPaymentVerifyingError,
  orderKeys,
  useCreatePaymentIntent,
  useCheckPayment,
  usePaymentStatus,
} from "@/hooks/queries/use-orders";
import { usePaymentStatusEvent } from "@/hooks/use-payment-status-event";
import { markPaymentHandled } from "@/lib/payment-status-events";
import type { PaymentIntent, PaymentStatus } from "@/services/order.service";
import {
  BankTransferDialog,
  type BankTransferDialogStatus,
} from "@/components/payment/bank-transfer-dialog";

interface OrderPaymentDialogProps {
  orderId: string | null;
  amount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
  /**
   * Backend KHÔNG cho gọi lại payment-intent trên order đã "processing"
   * (invalid state transition) — nên "tạo lại" khi hết hạn nghĩa là HUỶ
   * order cũ + TẠO ĐƠN MỚI, việc này cần context giỏ hàng chỉ checkout/
   * page.tsx có. Truyền handler từ ngoài vào thay vì tự làm ở đây.
   */
  onRetryExpired: () => void;
}

export function OrderPaymentDialog({
  orderId,
  amount,
  open,
  onOpenChange,
  onPaid,
  onRetryExpired,
}: OrderPaymentDialogProps) {
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  // Lỗi tạo payment-intent (vd đơn đã "processing") → hiện trạng thái lỗi
  // và mở khoá ref để đóng/mở lại dialog có thể thử lại.
  const [intentError, setIntentError] = useState(false);
  // Backend từ chối vì đơn quá hạn giữ (409 ERR_ORDER_EXPIRED): lưu câu tiếng Việt của backend để
  // hiện ở màn "hết hạn" kèm nút tạo đơn mới, thay vì màn lỗi chung "Giao dịch không thành công".
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);
  // Review #76 vòng 3: 409 ERR_ORDER_ALREADY_PAID = đơn đã thanh toán xong → coi như thành công.
  const [alreadyPaid, setAlreadyPaid] = useState(false);
  // 409 ERR_PAYMENT_VERIFYING = backend đang đối chiếu ngân hàng (ân hạn 30 phút / ngân hàng lỗi).
  const [verifyingMessage, setVerifyingMessage] = useState<string | null>(null);
  // Quá hạn mã + cửa sổ poll mà server vẫn chưa có kết quả cuối → màn "đang đối chiếu".
  const [finalWindowOver, setFinalWindowOver] = useState(false);
  const requestedForOrderId = useRef<string | null>(null);
  const notifiedOrder = useRef<string | null>(null);

  const qc = useQueryClient();
  const createIntent = useCreatePaymentIntent();
  const checkPayment = useCheckPayment();

  // Gọi payment-intent đúng 1 lần cho mỗi order (backend không cho gọi lại
  // khi order đã "processing").
  useEffect(() => {
    // Đóng hộp = bỏ phiên đang giữ: lần mở kế tiếp (cùng đơn hoặc đơn khác) hỏi lại server. Backend trả lại ĐÚNG mã và hạn
    // cũ cho đơn đang chờ còn hạn, còn đơn đã huỷ / hết hạn thì báo lỗi riêng; nếu không, hộp mở lại dùng hạn cũ giữ từ
    // lần trước nên đồng hồ không khớp với đơn hiện tại của server.
    if (!open) {
      requestedForOrderId.current = null;
      return;
    }
    if (!orderId) return;
    if (requestedForOrderId.current === orderId) return;
    requestedForOrderId.current = orderId;
    // Đổi sang đơn khác (vd "Tạo đơn mới" sau khi đơn cũ hết hạn) mà dialog không đóng qua
    // handleOpenChange: xoá trạng thái của đơn cũ, nếu không màn "hết hạn" cũ vẫn hiện cho đơn mới.
    setIntent(null);
    setIntentError(false);
    setExpiredMessage(null);
    setAlreadyPaid(false);
    setVerifyingMessage(null);

    createIntent.mutate(
      { id: orderId, data: { payment_method: "bank_transfer", idempotency_key: uuidv4() } },
      {
        onSuccess: (result) => {
          setIntentError(false);
          setIntent(result);
        },
        onError: (error) => {
          if (isOrderExpiredError(error)) {
            setExpiredMessage(error.message);
            return;
          }
          if (isOrderAlreadyPaidError(error)) {
            setAlreadyPaid(true);
            return;
          }
          if (isPaymentVerifyingError(error)) {
            setVerifyingMessage(error.message);
            return;
          }
          setIntentError(true);
          requestedForOrderId.current = null;
        },
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const { data: polled, isFetching: isPolling } = usePaymentStatus(
    orderId ?? "",
    open && !!intent && !checkPayment.isPending,
    intent?.expired_at
  );
  // Backend đẩy payment_status ngay khi đơn hoàn tất: ghi thẳng vào cache poll để hộp chuyển màn thành công không chờ
  // lượt poll kế (poll vẫn chạy làm dự phòng khi socket rớt).
  usePaymentStatusEvent(orderId, open, (event) => {
    if (!orderId) return;
    qc.setQueryData<PaymentStatus>(orderKeys.paymentStatus(orderId), (old) => ({
      ...old,
      order_id: orderId,
      status: "completed",
      paid_at: event.paid_at ?? old?.paid_at ?? null,
      amount: old?.amount ?? Number(event.amount ?? amount),
    }));
  });
  // Khi đang đối chiếu (không có intent nên không poll), kết quả "Kiểm tra lại" lấy từ check-payment.
  const checked = checkPayment.variables === orderId ? checkPayment.data : undefined;
  const latest = polled ?? checked;

  const status = latest?.status;
  const isCompleted = alreadyPaid || status === "completed" || status === "paid";

  // Hết poll (quá hạn mã + PAYMENT_FINAL_CHECK_WINDOW_MS) mà chưa có kết quả cuối: không để hộp
  // đứng mãi ở "đang kiểm tra lần cuối", báo đang đối chiếu và chỉ chỗ xem lại (review vòng 3 MINOR).
  const expiredAt = intent?.expired_at;
  useEffect(() => {
    setFinalWindowOver(false);
    if (!expiredAt) return;
    const remaining = new Date(expiredAt).getTime() + PAYMENT_FINAL_CHECK_WINDOW_MS - Date.now();
    if (remaining <= 0) {
      setFinalWindowOver(true);
      return;
    }
    const timer = setTimeout(() => setFinalWindowOver(true), remaining);
    return () => clearTimeout(timer);
  }, [expiredAt]);

  useEffect(() => {
    if (open && isCompleted && orderId && notifiedOrder.current !== orderId) {
      notifiedOrder.current = orderId;
      markPaymentHandled(orderId); // thông báo in-app tới sau khi hộp tự đóng: không bật toast trùng
      // Đã thanh toán = đã ghi danh (và có thể đã vào lớp): bỏ cache lớp (30 giây) để trang khoá / "Khoá học của tôi" không hiện "Chờ xếp lớp".
      invalidateAfterEnrollment(qc);
      onPaid();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCompleted, open, orderId]);

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
  };

  // Poll ra "expired" (backend chốt đơn hết hạn) cũng là màn hết hạn, không phải "đang chờ".
  const isOrderExpired = expiredMessage !== null || status === "expired";
  // Re-review #76 vòng 2: backend đã nhận tiền cho mã này nhưng SAU hạn → không mời "Tạo đơn mới"
  // (dễ trả lần 2); báo bộ phận hỗ trợ sẽ hoàn tiền.
  const latePaymentReceived = status === "expired" && latest?.late_payment_received === true;
  const isReconciling = verifyingMessage !== null || finalWindowOver;
  const dialogStatus: BankTransferDialogStatus = isCompleted
    ? "success"
    : isOrderExpired
      ? "expired"
      : intentError || status === "cancelled" || status === "refunded"
        ? "error"
        : isReconciling
          ? "reconciling"
          : "pending";

  if (!orderId) return null;

  return (
    <BankTransferDialog
      open={open}
      onOpenChange={handleOpenChange}
      amount={intent?.amount ?? amount}
      bankName={intent?.bank_transfer_info?.bank_name}
      accountNumber={intent?.bank_transfer_info?.account_number}
      accountName={intent?.bank_transfer_info?.account_name}
      paymentContent={intent?.bank_transfer_info?.content ?? intent?.payment_code ?? ""}
      qrPaymentCode={intent?.payment_code}
      expiresAt={intent?.expired_at}
      status={dialogStatus}
      // Ngân hàng lỗi chỉ làm việc đối chiếu chậm: vẫn hiện mã QR để trả đơn, kèm cảnh báo.
      errorMessage={dialogStatus === "pending" && latest?.bank_unavailable ? BANK_UNAVAILABLE_NOTICE : undefined}
      successTitle="Thanh toán thành công!"
      successDescription={<>Khoá học đã được thêm vào tài khoản của bạn.</>}
      onCheckNow={
        orderId
          ? () => {
              if (!checkPayment.isPending && !isPolling) checkPayment.mutate(orderId);
            }
          : undefined
      }
      isCheckingNow={checkPayment.isPending || isPolling}
      isLoading={createIntent.isPending}
      onRetryExpired={latePaymentReceived ? undefined : onRetryExpired}
      expiredTitle={
        latePaymentReceived ? "Đã nhận tiền sau khi đơn hết hạn" : "Đơn hàng đã hết hạn"
      }
      expiredDescription={
        latePaymentReceived
          ? `${REFUND_NEEDED_NOTICE}. Vui lòng không chuyển khoản lại.`
          : (expiredMessage ??
            "Đơn đã hết hạn giữ chỗ. Tạo đơn mới để thanh toán theo giá hiện tại.")
      }
      retryExpiredLabel="Tạo đơn mới"
      // Hết giờ trên đồng hồ chưa phải hết hạn thật: chờ server đối chiếu giao dịch lần cuối.
      awaitServerAfterExpiry
      reconcilingDescription={
        <>
          {verifyingMessage && <p>{verifyingMessage}</p>}
          {/* Ngân hàng lỗi ≠ chưa có giao dịch (review #76 final). Chỉ ở màn đối chiếu: khi mã còn
              hạn, một lần lỗi ngân hàng không được che mất mã QR. */}
          {latest?.bank_unavailable && <p>{BANK_UNAVAILABLE_NOTICE}</p>}
          <p>{PAYMENT_RECONCILING_NOTICE}</p>
        </>
      }
    />
  );
}
