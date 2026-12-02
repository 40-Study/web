"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { REFUND_NEEDED_NOTICE } from "@/hooks/queries/use-orders";
import { formatCurrency } from "@/lib/utils";
import {
  ORDER_STATUS_LABEL,
  formatOrderDateTime,
  isOrderOpen,
  type Order,
  type OrderStatus,
} from "@/services/order.service";

const STATUS_VARIANT: Record<OrderStatus, "success" | "warning" | "destructive" | "outline" | "secondary"> = {
  pending: "warning",
  processing: "warning",
  completed: "success",
  cancelled: "secondary",
  refunded: "destructive",
  expired: "outline",
};

interface MyOrderCardProps {
  order: Order;
  onPay: (order: Order) => void;
  onCancel: (order: Order) => void;
  /** Đơn hết hạn: tạo đơn mới cho đúng các khoá này theo giá hiện tại. */
  onReorder: (order: Order) => void;
  isReordering?: boolean;
  /** Đơn đang đối chiếu: hỏi backend kết quả đối chiếu ngân hàng ngay rồi tải lại danh sách. */
  onCheckPayment: (order: Order) => void;
  isCheckingPayment?: boolean;
}

const RECONCILING_LABEL = "Đang đối chiếu";
const REFUNDED_NOTICE = "Đơn đã được hoàn tiền";

/** Một đơn trong "Đơn hàng của tôi": khoá học, tổng tiền, ngày tạo, hạn giữ đơn và hành động. */
export function MyOrderCard({
  order,
  onPay,
  onCancel,
  onReorder,
  isReordering,
  onCheckPayment,
  isCheckingPayment,
}: MyOrderCardProps) {
  const open = isOrderOpen(order);
  // Review #76 vòng 3: đơn "processing" (đã có mã chuyển khoản) quá hạn mã CHƯA phải hết hạn. Backend
  // còn đối chiếu ngân hàng (ân hạn 30 phút, hoặc ngân hàng tạm lỗi), không cho huỷ, không cho tạo
  // đơn trùng. Hiện "Đang đối chiếu" + nút kiểm tra, không có "Huỷ đơn" / "Tạo đơn mới".
  const isReconciling = !open && order.status === "processing";
  // Quyết định chủ dự án (review #76 final): đơn đã huỷ/hết hạn KHÔNG BAO GIỜ được khôi phục. Có tiền
  // về cho mã của nó thì backend gắn cờ refund_needed: hiện dòng hoàn tiền, bỏ nút kiểm tra (đã có kết
  // quả) và bỏ "Tạo đơn mới" (luồng đặt lại dừng ở đơn đã nhận tiền).
  const isClosed = order.status === "cancelled" || order.status === "expired";
  const refundNeeded = isClosed && order.refund_needed === true;
  // Đơn đóng từng được cấp mã, chưa có cờ: có thể tiền đang về. Cho kiểm tra trước khi mua lại.
  // Admin đã chuyển khoản hoàn khoản tiền về muộn (refund_needed tắt): hiện "Đã hoàn tiền" và bỏ nút
  // kiểm tra thanh toán, vì khoản tiền đã được xử lý xong.
  const lateRefundedAt = isClosed ? order.late_refunded_at : null;
  const closedWithCode = isClosed && !refundNeeded && !lateRefundedAt && order.payment_code_issued === true;
  // Đơn pending đã quá hạn nhưng backend chưa kịp quét sang "expired": hiện đúng là hết hạn thay vì
  // cho bấm thanh toán rồi nhận lỗi.
  const heldButExpired = !open && order.status === "pending";
  const isExpired = !refundNeeded && (heldButExpired || order.status === "expired");
  const statusLabel = isReconciling
    ? RECONCILING_LABEL
    : heldButExpired
      ? ORDER_STATUS_LABEL.expired
      : ORDER_STATUS_LABEL[order.status];
  const variant = heldButExpired ? STATUS_VARIANT.expired : STATUS_VARIANT[order.status];

  return (
    <article className="rounded-xl border bg-card p-4 shadow-sm dark:border-gray-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Mã đơn</p>
          <p className="break-all font-medium text-foreground">{order.order_number}</p>
          {order.purchased_by_parent && (
            <p className="mt-0.5 text-xs font-medium text-primary-700 dark:text-primary-300">Phụ huynh mua cho bạn</p>
          )}
        </div>
        <Badge variant={variant}>{statusLabel}</Badge>
      </div>

      <ul className="mt-3 space-y-1 text-sm">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3">
            <span className="min-w-0 text-foreground">
              {item.course_name || "Khoá học không còn tồn tại"}
            </span>
            <span className="shrink-0 font-medium">{formatCurrency(Number(item.final_price))}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-3 grid gap-1 border-t pt-3 text-sm dark:border-gray-800">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Tổng tiền</dt>
          <dd className="font-semibold">{formatCurrency(Number(order.total_amount))}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Ngày tạo</dt>
          <dd>{formatOrderDateTime(order.created_at)}</dd>
        </div>
        {open && order.expires_at && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Giữ đơn đến</dt>
            <dd>{formatOrderDateTime(order.expires_at)}</dd>
          </div>
        )}
      </dl>

      {open && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          {/* Đơn phụ huynh tạo cho mình: chỉ phụ huynh huỷ được (backend 403 ERR_ORDER_CREATED_BY_PARENT), vẫn trả được. */}
          {!order.purchased_by_parent && (
            <Button variant="outline" onClick={() => onCancel(order)}>
              Huỷ đơn
            </Button>
          )}
          <Button onClick={() => onPay(order)}>Tiếp tục thanh toán</Button>
        </div>
      )}

      {isReconciling && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {/* Việc giữ chỗ chỉ áp dụng cho các khoá trong đơn này, không chặn mua khoá khác (QA4 S13). */}
            Hệ thống đang đối chiếu thanh toán của đơn này với ngân hàng nên chưa thể huỷ đơn hay mua lại
            các khoá trong đơn. Nếu bạn đã chuyển khoản, đừng chuyển lại. Bấm &quot;Kiểm tra thanh toán&quot; để cập nhật.
          </p>
          <Button variant="outline" className="shrink-0" isLoading={isCheckingPayment} onClick={() => onCheckPayment(order)}>
            Kiểm tra thanh toán
          </Button>
        </div>
      )}

      {refundNeeded && (
        <p className="mt-4 text-sm font-medium text-amber-700 dark:text-amber-400">{REFUND_NEEDED_NOTICE}</p>
      )}

      {lateRefundedAt && (
        <p className="mt-4 text-sm font-medium text-green-700 dark:text-green-400">
          Đã hoàn tiền cho khoản chuyển khoản của đơn này vào {formatOrderDateTime(lateRefundedAt)}.
        </p>
      )}

      {/* Học viên chỉ thấy câu chung. `refund_reason` là ghi chú đối soát nội bộ của admin (backend đã
          bỏ khỏi phản hồi học viên) nên KHÔNG bao giờ render ở đây dù có mặt trong dữ liệu. */}
      {order.status === "refunded" && (
        <p className="mt-4 text-sm text-muted-foreground">{REFUNDED_NOTICE}</p>
      )}

      {closedWithCode && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {order.status === "expired"
              ? "Nếu bạn đã chuyển khoản cho đơn này, hãy kiểm tra thanh toán trước khi tạo đơn mới để không phải trả hai lần."
              : "Nếu bạn đã chuyển khoản cho đơn này, hãy kiểm tra để hệ thống đối chiếu với ngân hàng."}
          </p>
          <Button variant="outline" className="shrink-0" isLoading={isCheckingPayment} onClick={() => onCheckPayment(order)}>
            Kiểm tra thanh toán
          </Button>
        </div>
      )}

      {isExpired && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">Đơn đã hết hạn giữ chỗ. Bạn có thể tạo đơn mới theo giá hiện tại.</p>
          <Button className="shrink-0" isLoading={isReordering} onClick={() => onReorder(order)}>
            Tạo đơn mới
          </Button>
        </div>
      )}
    </article>
  );
}
