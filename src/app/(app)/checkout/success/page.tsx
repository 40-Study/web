"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, BookOpen, ArrowRight, Clock3, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/common/query-state";
import { useOrder } from "@/hooks/queries/use-orders";
import { useRoleAwareHref } from "@/hooks/use-role-aware-href";
import { ORDER_STATUS_LABEL } from "@/services/order.service";
import { formatCurrency } from "@/lib/utils";
import { hasClassPlacement, OrderClassPlacementNotice } from "@/components/checkout/order-class-placement-notice";
import "@/components/commerce/commerce.css";
const PLACEMENT_POLL_MS = 3000;
const PLACEMENT_MAX_POLLS = 6;

export default function CheckoutSuccessPage() {
  const roleAwareHref = useRoleAwareHref();
  const orderId = useSearchParams().get("order_id");
  const query = useOrder(orderId || "");
  const order = query.data;
  const paid = order?.status === "completed";
  const free = paid && Number(order?.total_amount) === 0;
  // Có khoá học theo lớp với kết quả xếp lớp: nói theo từng lớp thay vì câu chung "học ngay" (khoá chờ xếp lớp chưa học được).
  const placementItems = paid ? (order?.items ?? []).filter(hasClassPlacement) : [];
  // Vừa thanh toán xong, backend có thể còn đang xếp lớp (`pending` tạm thời): tải lại vài lần cho tới khi kết quả chốt.
  const pendingPlacement = placementItems.some((item) => item.class_placement === "pending");
  const refetchOrder = query.refetch;
  useEffect(() => {
    if (!pendingPlacement) return;
    let polls = 0;
    const timer = setInterval(() => {
      polls += 1;
      void refetchOrder();
      if (polls >= PLACEMENT_MAX_POLLS) clearInterval(timer);
    }, PLACEMENT_POLL_MS);
    return () => clearInterval(timer);
  }, [pendingPlacement, refetchOrder]);
  if (!orderId)
    return (
      <div className="commerce-page max-w-xl py-16 text-center">
        <h1 className="text-xl font-semibold">Chưa có thông tin đơn hàng</h1>
        <p className="my-4 text-sm text-muted-foreground">
          Mở Đơn hàng của tôi để xem trạng thái thanh toán.
        </p>
        <Link href="/orders">
          <Button>Xem đơn hàng</Button>
        </Link>
      </div>
    );
  return (
    <div className="commerce-page max-w-2xl py-12">
      <QueryState
        hasData={!!query.data}
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
      >
        {order && (
          <section className="commerce-panel p-6 sm:p-10">
            <div className="mb-6 flex justify-center">
              {paid ? (
                <CheckCircle2 className="h-14 w-14 text-emerald-500" />
              ) : (
                <Clock3 className="h-14 w-14 text-amber-500" />
              )}
            </div>
            <h1 className="text-center text-2xl font-semibold tracking-tight">
              {paid ? (free ? "Đăng ký thành công" : "Thanh toán thành công") : ORDER_STATUS_LABEL[order.status]}
            </h1>
            <p className="mt-3 text-center text-sm leading-relaxed text-muted-foreground">
              {paid
                ? placementItems.length > 0
                  ? "Khoá học đã được thêm vào tài khoản. Thông tin lớp học của bạn ở bên dưới."
                  : "Khoá học đã được thêm vào tài khoản. Bạn có thể bắt đầu học ngay."
                : "Đơn chưa được xác nhận thanh toán hoàn tất. Xem chi tiết trong Đơn hàng của tôi để tiếp tục."}
            </p>
            <div className="my-7 rounded-xl bg-muted/50 p-5">
              <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
                <ReceiptText className="h-4 w-4" />
                {order.order_number}
              </div>
              {order.items.map((item) => (
                <div key={item.id} className="my-3 flex justify-between gap-4 text-sm">
                  <span>{item.course_name}</span>
                  <span className="shrink-0">{formatCurrency(Number(item.final_price))}</span>
                </div>
              ))}
              <div className="mt-5 flex justify-between border-t pt-4 text-sm">
                <span>{paid ? (free ? "Miễn phí" : "Đã thanh toán") : "Tổng đơn hàng"}</span>
                <strong>{formatCurrency(Number(order.total_amount))}</strong>
              </div>
            </div>
            {placementItems.length > 0 && (
              <div className="mb-7 space-y-3">
                {placementItems.map((item) => (
                  <OrderClassPlacementNotice key={item.id} item={item} />
                ))}
              </div>
            )}
            <div className="space-y-3">
              <Link href={paid ? roleAwareHref("/my-courses") : "/orders"} className="block">
                <Button size="lg" className="w-full">
                  <BookOpen className="mr-2 h-4 w-4" />
                  {paid ? "Đi đến khoá học của tôi" : "Xem trạng thái đơn hàng"}
                </Button>
              </Link>
              <Link href="/courses" className="block">
                <Button variant="outline" className="w-full">
                  Khám phá khoá học
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
            <p className="commerce-help text-center">
              Bạn có thể xem lại thông tin tại{" "}
              <Link href="/orders" className="text-indigo-600 dark:text-indigo-400">
                Đơn hàng của tôi
              </Link>{" "}
              hoặc{" "}
              <Link href="/help" className="text-indigo-600 dark:text-indigo-400">
                liên hệ hỗ trợ
              </Link>
              .
            </p>
          </section>
        )}
      </QueryState>
    </div>
  );
}
