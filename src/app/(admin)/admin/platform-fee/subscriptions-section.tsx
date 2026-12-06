"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PaginationControls } from "@/components/common/pagination-controls";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminPlatformSubscriptions, useAdminUnassignPlatformFee } from "@/hooks/queries/use-platform-fee";
import { formatVnDate } from "@/lib/vn-datetime";
import {
  PLATFORM_FEE_PERIOD_LABELS,
  PLATFORM_FEE_TARGET_LABELS,
  type PlatformFeeTarget,
  type PlatformSubscription,
  type SubscriptionState,
} from "@/services/platform-fee.service";
import { AssignDialog } from "./assign-dialog";
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const OWNER_TYPE_FILTERS = [
  { value: "", label: "Mọi đối tượng" },
  { value: "TEACHER", label: "Giảng viên" },
  { value: "ORG", label: "Trung tâm" },
];

const STATE_FILTERS: { value: SubscriptionState; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "expiring", label: "Sắp hết hạn (30 ngày)" },
  { value: "expired", label: "Đã hết hạn" },
  { value: "active", label: "Còn hạn" },
];

function StatusBadge({ sub }: { sub: PlatformSubscription }) {
  if (sub.locked) return <Badge variant="destructive">Hết hạn · đã khoá</Badge>;
  if (sub.days_left <= 30) return <Badge variant="warning">Còn {sub.days_left} ngày</Badge>;
  return <Badge variant="success">Còn hạn</Badge>;
}

export function SubscriptionsSection() {
  const [state, setState] = useState<SubscriptionState>("");
  const [ownerType, setOwnerType] = useState<PlatformFeeTarget | "">("");
  const [page, setPage] = useState(1);
  const [assignOpen, setAssignOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformSubscription | null>(null);
  const [removing, setRemoving] = useState<PlatformSubscription | null>(null);
  const subs = useAdminPlatformSubscriptions({ owner_type: ownerType, state, page });
  const unassign = useAdminUnassignPlatformFee();
  const items = subs.data?.items ?? [];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <OptionSelect
          aria-label="Lọc theo hạn"
          className="sm:w-56"
          value={state}
          onValueChange={(next) => {
            setState(next as SubscriptionState);
            setPage(1);
          }}
          options={STATE_FILTERS}
        />
        <OptionSelect
          aria-label="Lọc theo đối tượng"
          className="sm:w-44"
          value={ownerType}
          onValueChange={(next) => {
            setOwnerType(next as PlatformFeeTarget | "");
            setPage(1);
          }}
          options={OWNER_TYPE_FILTERS}
        />
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            setEditing(null);
            setAssignOpen(true);
          }}
        >
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Gán mức phí
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Giảng viên / trung tâm chưa có trong danh sách chưa bị áp phí sàn (không bị khoá).
      </p>
      <RefetchIndicator active={subs.isPlaceholderData} />
      <QueryState
        isLoading={subs.isLoading}
        isError={subs.isError}
        error={subs.error}
        hasData={subs.data !== undefined}
        onRetry={() => subs.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Không có đối tác nào"
        emptyDescription="Chưa có đối tác khớp bộ lọc."
        loadingFallback={<TableSkeleton rows={6} columns={6} />}
      >
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table className="w-full min-w-[760px] text-sm">
            <TableHeader className="bg-muted/50 text-left text-xs text-muted-foreground">
              <TableRow className="border-0">
                <TableHead className="p-3">Đối tác</TableHead>
                <TableHead className="p-3">Mức phí</TableHead>
                <TableHead className="p-3">Kỳ</TableHead>
                <TableHead className="p-3">Hạn</TableHead>
                <TableHead className="p-3">Trạng thái</TableHead>
                <TableHead className="p-3 text-right">Hoá đơn chờ</TableHead>
                <TableHead className="p-3" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y">
              {items.map((s) => (
                <TableRow key={s.id} className="border-0">
                  <TableCell className="p-3">
                    <p className="font-medium">{s.owner_name || s.owner_id}</p>
                    <p className="text-xs text-muted-foreground">{PLATFORM_FEE_TARGET_LABELS[s.owner_type]}</p>
                  </TableCell>
                  <TableCell className="p-3">{s.tier?.name ?? "—"}</TableCell>
                  <TableCell className="p-3">{PLATFORM_FEE_PERIOD_LABELS[s.period]}</TableCell>
                  <TableCell className="p-3">{formatVnDate(s.paid_until)}</TableCell>
                  <TableCell className="p-3">
                    <StatusBadge sub={s} />
                  </TableCell>
                  <TableCell className="p-3 text-right">{s.pending_invoices ?? 0}</TableCell>
                  <TableCell className="p-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(s);
                          setAssignOpen(true);
                        }}
                      >
                        Đổi mức / hạn
                      </Button>
                      <Button size="sm" variant="destructiveGhost" onClick={() => setRemoving(s)}>
                        Bỏ áp phí
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <PaginationControls page={page} totalCount={subs.data?.total ?? 0} pageSize={20} onPageChange={setPage} />
      </QueryState>
      <AssignDialog open={assignOpen} existing={editing} onOpenChange={setAssignOpen} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && !unassign.isPending && setRemoving(null)}
        title={`Bỏ áp phí sàn cho "${removing?.owner_name ?? ""}"?`}
        description="Đối tác không còn bị tính phí sàn theo kỳ và được mở khoá ngay. Hoá đơn chờ bị huỷ."
        confirmLabel="Bỏ áp phí"
        destructive
        pending={unassign.isPending}
        onConfirm={() => removing && unassign.mutate(removing.id, { onSettled: () => setRemoving(null) })}
      />
    </section>
  );
}
