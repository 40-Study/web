"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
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
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const REVIEW_STATUS_FILTERS = [
  { value: "OPEN", label: "Chờ xử lý" },
  { value: "RESOLVED", label: "Đã xử lý" },
  { value: "", label: "Tất cả" },
];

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
        <OptionSelect
          aria-label="Lọc theo trạng thái đối soát"
          className="sm:w-56"
          value={status}
          onValueChange={(next) => {
            setStatus(next as PaymentReviewStatus | "");
            setPage(1);
          }}
          options={REVIEW_STATUS_FILTERS}
        />
        <p className="text-xs text-muted-foreground">
          Khoản chuyển cho hoá đơn đã huỷ, hết hạn hoặc sai số tiền không được tự gia hạn.
        </p>
      </div>
      <RefetchIndicator active={reviews.isPlaceholderData} />
      <QueryState
        isLoading={reviews.isLoading}
        isError={reviews.isError}
        error={reviews.error}
        hasData={reviews.data !== undefined}
        onRetry={() => reviews.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Không có khoản chuyển cần đối soát"
        loadingFallback={<TableSkeleton rows={6} columns={6} />}
      >
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table className="w-full min-w-[820px] text-sm">
            <TableHeader className="bg-muted/50 text-left text-xs text-muted-foreground">
              <TableRow className="border-0">
                <TableHead className="p-3">Đối tác</TableHead>
                <TableHead className="p-3">Mã hoá đơn</TableHead>
                <TableHead className="p-3 text-right">Đã chuyển / hoá đơn</TableHead>
                <TableHead className="p-3">Lý do</TableHead>
                <TableHead className="p-3">Ngày chuyển</TableHead>
                <TableHead className="p-3" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y">
              {items.map((rv) => (
                <TableRow key={rv.id} className="border-0">
                  <TableCell className="p-3">
                    <p className="font-medium">{rv.owner_name || "—"}</p>
                    <p className="text-xs text-muted-foreground">{PLATFORM_FEE_TARGET_LABELS[rv.owner_type]}</p>
                  </TableCell>
                  <TableCell className="p-3 font-mono text-xs">{rv.payment_code}</TableCell>
                  <TableCell className="p-3 text-right">
                    {formatCurrency(toMoney(rv.amount))}
                    <span className="block text-xs text-muted-foreground">{formatCurrency(toMoney(rv.invoice_amount))}</span>
                  </TableCell>
                  <TableCell className="p-3">
                    <Badge variant="warning">{PAYMENT_REVIEW_REASON_LABELS[rv.reason]}</Badge>
                  </TableCell>
                  <TableCell className="p-3">{formatVnDate(rv.transaction_at ?? rv.created_at)}</TableCell>
                  <TableCell className="p-3 text-right">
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
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
