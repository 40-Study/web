"use client";

/**
 * "Đơn hàng của tôi" (B3, QA vòng 2 N1). Trước đây không có trang nào liệt kê đơn: đóng hộp
 * thanh toán là mất đường quay lại đơn đang chờ chuyển khoản, cũng không huỷ được.
 * Đơn còn mở (pending/processing, chưa quá hạn) có 2 hành động:
 * - "Tiếp tục thanh toán": mở lại OrderPaymentDialog. Backend trả lại ĐÚNG mã chuyển khoản cũ nếu
 *   đơn đã "processing" và mã còn hạn, hoặc tạo phiên mới nếu đơn còn "pending".
 * - "Huỷ đơn": xác nhận rồi POST /orders/:id/cancel.
 * Đơn hết hạn (backend trả 409 ERR_ORDER_EXPIRED khi mở thanh toán, hoặc đã "expired"): "Tạo đơn
 * mới" gọi POST /orders (buy_now) cho đúng các khoá của đơn đó, giá tính lại theo hiện tại, rồi mở
 * hộp thanh toán cho đơn mới.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import { QueryState } from "@/components/common/query-state";
import { OrderPaymentDialog } from "@/components/checkout/order-payment-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import {
  PAYMENT_RECONCILING_NOTICE,
  REFUND_NEEDED_NOTICE,
  useCancelOrder,
  useCheckPayment,
  useCreateOrder,
  useMyOrders,
} from "@/hooks/queries/use-orders";
import { classConflictMessage, conflictClassName, isClassConflictError } from "@/lib/class-selection";
import { isNoOpenClassError, noOpenClassCourseId, NO_OPEN_CLASS_MESSAGE } from "@/lib/course-delivery-mode";
import { ORDER_STATUS_LABEL, type Order, type OrderStatus } from "@/services/order.service";
import { MyOrderCard } from "./_components/my-order-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PAGE_SIZE = 10;
const STATUS_FILTERS: OrderStatus[] = ["pending", "processing", "completed", "cancelled", "refunded", "expired"];

// Radix Select không nhận value rỗng nên "tất cả" dùng giá trị riêng, ánh xạ về "" ở state.
const ALL_STATUSES = "__all__";

export default function MyOrdersPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | "">("");
  const { data, isLoading, isError, error, refetch } = useMyOrders({
    page,
    limit: PAGE_SIZE,
    status: status || undefined,
  });
  const cancelMutation = useCancelOrder();
  const createOrderMutation = useCreateOrder();
  const checkPaymentMutation = useCheckPayment();

  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<Order | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const orders = data?.orders ?? [];

  const closePayment = () => {
    setPayingOrder(null);
    // Mở phiên thanh toán chuyển đơn pending -> processing: tải lại để trạng thái/hạn hiện đúng.
    refetch();
  };

  // Lỗi (409 đơn đang mở, đã ghi danh...) đã được useCreateOrder toast sẵn.
  const reorder = async (order: Order) => {
    setReorderingId(order.id);
    // Re-review #76 vòng 2: đơn từng có mã chuyển khoản (processing quá hạn, hoặc đã expired) có thể
    // đã được trả tiền. Hỏi backend đối chiếu lần cuối TRƯỚC khi tạo đơn mới, để không dẫn học viên
    // trả lần 2. Lỗi gọi API đã được useCheckPayment toast.
    if (order.status !== "pending") {
      let checked;
      try {
        checked = await checkPaymentMutation.mutateAsync(order.id);
      } catch {
        setReorderingId(null);
        return;
      }
      if (checked.status === "completed" || checked.status === "paid") {
        toast.success("Đơn này đã được thanh toán, khoá học đã được thêm vào tài khoản của bạn.");
        refetch();
        setReorderingId(null);
        return;
      }
      if (checked.late_payment_received) {
        toast.info(`${REFUND_NEEDED_NOTICE}. Vui lòng không chuyển khoản lại.`);
        refetch();
        setReorderingId(null);
        return;
      }
      // Ngân hàng lỗi: chưa biết tiền đã về hay chưa, không tạo đơn mới (useCheckPayment đã toast).
      if (checked.bank_unavailable) {
        setReorderingId(null);
        return;
      }
      if (checked.status !== "expired") {
        toast.error("Chưa xác minh được thanh toán của đơn này. Nếu bạn đã chuyển khoản, đừng chuyển lại; vui lòng thử lại sau ít phút.");
        setReorderingId(null);
        return;
      }
    }
    // buy_now chỉ nhận lớp qua class_selections: gửi lại lớp đã chọn ở đơn cũ, nếu không học viên mất lớp mà không hay biết.
    const classSelections = order.items
      .filter((item) => item.class_id)
      .map((item) => ({ course_id: item.course_id, class_id: item.class_id as string }));
    createOrderMutation.mutate(
      {
        source: "buy_now",
        course_ids: order.items.map((item) => item.course_id),
        ...(classSelections.length > 0 ? { class_selections: classSelections } : {}),
        idempotency_key: uuidv4(),
      },
      {
        // useCreateOrder không toast lỗi lớp (chỗ gọi tự báo kèm tên lớp). Trang này không chọn lại được lớp, nên chỉ đường về trang khoá học.
        onError: (error) => {
          if (isClassConflictError(error)) {
            toast.error(classConflictMessage([conflictClassName(error, order.items) ?? "đã chọn"], error, "ở trang khoá học rồi đặt lại"));
          }
          // Khoá học theo lớp vừa hết lớp mở (useCreateOrder không toast): báo kèm đường về trang khoá học để đăng ký nhận thông báo.
          if (isNoOpenClassError(error)) {
            const courseId = noOpenClassCourseId(error, order.items);
            toast.error(NO_OPEN_CLASS_MESSAGE, {
              action: { label: courseId ? "Xem khoá học" : "Xem khoá học khác", onClick: () => window.location.assign(courseId ? `/courses/${courseId}` : "/courses") },
            });
          }
        },
        onSuccess: (created) => {
          refetch();
          if (created.status === "completed") {
            // Khoá đã chuyển miễn phí: backend hoàn tất đơn 0đ và ghi danh ngay.
            toast.success("Đã ghi danh khoá học");
            return;
          }
          setPayingOrder(created);
        },
        onSettled: () => setReorderingId(null),
      }
    );
  };

  // Review #76 vòng 3: đơn "Đang đối chiếu" chỉ có nút kiểm tra. Backend đối chiếu ngân hàng rồi trả
  // completed / expired / vẫn processing; tải lại danh sách để thẻ hiện đúng trạng thái mới.
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const checkReconciling = async (order: Order) => {
    setCheckingId(order.id);
    try {
      const checked = await checkPaymentMutation.mutateAsync(order.id);
      if (checked.status === "completed" || checked.status === "paid") {
        toast.success("Đơn này đã được thanh toán, khoá học đã được thêm vào tài khoản của bạn.");
      } else if (checked.late_payment_received) {
        toast.info(`${REFUND_NEEDED_NOTICE}. Vui lòng không chuyển khoản lại.`);
      } else if (checked.bank_unavailable) {
        // Ngân hàng lỗi ≠ chưa có giao dịch: useCheckPayment đã toast "thử lại sau", không báo thêm.
      } else if (checked.status === "expired") {
        toast.info("Không tìm thấy giao dịch cho đơn này, đơn đã hết hạn. Bạn có thể tạo đơn mới.");
      } else if (checked.status === "cancelled") {
        toast.info("Chưa ghi nhận giao dịch nào cho đơn đã huỷ này.");
      } else {
        toast.info(PAYMENT_RECONCILING_NOTICE);
      }
      refetch();
    } catch {
      // Lỗi gọi API đã được useCheckPayment toast.
    } finally {
      setCheckingId(null);
    }
  };

  const retryExpiredPayment = () => {
    const expired = payingOrder;
    setPayingOrder(null);
    if (expired) void reorder(expired);
  };

  const confirmCancel = () => {
    if (!cancellingOrder) return;
    cancelMutation.mutate(cancellingOrder.id, { onSettled: () => setCancellingOrder(null) });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Đơn hàng của tôi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tiếp tục thanh toán hoặc huỷ các đơn đang chờ. Cần hoàn tiền? Vui lòng liên hệ bộ phận hỗ trợ.
        </p>
      </div>

      <Select
        value={status || ALL_STATUSES}
        onValueChange={(value) => {
          setStatus(value === ALL_STATUSES ? "" : (value as OrderStatus));
          setPage(1);
        }}
      >
        <SelectTrigger aria-label="Lọc theo trạng thái" className="w-full sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_STATUSES}>Tất cả trạng thái</SelectItem>
          {STATUS_FILTERS.map((s) => (
            <SelectItem key={s} value={s}>
              {ORDER_STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && orders.length === 0}
        emptyTitle="Chưa có đơn hàng nào"
        emptyDescription={status ? "Không có đơn nào ở trạng thái này." : "Các đơn mua khoá học của bạn sẽ hiện ở đây."}
      >
        <div className="space-y-4">
          {orders.map((order) => (
            <MyOrderCard
              key={order.id}
              order={order}
              onPay={setPayingOrder}
              onCancel={setCancellingOrder}
              onReorder={reorder}
              isReordering={reorderingId === order.id}
              onCheckPayment={checkReconciling}
              isCheckingPayment={checkingId === order.id}
            />
          ))}
        </div>

        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Trang {data.page}/{data.total_pages}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </Button>
              <Button variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)}>
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>

      <OrderPaymentDialog
        orderId={payingOrder?.id ?? null}
        amount={payingOrder ? Number(payingOrder.total_amount) : 0}
        open={!!payingOrder}
        onOpenChange={(next) => {
          if (!next) closePayment();
        }}
        onPaid={() => {
          const paidId = payingOrder?.id;
          setPayingOrder(null);
          toast.success("Thanh toán thành công!");
          if (paidId) router.push(`/checkout/success?order_id=${paidId}`);
        }}
        onRetryExpired={retryExpiredPayment}
      />

      <Dialog open={!!cancellingOrder} onOpenChange={(next) => !next && setCancellingOrder(null)}>
        <DialogContent>
          <DialogTitle>Huỷ đơn hàng?</DialogTitle>
          <DialogDescription>
            Đơn <strong>{cancellingOrder?.order_number}</strong> sẽ bị huỷ. Nếu bạn đã chuyển khoản cho đơn này,
            đừng huỷ mà hãy liên hệ hỗ trợ.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancellingOrder(null)}>
              Giữ đơn
            </Button>
            <Button variant="destructive" isLoading={cancelMutation.isPending} onClick={confirmCancel}>
              Huỷ đơn
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
