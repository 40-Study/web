"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Lock, Receipt } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlatformFeePaymentDialog } from "@/components/platform-fee/platform-fee-payment-dialog";
import { AvailableTiersSection, HowItWorksSection } from "@/components/platform-fee/platform-fee-info-sections";
import {
  useCreatePlatformFeeInvoice,
  useMyPlatformFee,
  usePlatformFeeScope,
  useMyPlatformFeeInvoices,
} from "@/hooks/queries/use-platform-fee";
import { formatCurrency, cn } from "@/lib/utils";
import { formatVnDate } from "@/lib/vn-datetime";
import {
  PLATFORM_FEE_PERIOD_LABELS,
  PLATFORM_INVOICE_CANCEL_LABELS,
  toMoney,
  type PlatformFeeInvoice,
  type PlatformFeePeriod,
  type PlatformInvoiceStatus,
  type PlatformSubscription,
} from "@/services/platform-fee.service";

const INVOICE_STATUS: Record<PlatformInvoiceStatus, { label: string; variant: "warning" | "success" | "outline" }> = {
  PENDING: { label: "Chờ thanh toán", variant: "warning" },
  PAID: { label: "Đã thanh toán", variant: "success" },
  CANCELLED: { label: "Đã huỷ", variant: "outline" },
};

function SubscriptionSummary({ sub }: { sub: PlatformSubscription }) {
  const expiringSoon = !sub.locked && sub.days_left <= 30;
  return (
    <section
      className={cn(
        "rounded-xl border bg-card p-4 shadow-sm",
        sub.locked && "border-red-300 dark:border-red-800",
        expiringSoon && "border-amber-300 dark:border-amber-800"
      )}
      aria-label="Trạng thái phí sàn"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Mức phí đang áp dụng</p>
          <p className="text-lg font-semibold">{sub.tier?.name ?? "—"}</p>
          {sub.tier?.scale && <p className="text-sm text-muted-foreground">Quy mô: {sub.tier.scale}</p>}
        </div>
        {sub.locked ? (
          <Badge variant="destructive">
            <Lock className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Đã khoá
          </Badge>
        ) : (
          <Badge variant={expiringSoon ? "warning" : "success"}>
            {expiringSoon ? "Sắp hết hạn" : "Đang hoạt động"}
          </Badge>
        )}
      </div>
      <div className="mt-4 flex items-center gap-2 text-sm">
        <CalendarClock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        {sub.locked ? (
          <span>
            Hết hạn ngày <strong>{formatVnDate(sub.paid_until)}</strong>. Tài khoản đang tạm khoá và học viên tạm thời
            không học được. Thanh toán bên dưới để mở lại ngay.
          </span>
        ) : (
          <span>
            Hạn đến <strong>{formatVnDate(sub.paid_until)}</strong> (còn {sub.days_left} ngày). Kỳ mặc định:{" "}
            {PLATFORM_FEE_PERIOD_LABELS[sub.period]}.
          </span>
        )}
      </div>
    </section>
  );
}

function PeriodOptions({
  sub,
  onPay,
  pendingPeriod,
}: {
  sub: PlatformSubscription;
  onPay: (period: PlatformFeePeriod) => void;
  pendingPeriod: PlatformFeePeriod | null;
}) {
  const options = sub.tier?.options ?? [];
  if (options.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Chọn kỳ thanh toán">
      <h2 className="text-base font-semibold">Gia hạn</h2>
      <p className="text-sm text-muted-foreground">
        Kỳ dài hơn rẻ hơn. Còn hạn thì thời gian mới được cộng tiếp sau hạn hiện tại; đã hết hạn thì tính từ lúc tiền vào.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((opt) => {
          const saving = toMoney(opt.saving);
          return (
            <div key={opt.period} className="flex flex-col rounded-xl border bg-card p-4 shadow-sm">
              <p className="text-sm text-muted-foreground">{PLATFORM_FEE_PERIOD_LABELS[opt.period]}</p>
              <p className="mt-1 text-xl font-bold">{formatCurrency(toMoney(opt.amount))}</p>
              <p className="text-xs text-muted-foreground">
                ~{formatCurrency(toMoney(opt.monthly_equivalent))} / tháng
              </p>
              {saving > 0 ? (
                <p className="mt-1 text-xs font-medium text-green-700 dark:text-green-400">
                  Tiết kiệm {formatCurrency(saving)}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Không giảm giá</p>
              )}
              <Button
                className="mt-4"
                size="sm"
                variant={opt.period === sub.period ? "default" : "outline"}
                isLoading={pendingPeriod === opt.period}
                disabled={pendingPeriod !== null}
                onClick={() => onPay(opt.period)}
              >
                Thanh toán {PLATFORM_FEE_PERIOD_LABELS[opt.period]}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** `onOpen` vắng mặt: chỉ xem lịch sử (vai có ORG_FINANCE_VIEW mà không được thanh toán), không có nút Thanh toán. */
function InvoiceList({ onOpen }: { onOpen?: (inv: PlatformFeeInvoice) => void }) {
  const [page, setPage] = useState(1);
  const query = useMyPlatformFeeInvoices(page);
  const items = query.data?.items ?? [];
  return (
    <section className="space-y-3" aria-label="Hoá đơn phí sàn">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Receipt className="h-4 w-4" aria-hidden="true" /> Hoá đơn
      </h2>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={query.data !== undefined}
        onRetry={() => query.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Chưa có hoá đơn"
        emptyDescription="Hoá đơn gia hạn được tạo khi bạn chọn kỳ thanh toán, hoặc tự động 30 ngày trước hạn."
      >
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((inv) => (
            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {inv.tier_name} · {PLATFORM_FEE_PERIOD_LABELS[inv.period]}
                </p>
                <p className="text-xs text-muted-foreground">
                  Tạo {formatVnDate(inv.created_at)} · Mã {inv.payment_code}
                  {inv.status === "PAID" && inv.period_end ? ` · Gia hạn tới ${formatVnDate(inv.period_end)}` : ""}
                  {inv.status === "PENDING" && inv.expires_at ? ` · Thanh toán trước ${formatVnDate(inv.expires_at)}` : ""}
                  {inv.status === "CANCELLED" && inv.cancel_reason ? ` · ${PLATFORM_INVOICE_CANCEL_LABELS[inv.cancel_reason]}` : ""}
                </p>
                {inv.review_pending && (
                  <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                    Đã nhận khoản chuyển theo mã này, quản trị viên đang đối soát (gia hạn hoặc hoàn tiền).
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold">{formatCurrency(toMoney(inv.amount))}</span>
                <Badge variant={INVOICE_STATUS[inv.status].variant}>{INVOICE_STATUS[inv.status].label}</Badge>
                {inv.status === "PENDING" && onOpen && (
                  <Button size="sm" onClick={() => onOpen(inv)}>
                    Thanh toán
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <PaginationControls page={page} totalCount={query.data?.total ?? 0} pageSize={10} onPageChange={setPage} />
      </QueryState>
    </section>
  );
}

/**
 * Trang "Phí sàn" dùng chung cho giảng viên (/teacher/platform-fee) và chủ trung tâm (/org/platform-fee): mức phí,
 * hạn, chọn kỳ (kèm số tiền tiết kiệm), hoá đơn và thanh toán chuyển khoản QR. Trang này vẫn dùng được khi tài khoản
 * đang bị khoá vì hết hạn (backend để nhóm /platform-fee ngoài khoá).
 */
export function PlatformFeePage() {
  const my = useMyPlatformFee();
  const { canPay, canViewInvoices, pending } = usePlatformFeeScope();
  const createInvoice = useCreatePlatformFeeInvoice();
  const [invoice, setInvoice] = useState<PlatformFeeInvoice | null>(null);
  const [pendingPeriod, setPendingPeriod] = useState<PlatformFeePeriod | null>(null);

  const onPay = (period: PlatformFeePeriod) => {
    setPendingPeriod(period);
    createInvoice.mutate(period, {
      onSuccess: (inv) => setInvoice(inv),
      onSettled: () => setPendingPeriod(null),
    });
  };

  const data = my.data;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Phí sàn"
        description="Phí duy trì tài khoản giảng dạy trên ForteX, đóng theo tháng, quý hoặc năm."
      />
      <QueryState
        isLoading={my.isLoading}
        isError={my.isError}
        error={my.error}
        hasData={data !== undefined}
        onRetry={() => my.refetch()}
      >
        {data && !data.enforced && (
          <div className="space-y-6">
            <section
              className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4 shadow-sm"
              aria-label="Trạng thái phí sàn"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3 text-sm">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" aria-hidden="true" />
                <p>
                  {data.owner_name ? <strong>{data.owner_name}</strong> : "Tài khoản này"} chưa được áp phí sàn theo kỳ, nên không phải
                  đóng phí và không bị khoá. Khi quản trị viên gán mức phí, bạn sẽ nhận thông báo và có ít nhất 30 ngày để thanh toán.
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">Chưa áp phí</Badge>
            </section>
            <AvailableTiersSection />
          </div>
        )}
        {data?.subscription && (
          <div className="space-y-6">
            <SubscriptionSummary sub={data.subscription} />
            {canPay ? (
              <PeriodOptions sub={data.subscription} onPay={onPay} pendingPeriod={pendingPeriod} />
            ) : pending ? null : (
              <p className="text-sm text-muted-foreground">
                Bạn chỉ xem được hạn phí sàn. Việc gia hạn do chủ trung tâm hoặc người có quyền quản lý phí sàn thực hiện.
              </p>
            )}
          </div>
        )}
        {data && (
          <div className="mt-6 space-y-6">
            <HowItWorksSection />
            {(canPay || canViewInvoices) && <InvoiceList onOpen={canPay ? setInvoice : undefined} />}
          </div>
        )}
      </QueryState>
      <PlatformFeePaymentDialog
        invoice={canPay ? invoice : null}
        open={canPay && invoice !== null}
        onOpenChange={(open) => !open && setInvoice(null)}
      />
    </div>
  );
}
