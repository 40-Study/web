"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import {
  useAdminCoinRewards,
  useCreateCoinReward,
  useDeleteCoinReward,
  useUpdateCoinReward,
  type AdminCoinRewardRow,
} from "@/hooks/queries/use-admin-coin-rewards";
import { CoinRewardFormDialog } from "./coin-reward-form-dialog";
import { toCreateInput, toUpdateInput, type CoinRewardFormValues } from "./coin-reward-form-model";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const formatNumber = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

function ActiveBadge({ active }: { active: boolean | null }) {
  const label = active === null ? "Không rõ" : active ? "Đang bật" : "Đang tắt";
  return (
    <Badge variant={active === true ? "success" : active === false ? "outline" : "warning"}>{label}</Badge>
  );
}

/**
 * Quản trị phần thưởng đổi xu (C3: GET/POST/PATCH/DELETE /api/admin/coin-rewards, quyền SYSTEM_SETTINGS_MANAGE).
 * Học viên đổi xu lấy voucher ở /coins tab "Đổi quà".
 */
export default function AdminCoinRewardsPage() {
  const rewards = useAdminCoinRewards();
  const create = useCreateCoinReward();
  const update = useUpdateCoinReward();
  const remove = useDeleteCoinReward();
  const [form, setForm] = useState<{ open: boolean; editing: AdminCoinRewardRow | null }>({ open: false, editing: null });
  const [deleting, setDeleting] = useState<AdminCoinRewardRow | null>(null);

  const closeForm = () => setForm({ open: false, editing: null });

  async function submit(values: CoinRewardFormValues) {
    try {
      if (form.editing) {
        const input = toUpdateInput(values, form.editing);
        if (Object.keys(input).length > 0) await update.mutateAsync({ id: form.editing.id, input });
      } else {
        await create.mutateAsync(toCreateInput(values));
      }
      closeForm();
    } catch {
      /* Toast lỗi do mutation hiển thị; giữ hộp thoại để sửa. */
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
    } catch {
      /* Toast lỗi do mutation hiển thị. */
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Học viên dùng xu đổi các phần thưởng này để nhận voucher vào ví.</p>
        <Button onClick={() => setForm({ open: true, editing: null })}>
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Thêm phần thưởng
        </Button>
      </div>

      <QueryState
        hasData={rewards.data !== undefined}
        isLoading={rewards.isLoading}
        isError={rewards.isError}
        error={rewards.error}
        onRetry={() => rewards.refetch()}
        loadingFallback={<TableSkeleton rows={5} columns={5} />}
      >
        {rewards.data?.length ? (
          <div className="overflow-x-auto rounded-xl border border-border dark:border-gray-700">
            <Table className="w-full min-w-[640px] text-sm">
              <TableHeader className="bg-muted/50 text-left text-xs uppercase text-muted-foreground dark:bg-gray-800/60 dark:text-gray-400">
                <TableRow className="border-0">
                  <TableHead className="px-4 py-3 font-medium">Phần thưởng</TableHead>
                  <TableHead className="px-4 py-3 font-medium">Giá</TableHead>
                  <TableHead className="px-4 py-3 font-medium">Kho</TableHead>
                  <TableHead className="px-4 py-3 font-medium">Trạng thái</TableHead>
                  <TableHead className="px-4 py-3" />
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                {rewards.data.map((r) => (
                  <TableRow key={r.id} data-testid="coin-reward-row" className="border-0">
                    <TableCell className="px-4 py-3">
                      <p className="font-medium text-foreground dark:text-gray-100">{r.title}</p>
                      {r.description && <p className="line-clamp-1 text-xs text-muted-foreground dark:text-gray-400">{r.description}</p>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-3 text-foreground/85 dark:text-gray-300">{formatNumber(r.coin_cost)} xu</TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-3 text-foreground/85 dark:text-gray-300">
                      {r.stock === null ? "Không giới hạn" : formatNumber(r.stock)}
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <ActiveBadge active={r.is_active} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => setForm({ open: true, editing: r })} aria-label={`Sửa ${r.title}`}>
                        Sửa
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-2 text-red-600 hover:text-red-700 dark:text-red-400"
                        onClick={() => setDeleting(r)}
                        aria-label={`Xoá ${r.title}`}
                      >
                        Xoá
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-muted-foreground dark:border-gray-700 dark:text-gray-400">
            Chưa có phần thưởng nào. Bấm &quot;Thêm phần thưởng&quot; để tạo.
          </p>
        )}
      </QueryState>

      <CoinRewardFormDialog
        open={form.open}
        editing={form.editing}
        submitting={create.isPending || update.isPending}
        onClose={closeForm}
        onSubmit={(values) => void submit(values)}
      />

      <Dialog open={!!deleting} onOpenChange={(o) => !o && !remove.isPending && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xoá phần thưởng?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            &quot;{deleting?.title}&quot; sẽ biến mất khỏi cửa hàng đổi quà. Voucher học viên đã đổi trước đó vẫn giữ nguyên.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={remove.isPending}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={() => void confirmDelete()} disabled={remove.isPending}>
              {remove.isPending ? "Đang xoá…" : "Xoá"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
