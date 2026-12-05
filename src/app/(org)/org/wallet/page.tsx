"use client";

import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
import { OrgPageGate } from "@/components/org/org-page-gate";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrgWallet, useOrgWalletTransactions } from "@/hooks/queries/use-org-wallet";
import { useOrgPageAccess } from "@/hooks/queries/use-org-permissions";
import type { OrgPermission } from "@/lib/org-permissions";
import { formatCurrency } from "@/lib/utils";
import { formatVnDateTime } from "@/lib/vn-datetime";
import type { OrgWalletTransaction } from "@/services/org-wallet.service";

/** Cùng quyền với GET /organizations/:id/wallet (backend: ORG_FINANCE_VIEW). */
const READ_PERMS: readonly OrgPermission[] = ["ORG_FINANCE_VIEW"];
const PAGE_SIZE = 20;

const money = (value: string) => formatCurrency(Number(value) || 0);

/**
 * Ví doanh thu của tổ chức đang chọn (ORG-3.1). Doanh thu bán khoá học của tổ chức vào đây (sau phí sàn), không vào ví
 * giảng viên; đơn hoàn tiền hiện thành dòng âm. Chỉ đọc: chưa có rút tiền hay chia doanh thu cho giảng viên.
 */
export default function OrgWalletPage() {
  const { access, role, perms } = useOrgPageAccess(READ_PERMS);
  return (
    <OrgPageGate
      access={access}
      orgId={role.orgId}
      onRetry={perms.refetch}
      noOrgTitle="Hãy chọn tổ chức để xem ví"
      deniedTitle="Bạn không có quyền xem ví tổ chức"
      deniedDescription="Trang này cần quyền xem tài chính trong tổ chức đang chọn."
    >
      {/* Đổi tổ chức thì dựng lại từ đầu: số trang đang xem thuộc tổ chức cũ. */}
      <WalletView key={role.orgId} orgId={role.orgId} />
    </OrgPageGate>
  );
}

function WalletView({ orgId }: { orgId: string }) {
  const [page, setPage] = useState(1);
  const wallet = useOrgWallet(orgId);
  const txs = useOrgWalletTransactions(orgId, page, PAGE_SIZE);
  const list = txs.data?.transactions ?? [];

  return (
    <div>
      <PageHeader
        headingLevel="h2"
        title="Ví tổ chức"
        description="Doanh thu bán khoá học của tổ chức sau phí sàn. Đơn hoàn tiền được trừ lại."
      />
      <QueryState isLoading={wallet.isLoading} isError={wallet.isError} error={wallet.error} hasData={!!wallet.data} onRetry={wallet.refetch}>
        {wallet.data && (
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <SummaryCard label="Số dư" value={money(wallet.data.balance)} strong />
            <SummaryCard label="Tổng doanh thu bán" value={money(wallet.data.total_sales)} />
            <SummaryCard label="Đã hoàn tiền" value={money(wallet.data.total_refunded)} />
          </div>
        )}
      </QueryState>

      <h3 className="mb-3 text-base font-semibold text-foreground">Lịch sử giao dịch</h3>
      <QueryState
        isLoading={txs.isLoading}
        isError={txs.isError}
        error={txs.error}
        hasData={!!txs.data}
        isEmpty={!!txs.data && list.length === 0}
        emptyTitle="Chưa có giao dịch"
        emptyDescription="Khi khoá học của tổ chức được bán, doanh thu sẽ hiện ở đây."
        onRetry={txs.refetch}
      >
        <div className="overflow-x-auto rounded-lg border">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow>
                <TableHead>Thời gian</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Mã đơn</TableHead>
                <TableHead>Khoá học</TableHead>
                <TableHead className="text-right">Giá</TableHead>
                <TableHead className="text-right">Phí sàn</TableHead>
                <TableHead className="text-right">Tổ chức nhận</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
            </TableBody>
          </Table>
        </div>
        <PaginationControls page={page} totalCount={txs.data?.total_count ?? 0} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </QueryState>
    </div>
  );
}

function SummaryCard({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={strong ? "mt-1 text-2xl font-bold text-foreground" : "mt-1 text-xl font-semibold text-foreground"}>{value}</p>
      </CardContent>
    </Card>
  );
}

function TransactionRow({ tx }: { tx: OrgWalletTransaction }) {
  const refund = tx.entry_type === "refund";
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatVnDateTime(tx.occurred_at)}</TableCell>
      <TableCell>
        <Badge variant={refund ? "destructive" : "success"}>{refund ? "Hoàn tiền" : "Bán khoá học"}</Badge>
      </TableCell>
      <TableCell className="text-sm font-medium">{tx.order_number}</TableCell>
      <TableCell className="text-sm">{tx.course_name}</TableCell>
      <TableCell className="text-right text-sm">{money(tx.gross_amount)}</TableCell>
      <TableCell className="text-right text-sm text-muted-foreground">{money(tx.platform_fee)}</TableCell>
      <TableCell className={refund ? "text-right text-sm font-semibold text-destructive" : "text-right text-sm font-semibold"}>
        {money(tx.amount)}
      </TableCell>
    </TableRow>
  );
}
