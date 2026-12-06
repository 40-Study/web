"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminPlatformFeeTiers, useDeleteAdminPlatformFeeTier } from "@/hooks/queries/use-platform-fee";
import { formatCurrency } from "@/lib/utils";
import { PLATFORM_FEE_TARGET_LABELS, toMoney, type PlatformFeeTier } from "@/services/platform-fee.service";
import { TierFormDialog } from "./tier-form-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function TiersSection() {
  const tiers = useAdminPlatformFeeTiers();
  const remove = useDeleteAdminPlatformFeeTier();
  const [editing, setEditing] = useState<PlatformFeeTier | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<PlatformFeeTier | null>(null);
  const items = tiers.data ?? [];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Mức phí theo đối tượng và quy mô. Kỳ dài hơn phải rẻ hơn (quý &lt; 3 tháng, năm &lt; 4 quý).
        </p>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm mức phí
        </Button>
      </div>
      <QueryState
        isLoading={tiers.isLoading}
        isError={tiers.isError}
        error={tiers.error}
        hasData={tiers.data !== undefined}
        onRetry={() => tiers.refetch()}
        isEmpty={items.length === 0}
        emptyTitle="Chưa có mức phí"
        emptyDescription="Thêm mức phí trước, rồi gán cho giảng viên hoặc trung tâm ở tab Đối tác."
        loadingFallback={<TableSkeleton rows={4} columns={5} />}
      >
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table className="w-full min-w-[720px] text-sm">
            <TableHeader className="bg-muted/50 text-left text-xs text-muted-foreground">
              <TableRow className="border-0">
                <TableHead className="p-3">Mức phí</TableHead>
                <TableHead className="p-3">Đối tượng</TableHead>
                <TableHead className="p-3 text-right">1 tháng</TableHead>
                <TableHead className="p-3 text-right">3 tháng</TableHead>
                <TableHead className="p-3 text-right">12 tháng</TableHead>
                <TableHead className="p-3 text-right">Đang gán</TableHead>
                <TableHead className="p-3" />
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y">
              {items.map((t) => (
                <TableRow key={t.id} className="border-0">
                  <TableCell className="p-3">
                    <p className="font-medium">
                      {t.name} {!t.is_active && <Badge variant="outline">Đã tắt</Badge>}
                    </p>
                    <p className="text-xs text-muted-foreground">{t.scale}</p>
                  </TableCell>
                  <TableCell className="p-3">{PLATFORM_FEE_TARGET_LABELS[t.target]}</TableCell>
                  <TableCell className="p-3 text-right">{formatCurrency(toMoney(t.monthly_price))}</TableCell>
                  <TableCell className="p-3 text-right">{formatCurrency(toMoney(t.quarterly_price))}</TableCell>
                  <TableCell className="p-3 text-right">{formatCurrency(toMoney(t.yearly_price))}</TableCell>
                  <TableCell className="p-3 text-right">{t.subscription_count ?? 0}</TableCell>
                  <TableCell className="p-3">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Sửa ${t.name}`}
                        onClick={() => {
                          setEditing(t);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="destructiveGhost"
                        aria-label={`Xoá ${t.name}`}
                        disabled={(t.subscription_count ?? 0) > 0}
                        title={(t.subscription_count ?? 0) > 0 ? "Mức đang được gán, không xoá được" : undefined}
                        onClick={() => setDeleting(t)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </QueryState>
      <TierFormDialog open={formOpen} tier={editing} onOpenChange={setFormOpen} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}
        title={`Xoá mức phí "${deleting?.name ?? ""}"?`}
        description="Mức phí không còn ai dùng. Hoá đơn cũ vẫn giữ tên và giá đã chốt."
        confirmLabel="Xoá mức phí"
        destructive
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSettled: () => setDeleting(null) })}
      />
    </section>
  );
}
