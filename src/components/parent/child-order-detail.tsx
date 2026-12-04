"use client";

import { useState } from "react";
import { ArrowLeft, Download, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { formatCurrency } from "@/lib/utils";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { ORDER_STATUS_LABEL, isOrderOpen } from "@/services/order.service";
import {
  parentTuitionErrorMessage,
  parentTuitionService,
  type ParentChildOrder,
} from "@/services/parent-tuition.service";
import { useChildOrder } from "@/hooks/queries/use-parent-tuition";
import { useAuthStore } from "@/stores/auth.store";
import { ChildOrderCancelButton } from "./child-order-cancel-button";
import { ChildOrderPaymentDialog } from "./child-order-payment-dialog";
import { PAYMENT_STATE_HINT, paymentStateBadge, paymentStateLabel } from "./child-tuition-labels";
import { usePayOnBehalf } from "./use-pay-on-behalf";
import { Badge } from "@/components/ui/badge";

/** Lưu Blob thành file tải về (biên lai PDF). */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ChildOrderDetail({
  childId,
  initialOrder,
  onBack,
  childName,
}: {
  childId: string;
  initialOrder: ParentChildOrder;
  onBack: () => void;
  /** Tên con (từ trang của con): hiện ngay khi chi tiết đơn còn đang tải (dòng danh sách không có tên người mua/học viên). */
  childName?: string;
}) {
  const { data, isError, refetch } = useChildOrder(childId, initialOrder.id);
  const order = data ?? initialOrder;
  const pay = usePayOnBehalf(childId, order.id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const intentStillValid = !!pay.intent && new Date(pay.intent.expired_at).getTime() > Date.now();
  const canPay = order.payment_state === "pending" && isOrderOpen(order);
  // Chỉ phụ huynh đã đặt đơn cho con mới huỷ được (đơn con tự tạo thì không).
  const myId = useAuthStore((s) => s.user?.id);
  const canCancel = canPay && !!order.purchased_by_parent && !!myId && order.purchaser_id === myId;

  const handlePay = () => {
    // Đã có mã còn hạn trong lần thanh toán này: mở lại hộp, KHÔNG gửi yêu cầu mới.
    if (intentStillValid) {
      setDialogOpen(true);
      return;
    }
    setDialogOpen(true);
    pay.start();
  };

  const handleReceipt = async () => {
    setDownloading(true);
    try {
      const file = await parentTuitionService.downloadReceipt(childId, order.id, `bien-lai-${order.order_number}.pdf`);
      saveBlob(file.blob, file.filename);
    } catch (error) {
      toast.error(parentTuitionErrorMessage(error, "Chưa tải được biên lai, vui lòng thử lại."));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      {isError && <StaleDataNotice resourceLabel="chi tiết đơn" onRetry={() => refetch()} />}
      <Button
        type="button"
        variant="ghost"
        onClick={onBack}
        className="h-auto gap-1 p-0 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:text-gray-300"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Danh sách đơn
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground dark:text-gray-100">Đơn {order.order_number}</h2>
          <p className="text-sm text-muted-foreground dark:text-gray-400">
            Tạo lúc {formatVnDateTime(order.created_at)} · {ORDER_STATUS_LABEL[order.status] ?? order.status}
          </p>
        </div>
        <Badge className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${paymentStateBadge(order.payment_state)}`}>
          {paymentStateLabel(order.payment_state)}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground dark:text-gray-300">{PAYMENT_STATE_HINT[order.payment_state] ?? ""}</p>

      <ul className="divide-y rounded-lg border dark:divide-gray-800 dark:border-gray-800" data-testid="child-order-items">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 p-3 text-sm">
            <span className="text-foreground dark:text-gray-100">{item.course_name}</span>
            <span className="shrink-0 font-medium text-foreground dark:text-gray-100">{formatCurrency(item.final_price)}</span>
          </li>
        ))}
      </ul>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {order.discount_amount > 0 && (
          <>
            <dt className="text-muted-foreground dark:text-gray-400">Giảm giá</dt>
            <dd className="text-right text-foreground dark:text-gray-100">-{formatCurrency(order.discount_amount)}</dd>
          </>
        )}
        {order.purchased_by_parent && (
          <>
            <dt className="text-muted-foreground dark:text-gray-400">Người mua</dt>
            <dd className="text-right text-foreground dark:text-gray-100">
              {order.purchased_by?.full_name
                ? `${order.purchased_by.full_name} (phụ huynh)`
                : order.purchaser_id && order.purchaser_id === myId
                  ? "Bạn (phụ huynh)"
                  : "Phụ huynh"}
            </dd>
            <dt className="text-muted-foreground dark:text-gray-400">Học viên</dt>
            <dd className="text-right text-foreground dark:text-gray-100">{order.buyer?.full_name || childName || "Con"}</dd>
          </>
        )}
        <dt className="font-medium text-foreground dark:text-gray-100">Tổng cộng</dt>
        <dd className="text-right font-semibold text-foreground dark:text-gray-100">{formatCurrency(order.total_amount)}</dd>
        {order.paid_at && (
          <>
            <dt className="text-muted-foreground dark:text-gray-400">Thanh toán lúc</dt>
            <dd className="text-right text-foreground dark:text-gray-100">{formatVnDateTime(order.paid_at)}</dd>
          </>
        )}
        {canPay && order.expires_at && (
          <>
            <dt className="text-muted-foreground dark:text-gray-400">Hạn thanh toán</dt>
            <dd className="text-right text-foreground dark:text-gray-100">{formatVnDateTime(order.expires_at)}</dd>
          </>
        )}
      </dl>

      {pay.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          <span>{pay.error.message}</span>
          {pay.error.canRetry && (
            <Button size="sm" variant="outline" onClick={() => { setDialogOpen(true); pay.retry(); }} disabled={pay.isPending}>
              Thử lại
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {canPay && (
          <Button onClick={handlePay} disabled={pay.isPending}>
            {pay.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wallet className="mr-2 h-4 w-4" />}
            {intentStillValid ? "Xem thông tin chuyển khoản" : "Thanh toán hộ"}
          </Button>
        )}
        {canCancel && <ChildOrderCancelButton childId={childId} orderId={order.id} />}
        {order.status === "completed" && (
          <Button variant="outline" onClick={handleReceipt} disabled={downloading}>
            {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Tải biên lai PDF
          </Button>
        )}
      </div>

      {pay.intent && (
        <ChildOrderPaymentDialog
          childId={childId}
          orderId={order.id}
          intent={pay.intent}
          open={dialogOpen && !pay.error}
          onOpenChange={setDialogOpen}
        />
      )}
    </div>
  );
}
