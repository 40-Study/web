"use client";

import { useEffect, useState } from "react";
import {
  BankTransferDialog,
  type BankTransferDialogStatus,
} from "@/components/payment/bank-transfer-dialog";
import { usePlatformFeeInvoiceVerification } from "@/hooks/queries/use-platform-fee";
import { usePaymentStatusEvent } from "@/hooks/use-payment-status-event";
import { isPaymentProviderUnavailableError } from "@/hooks/queries/use-orders";
import { getErrorMessage } from "@/lib/error-messages";
import { formatVnDate } from "@/lib/vn-datetime";
import {
  PLATFORM_FEE_PERIOD_LABELS,
  toMoney,
  type PlatformFeeInvoice,
} from "@/services/platform-fee.service";

export const PLATFORM_FEE_VERIFY_FAILED_MESSAGE =
  "Chưa kiểm tra được giao dịch. Nếu bạn đã chuyển khoản, đừng chuyển lại: hạn phí sàn sẽ được cộng khi hệ thống kiểm tra được.";
export const PLATFORM_FEE_PROVIDER_UNAVAILABLE_MESSAGE =
  "Hệ thống chưa kiểm tra được giao dịch với ngân hàng lúc này. Vui lòng thử lại sau ít phút; nếu bạn đã chuyển khoản, đừng chuyển lại.";

function verifyErrorMessage(error: unknown): string {
  if (isPaymentProviderUnavailableError(error)) return PLATFORM_FEE_PROVIDER_UNAVAILABLE_MESSAGE;
  return getErrorMessage(error, PLATFORM_FEE_VERIFY_FAILED_MESSAGE);
}

interface Props {
  invoice: PlatformFeeInvoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Chuyển khoản trả hoá đơn phí sàn: cùng hộp chuyển khoản + VietQR với đơn hàng và mua xu. Chỉ kiểm tra ngân hàng
 * sau khi đối tác bấm "Tôi đã chuyển khoản" (không tự gọi ngay lúc mở); job nền phía server cũng tự đối chiếu mỗi
 * 5 phút nên đóng hộp sớm vẫn được ghi nhận.
 */
export function PlatformFeePaymentDialog({ invoice, open, onOpenChange }: Props) {
  const [reported, setReported] = useState(false);
  const [polling, setPolling] = useState(true);
  // Backend đẩy payment_status khi hoá đơn được ghi nhận (kể cả do job đối chiếu nền, khi đối tác chưa bấm "Tôi đã
  // chuyển khoản"): chuyển màn thành công ngay, không chờ lượt poll.
  const [completedBySocket, setCompletedBySocket] = useState(false);

  useEffect(() => {
    setReported(false);
    setPolling(true);
    setCompletedBySocket(false);
  }, [invoice?.id]);
  usePaymentStatusEvent(invoice?.id, open, () => setCompletedBySocket(true));

  const bankConfigured = Boolean(
    invoice?.bank_transfer_info?.bank_name && invoice?.bank_transfer_info?.account_number
  );
  const { data: polled, error, refetch, isFetching } = usePlatformFeeInvoiceVerification(
    invoice?.id ?? "",
    open && polling && bankConfigured && reported && !completedBySocket && invoice?.status !== "PAID"
  );

  if (!invoice) return null;

  const current = polled ?? invoice;
  const status: BankTransferDialogStatus = current.status === "PAID" || completedBySocket ? "success" : "pending";
  const newDeadline = polled?.paid_until ?? polled?.period_end ?? null;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setPolling(false);
      setReported(false);
    }
    onOpenChange(next);
  };

  const handleCheckNow = () => {
    setPolling(true);
    if (!reported) setReported(true);
    else void refetch({ cancelRefetch: false });
  };

  return (
    <BankTransferDialog
      open={open}
      onOpenChange={handleOpenChange}
      amount={toMoney(invoice.amount)}
      instructions="Chuyển đúng số tiền và nội dung bên dưới từ ứng dụng ngân hàng của bạn. Hạn phí sàn được gia hạn ngay khi giao dịch được xác nhận."
      bankName={invoice.bank_transfer_info?.bank_name}
      accountNumber={invoice.bank_transfer_info?.account_number}
      accountName={invoice.bank_transfer_info?.account_name}
      paymentContent={invoice.bank_transfer_info?.content ?? `40STUDY ${invoice.payment_code}`}
      qrPaymentCode={invoice.payment_code}
      onCheckNow={handleCheckNow}
      isCheckingNow={isFetching}
      isAwaitingConfirmation={reported}
      status={status}
      errorMessage={error ? verifyErrorMessage(error) : reviewMessage(polled)}
      successTitle="Đã nhận phí sàn"
      successDescription={
        <>
          Phí sàn {PLATFORM_FEE_PERIOD_LABELS[invoice.period]} đã được ghi nhận
          {newDeadline ? <>. Hạn mới: {formatVnDate(newDeadline)}.</> : "."}
        </>
      }
    />
  );
}

/** Khoản chuyển không tự ghi nhận được (hoá đơn đã huỷ / hết hạn): báo đối tác là admin sẽ đối soát. */
function reviewMessage(polled: PlatformFeeInvoice | undefined): string | undefined {
  if (polled?.review_pending) {
    return "Đã thấy khoản chuyển nhưng hoá đơn này đã huỷ hoặc quá hạn thanh toán, nên chưa tự gia hạn. Quản trị viên sẽ đối soát (gia hạn hoặc hoàn tiền) và báo lại cho bạn.";
  }
  if (polled?.status === "CANCELLED") return "Hoá đơn này đã bị huỷ. Vui lòng tạo hoá đơn mới.";
  return undefined;
}
