"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminPlatformFeeReviews, useAdminResolvePlatformFeeReview } from "@/hooks/queries/use-platform-fee-reviews";
import { formatCurrency } from "@/lib/utils";
import { formatVnDate } from "@/lib/vn-datetime";
import {
  PAYMENT_REVIEW_REASON_LABELS,
  PLATFORM_FEE_TARGET_LABELS,
  toMoney,
  type PaymentReviewAction,
  type PaymentReviewStatus,
  type PlatformFeePaymentReview,
} from "@/services/platform-fee.service";
import { SELECT_CLASS } from "./tier-form-dialog";

const ACTION_COPY: Record<PaymentReviewAction, { title: string; description: string; label: string }> = {
  EXTEND: {
    title: "Ghi nhận khoản chuyển và gia hạn?",
    description: "Hoá đơn được đánh dấu đã trả và đối tác được cộng hạn theo kỳ của hoá đơn, kể cả khi số tiền hoặc hoá đơn không khớp.",
    label: "Gia hạn",
  },
  REFUND: {
    title: "Đánh dấu đã hoàn tiền?",
    description: "Chỉ đóng mục này (không cộng hạn). Hãy hoàn tiền cho đối tác ngoài hệ thống trước khi xác nhận.",
    label: "Đã hoàn tiền",
  },
};

/**
 * Khoản chuyển không được tự ghi nhận: tiền tới cho hoá đơn đã huỷ / hết hạn, sai số tiền, hoặc đối tác không còn bị áp
 * phí. Hệ thống không tự cộng hạn các khoản này; admin chọn gia hạn hoặc đã hoàn tiền.
 */
export function PaymentReviewsSection() {
  const [status, setStatus] = useState<PaymentReviewStatus | "">("OPEN");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<{ review: PlatformFeePaymentReview; action: PaymentReviewAction } | null>(null);
  const reviews = useAdminPlatformFeeReviews({ status, page });
  const resolve = useAdminResolvePlatformFeeReview();
  const items = reviews.data?.items ?? [];
  const copy = pending ? ACTION_COPY[pending.action] : null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Lọc theo trạng thái đối soát"
          className={`${SELECT_CLASS} sm:w-56`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as PaymentReviewStatus | "");
            setPage(1);
          }}
        >
          <option value="OPEN">Chờ xử lý</option>
          <option value="RESOLVED">Đã xử lý</option>
          <option value="">Tất cả</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Khoản chuyển cho hoá đơn đã huỷ, hết hạn hoặc sai số tiền không được tự gia hạn.
        </p>
      </div>
      <QueryState
        isLoading={reviews.isLoading}
        isError={reviews.isError}
        error={reviews.error}
        hasData={reviews.data !== undefined}
        onRetry={() => reviews.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Không có khoản chuyển cần đối soát"
      >
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Đối tác</th>
                <th className="p-3">Mã hoá đơn</th>
                <th className="p-3 text-right">Đã chuyển / hoá đơn</th>
                <th className="p-3">Lý do</th>
                <th className="p-3">Ngày chuyển</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((rv) => (
                <tr key={rv.id}>
                  <td className="p-3">
                    <p className="font-medium">{rv.owner_name || "—"}</p>
                    <p className="text-xs text-muted-foreground">{PLATFORM_FEE_TARGET_LABELS[rv.owner_type]}</p>
                  </td>
                  <td className="p-3 font-mono text-xs">{rv.payment_code}</td>
                  <td className="p-3 text-right">
                    {formatCurrency(toMoney(rv.amount))}
                    <span className="block text-xs text-muted-foreground">{formatCurrency(toMoney(rv.invoice_amount))}</span>
                  </td>
                  <td className="p-3">
                    <Badge variant="warning">{PAYMENT_REVIEW_REASON_LABELS[rv.reason]}</Badge>
                  </td>
                  <td className="p-3">{formatVnDate(rv.transaction_at ?? rv.created_at)}</td>
                  <td className="p-3 text-right">
                    {rv.status === "OPEN" ? (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => setPending({ review: rv, action: "REFUND" })}>
                          Đã hoàn tiền
                        </Button>
                        {/* Khoản chuyển trùng của hoá đơn đã trả: không cộng hạn lần nữa, chỉ hoàn tiền. */}
                        {rv.reason !== "DUPLICATE" && (
                          <Button size="sm" onClick={() => setPending({ review: rv, action: "EXTEND" })}>
                            Gia hạn
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Badge variant="outline">{rv.resolution === "EXTEND" ? "Đã gia hạn" : "Đã hoàn tiền"}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationControls page={page} totalCount={reviews.data?.total ?? 0} pageSize={20} onPageChange={setPage} />
      </QueryState>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && !resolve.isPending && setPending(null)}
        title={copy?.title ?? ""}
        description={copy?.description}
        confirmLabel={copy?.label ?? ""}
        destructive={pending?.action === "REFUND"}
        pending={resolve.isPending}
        onConfirm={() =>
          pending &&
          resolve.mutate({ id: pending.review.id, action: pending.action }, { onSettled: () => setPending(null) })
        }
      />
    </section>
  );
}
