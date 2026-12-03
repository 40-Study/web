"use client";

import { useState } from "react";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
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
import { SELECT_CLASS } from "./tier-form-dialog";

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
        <select
          aria-label="Lọc theo trạng thái hoá đơn"
          className={`${SELECT_CLASS} sm:w-56`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as PlatformInvoiceStatus | "");
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          <option value="PENDING">Chờ thanh toán</option>
          <option value="PAID">Đã thanh toán</option>
          <option value="CANCELLED">Đã huỷ</option>
        </select>
        <p className="text-xs text-muted-foreground">
          Hệ thống tự đối chiếu ngân hàng mỗi 5 phút; bấm Kiểm tra để đối chiếu ngay khi đối tác báo đã chuyển.
        </p>
      </div>
      <QueryState
        isLoading={invoices.isLoading}
        isError={invoices.isError}
        error={invoices.error}
        hasData={invoices.data !== undefined}
        onRetry={() => invoices.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Không có hoá đơn"
      >
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Mã</th>
                <th className="p-3">Đối tác</th>
                <th className="p-3">Mức / kỳ</th>
                <th className="p-3 text-right">Số tiền</th>
                <th className="p-3">Tạo</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((inv) => (
                <tr key={inv.id}>
                  <td className="p-3 font-mono text-xs">{inv.payment_code}</td>
                  <td className="p-3">{PLATFORM_FEE_TARGET_LABELS[inv.owner_type]}</td>
                  <td className="p-3">
                    {inv.tier_name} · {PLATFORM_FEE_PERIOD_LABELS[inv.period]}
                  </td>
                  <td className="p-3 text-right">{formatCurrency(toMoney(inv.amount))}</td>
                  <td className="p-3">{formatVnDate(inv.created_at)}</td>
                  <td className="p-3">
                    <Badge variant={STATUS_LABEL[inv.status].variant}>{STATUS_LABEL[inv.status].label}</Badge>
                    {inv.cancel_reason && (
                      <p className="mt-1 text-xs text-muted-foreground">{PLATFORM_INVOICE_CANCEL_LABELS[inv.cancel_reason]}</p>
                    )}
                  </td>
                  <td className="p-3 text-right">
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationControls page={page} totalCount={invoices.data?.total ?? 0} pageSize={20} onPageChange={setPage} />
      </QueryState>
    </section>
  );
}
