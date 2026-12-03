"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/common/option-select";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { formatCurrency } from "@/lib/utils";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { ORDER_STATUS_LABEL } from "@/services/order.service";
import {
  PAYMENT_PERMISSION_DENIED_MESSAGE,
  isChildPaymentPermissionDenied,
  type ParentChildOrder,
} from "@/services/parent-tuition.service";
import { useChildOrders } from "@/hooks/queries/use-parent-tuition";
import { ChildSectionError } from "./child-section-error";
import { ChildOrderDetail } from "./child-order-detail";
import { ORDER_STATUS_FILTERS, paymentStateBadge, paymentStateLabel } from "./child-tuition-labels";
import { Badge } from "@/components/ui/badge";

const PAGE_SIZE = 10;

/**
 * Tab "Học phí" (Discord #8): đơn của con (con tự tạo hoặc phụ huynh mua cho con), lọc trạng thái, mở chi tiết để thanh
 * toán hộ / tải biên lai. "Mua khoá học cho con" dẫn tới danh mục khoá học: trang khoá có nút "Mua cho con".
 */
export function ChildTuitionTab({ childId, childName }: { childId: string; childName?: string }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ParentChildOrder | null>(null);
  const { data, isLoading, isError, error, refetch } = useChildOrders(childId, { status, page, limit: PAGE_SIZE });

  if (selected) {
    return <ChildOrderDetail childId={childId} childName={childName} initialOrder={selected} onBack={() => setSelected(null)} />;
  }

  if (isChildPaymentPermissionDenied(error)) {
    return (
      <p role="status" className="py-8 text-center text-sm text-muted-foreground dark:text-gray-300">
        {PAYMENT_PERMISSION_DENIED_MESSAGE}
      </p>
    );
  }

  const orders = data?.orders ?? [];
  const totalPages = data?.total_pages ?? 1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground dark:text-gray-300">
          Đơn khoá học của con: con tự tạo hoặc bạn mua cho con. Bạn có thể thanh toán hộ đơn đang chờ và tải biên lai khi
          đơn đã hoàn tất.
        </p>
        <Link
          href="/courses"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          <ShoppingCart className="h-4 w-4" aria-hidden />
          Mua khoá học cho con
        </Link>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="child-order-status-filter" className="text-sm font-normal text-foreground/85 dark:text-gray-300">
          Trạng thái
        </Label>
        <OptionSelect
          id="child-order-status-filter"
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={ORDER_STATUS_FILTERS}
          className="h-9 w-48"
        />
      </div>

      {isError && data && <StaleDataNotice resourceLabel="danh sách đơn" onRetry={() => refetch()} />}

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
        </div>
      ) : isError && !data ? (
        <ChildSectionError label="danh sách đơn học phí" onRetry={() => refetch()} />
      ) : orders.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground dark:text-gray-400">
          {status ? "Không có đơn nào ở trạng thái này." : "Con chưa có đơn khoá học nào."}
        </p>
      ) : (
        <ul className="space-y-2" data-testid="child-order-list">
          {orders.map((o) => (
            <li key={o.id}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setSelected(o)}
                className="h-auto w-full justify-between gap-3 whitespace-normal rounded-lg border p-3 text-left text-base font-normal hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground dark:text-gray-100">
                    {o.items.map((i) => i.course_name).join(", ") || `Đơn ${o.order_number}`}
                  </p>
                  <p className="text-sm text-muted-foreground dark:text-gray-400">
                    {o.order_number} · {formatVnDateTime(o.created_at)} · {ORDER_STATUS_LABEL[o.status] ?? o.status}
                  </p>
                  {o.purchased_by_parent && (
                    <p className="text-xs font-medium text-primary-700 dark:text-primary-300">
                      Phụ huynh mua cho {childName || "con"}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <p className="font-semibold text-foreground dark:text-gray-100">{formatCurrency(o.total_amount)}</p>
                    <Badge className={`rounded-full px-2 py-0.5 text-xs font-medium ${paymentStateBadge(o.payment_state)}`}>
                      {paymentStateLabel(o.payment_state)}
                    </Badge>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                </div>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Trước
          </Button>
          <span className="text-foreground/85 dark:text-gray-300">
            Trang {page}/{totalPages}
          </span>
          <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Sau
          </Button>
        </div>
      )}
    </div>
  );
}
