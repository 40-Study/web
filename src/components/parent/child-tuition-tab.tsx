"use client";

import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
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

const PAGE_SIZE = 10;

/**
 * Tab "Học phí" (Discord #8): đơn con đã tạo, lọc trạng thái, mở chi tiết để thanh toán hộ / tải biên lai. Phụ huynh không
 * tự mua khoá: không có nút tạo đơn ở đây (backend vẫn chặn 403 ERR_PARENT_CANNOT_PURCHASE ở /orders).
 */
export function ChildTuitionTab({ childId }: { childId: string }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ParentChildOrder | null>(null);
  const { data, isLoading, isError, error, refetch } = useChildOrders(childId, { status, page, limit: PAGE_SIZE });

  if (selected) {
    return <ChildOrderDetail childId={childId} initialOrder={selected} onBack={() => setSelected(null)} />;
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
      <p className="text-sm text-muted-foreground dark:text-gray-300">
        Đơn khoá học do con tạo. Bạn có thể thanh toán hộ đơn đang chờ và tải biên lai khi đơn đã hoàn tất.
      </p>
      <label className="flex items-center gap-2 text-sm text-foreground/85 dark:text-gray-300">
        Trạng thái
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-md border bg-card px-2 py-1 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
        >
          {ORDER_STATUS_FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </label>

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
              <button
                type="button"
                onClick={() => setSelected(o)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground dark:text-gray-100">
                    {o.items.map((i) => i.course_name).join(", ") || `Đơn ${o.order_number}`}
                  </p>
                  <p className="text-sm text-muted-foreground dark:text-gray-400">
                    {o.order_number} · {formatVnDateTime(o.created_at)} · {ORDER_STATUS_LABEL[o.status] ?? o.status}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right">
                    <p className="font-semibold text-foreground dark:text-gray-100">{formatCurrency(o.total_amount)}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${paymentStateBadge(o.payment_state)}`}>
                      {paymentStateLabel(o.payment_state)}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-50 dark:border-gray-700">
            Trước
          </button>
          <span className="text-foreground/85 dark:text-gray-300">
            Trang {page}/{totalPages}
          </span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-50 dark:border-gray-700">
            Sau
          </button>
        </div>
      )}
    </div>
  );
}
