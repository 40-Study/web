"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { useWallet, useWalletTransactions } from "@/hooks/queries/use-wallet";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import type { WalletTransaction } from "@/services/wallet.service";

const PAGE_SIZE = 20;

function formatMoney(amount: number, currency?: string) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: currency || "VND", maximumFractionDigits: 0 }).format(Number(amount) || 0);
}

/** Nhãn trạng thái đơn (backend trả chữ thường hoặc hoa tuỳ nguồn); mã lạ hiện nguyên. */
const STATUS_LABEL: Record<string, string> = {
  pending: "Chờ thanh toán",
  completed: "Đã thanh toán",
  paid: "Đã thanh toán",
  failed: "Không thành công",
  cancelled: "Đã huỷ",
  refunded: "Đã hoàn tiền",
};

function statusLabel(status: string) {
  return STATUS_LABEL[status.toLowerCase()] ?? status;
}

/** `description` của backend là tiếng Anh ("Course purchase"…) nên dựng nhãn từ loại/trạng thái đơn. */
function txTitle(tx: WalletTransaction) {
  if (tx.type === "income") return "Hoàn tiền đơn hàng";
  const status = tx.status.toLowerCase();
  if (status === "cancelled") return "Đơn hàng đã huỷ";
  if (status === "pending") return "Đơn hàng chờ thanh toán";
  return "Mua khoá học";
}

function TransactionRow({ tx }: { tx: WalletTransaction }) {
  const isRefund = tx.type === "income";
  return (
    <li className="flex items-center justify-between gap-3 py-3" data-testid="wallet-tx">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground dark:text-gray-100">{txTitle(tx)}</p>
        <p className="text-xs text-muted-foreground dark:text-gray-400">
          {tx.order_number} · {formatVnDateTime(tx.paid_at ?? tx.created_at)} · {statusLabel(tx.status)}
        </p>
      </div>
      <p className={cn("shrink-0 text-sm font-semibold", isRefund ? "text-emerald-700 dark:text-emerald-400" : "text-foreground dark:text-gray-100")}>
        {isRefund ? "+" : "-"}
        {formatMoney(Math.abs(tx.amount), tx.currency)}
      </p>
    </li>
  );
}

/**
 * G18: ví chi tiêu của học viên — tổng đã chi và lịch sử thanh toán khoá học (GET /wallet/me, /wallet/transactions).
 * Khác ví xu (/coins): đây là tiền thật (VND) đã trả cho đơn hàng.
 */
export default function WalletPage() {
  const [page, setPage] = useState(1);
  const wallet = useWallet();
  const transactions = useWalletTransactions({ page, limit: PAGE_SIZE });
  const stale = staleQueries([wallet, transactions]);
  const totalPages = Math.max(1, transactions.data?.total_pages ?? 1);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground dark:text-gray-100">Ví chi tiêu</h1>
          <p className="mt-1 text-sm text-muted-foreground dark:text-gray-400">Tổng tiền đã chi và lịch sử thanh toán khoá học.</p>
        </div>
        <Link href="/coins" className="text-sm text-primary-600 hover:underline dark:text-primary-400">
          Ví xu →
        </Link>
      </header>

      {stale.isStale && <StaleDataNotice resourceLabel="ví chi tiêu" onRetry={stale.retry} />}

      <QueryState
        showStaleNotice={false}
        hasData={wallet.data !== undefined}
        isLoading={wallet.isLoading}
        isError={wallet.isError}
        error={wallet.error}
        onRetry={() => wallet.refetch()}
      >
        <section aria-label="Tổng quan ví" className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border p-4 dark:border-gray-700">
            <p className="text-sm text-muted-foreground dark:text-gray-400">Tổng đã chi</p>
            <p className="mt-1 text-2xl font-bold text-foreground dark:text-gray-100" data-testid="wallet-total">
              {formatMoney(wallet.data?.total_spent ?? 0, wallet.data?.currency)}
            </p>
          </div>
          <div className="rounded-xl border border-border p-4 dark:border-gray-700">
            <p className="text-sm text-muted-foreground dark:text-gray-400">Số đơn đã mua</p>
            <p className="mt-1 text-2xl font-bold text-foreground dark:text-gray-100">{wallet.data?.order_count ?? 0}</p>
          </div>
        </section>
      </QueryState>

      <h2 className="mb-2 mt-8 text-base font-semibold text-foreground dark:text-gray-100">Lịch sử thanh toán</h2>
      <QueryState
        showStaleNotice={false}
        hasData={transactions.data !== undefined}
        isLoading={transactions.isLoading}
        isError={transactions.isError}
        error={transactions.error}
        onRetry={() => transactions.refetch()}
      >
        {transactions.data?.transactions.length ? (
          <ul className="divide-y divide-gray-100 rounded-xl border border-border px-4 dark:divide-gray-800 dark:border-gray-700">
            {transactions.data.transactions.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-muted-foreground dark:border-gray-700 dark:text-gray-400">
            Bạn chưa có giao dịch nào.
          </p>
        )}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1 || transactions.isFetching} onClick={() => setPage((p) => p - 1)}>
              Trước
            </Button>
            <span className="text-muted-foreground dark:text-gray-400">
              Trang {page}/{totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || transactions.isFetching}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau
            </Button>
          </div>
        )}
      </QueryState>
    </div>
  );
}
