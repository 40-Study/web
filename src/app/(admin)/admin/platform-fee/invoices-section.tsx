"use client";

import { useState } from "react";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminPlatformFeeInvoices, useAdminVerifyPlatformFeeInvoice } from "@/hooks/queries/use-platform-fee";
import { formatCurrency } from "@/lib/utils";
import { formatVnDate } from "@/lib/vn-datetime";
import {
  PLATFORM_FEE_PERIOD_LABELS,
  PLATFORM_FEE_TARGET_LABELS,
  PLATFORM_INVOICE_CANCEL_LABELS,
  toMoney,
  type PlatformInvoiceStatus,
} from "@/services/platform-fee.service";
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const INVOICE_STATUS_FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "PENDING", label: "Chờ thanh toán" },
  { value: "PAID", label: "Đã thanh toán" },
  { value: "CANCELLED", label: "Đã huỷ" },
];

const STATUS_LABEL: Record<PlatformInvoiceStatus, { label: string; variant: "warning" | "success" | "outline" }> = {
  PENDING: { label: "Chờ thanh toán", variant: "warning" },
  PAID: { label: "Đã thanh toán", variant: "success" },
  CANCELLED: { label: "Đã huỷ", variant: "outline" },
};

export function InvoicesSection() {
  const [status, setStatus] = useState<PlatformInvoiceStatus | "">("PENDING");
  const [page, setPage] = useState(1);
  const invoices = useAdminPlatformFeeInvoices({ status, page });
  const verify = useAdminVerifyPlatformFeeInvoice();
  const items = invoices.data?.items ?? [];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <OptionSelect
          aria-label="Lọc theo trạng thái hoá đơn"
          className="sm:w-56"
          value={status}
          onValueChange={(next) => {
            setStatus(next as PlatformInvoiceStatus | "");
            setPage(1);
          }}
          options={INVOICE_STATUS_FILTERS}
        />
        <p className="text-xs text-muted-foreground">
          Hệ thống tự đối chiếu ngân hàng mỗi 5 phút; bấm Kiểm tra để đối chiếu ngay khi đối tác báo đã chuyển.
        </p>
      </div>
      <RefetchIndicator active={invoices.isPlaceholderData} />
      <QueryState
        isLoading={invoices.isLoading}
        isError={invoices.isError}
        error={invoices.error}
        hasData={invoices.data !== undefined}
        onRetry={() => invoices.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Không có hoá đơn"
        loadingFallback={<TableSkeleton rows={6} columns={6} />}
      >
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table className="w-full min-w-[760px] text-sm">
            <TableHeader className="bg-muted/50 text-left text-xs text-muted-foreground">
              <TableRow className="border-0">
                <TableHead className="p-3">Mã</TableHead>
                <TableHead className="p-3">Đối tác</TableHead>
                <TableHead className="p-3">Mức / kỳ</TableHead>
                <TableHead className="p-3 text-right">Số tiền</TableHead>
                <TableHead className="p-3">Tạo</TableHead>
                <TableHead className="p-3">Trạng thái</TableHead>
                <TableHead className="p-3" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y">
              {items.map((inv) => (
                <TableRow key={inv.id} className="border-0">
                  <TableCell className="p-3 font-mono text-xs">{inv.payment_code}</TableCell>
                  <TableCell className="p-3">
                    {inv.owner_name ? (
                      <>
                        <p className="font-medium">{inv.owner_name}</p>
                        <p className="text-xs text-muted-foreground">{PLATFORM_FEE_TARGET_LABELS[inv.owner_type]}</p>
                      </>
                    ) : (
                      PLATFORM_FEE_TARGET_LABELS[inv.owner_type]
                    )}
                  </TableCell>
                  <TableCell className="p-3">
                    {inv.tier_name} · {PLATFORM_FEE_PERIOD_LABELS[inv.period]}
                  </TableCell>
                  <TableCell className="p-3 text-right">{formatCurrency(toMoney(inv.amount))}</TableCell>
                  <TableCell className="p-3">{formatVnDate(inv.created_at)}</TableCell>
                  <TableCell className="p-3">
                    <Badge variant={STATUS_LABEL[inv.status].variant}>{STATUS_LABEL[inv.status].label}</Badge>
                    {inv.cancel_reason && (
                      <p className="mt-1 text-xs text-muted-foreground">{PLATFORM_INVOICE_CANCEL_LABELS[inv.cancel_reason]}</p>
                    )}
                  </TableCell>
                  <TableCell className="p-3 text-right">
                    {inv.status !== "PAID" && (
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={verify.isPending && verify.variables === inv.id}
                        disabled={verify.isPending}
                        onClick={() => verify.mutate(inv.id)}
                      >
                        Kiểm tra
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PaginationControls page={page} totalCount={invoices.data?.total ?? 0} pageSize={20} onPageChange={setPage} />
      </QueryState>
    </section>
  );
}
