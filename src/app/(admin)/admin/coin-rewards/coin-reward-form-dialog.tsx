"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { voucherService } from "@/services/voucher.service";
import type { AdminCoinRewardRow } from "@/hooks/queries/use-admin-coin-rewards";
import {
  emptyCoinRewardForm,
  formFromReward,
  validateCoinRewardForm,
  type CoinRewardFormValues,
} from "./coin-reward-form-model";

/** Danh sách voucher để chọn khi tạo (GET /vouchers của admin, 100 mã mới nhất). */
function useVoucherOptions(enabled: boolean) {
  return useQuery({
    queryKey: ["admin-coin-rewards", "voucher-options"],
    queryFn: () => voucherService.getAllVouchers({ limit: 100 }),
    enabled,
  });
}

/** Hộp thoại tạo/sửa phần thưởng. `editing` null = tạo mới (chọn voucher; voucher không đổi được sau khi tạo). */
export function CoinRewardFormDialog({
  open,
  editing,
  submitting,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: AdminCoinRewardRow | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: CoinRewardFormValues) => void;
}) {
  const creating = editing === null;
  const [values, setValues] = useState<CoinRewardFormValues>(emptyCoinRewardForm);
  const [error, setError] = useState<string | null>(null);
  const vouchers = useVoucherOptions(open && creating);

  useEffect(() => {
    if (!open) return;
    setValues(editing ? formFromReward(editing) : emptyCoinRewardForm());
    setError(null);
  }, [open, editing]);

  const set = <K extends keyof CoinRewardFormValues>(key: K, value: CoinRewardFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  function submit() {
    const problem = validateCoinRewardForm(values, creating);
    setError(problem);
    if (!problem) onSubmit(values);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !submitting && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{creating ? "Thêm phần thưởng" : "Sửa phần thưởng"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {creating ? (
            <div className="space-y-1.5">
              <Label htmlFor="reward-voucher">Voucher cấp khi đổi</Label>
              <select
                id="reward-voucher"
                value={values.voucher_id}
                onChange={(e) => set("voucher_id", e.target.value)}
                className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
              >
                <option value="">{vouchers.isLoading ? "Đang tải voucher…" : "Chọn voucher"}</option>
                {vouchers.data?.vouchers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} · {v.name}
                    {v.is_active ? "" : " (đang tắt)"}
                  </option>
                ))}
              </select>
              {vouchers.isError && <p className="text-xs text-red-600 dark:text-red-400">Không tải được danh sách voucher.</p>}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Voucher gắn với phần thưởng không đổi được; muốn đổi voucher hãy tạo phần thưởng mới.</p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="reward-title">Tên phần thưởng</Label>
            <Input id="reward-title" value={values.title} maxLength={255} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reward-description">Mô tả (tuỳ chọn)</Label>
            <Textarea
              id="reward-description"
              rows={2}
              maxLength={2000}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="reward-cost">Giá (xu)</Label>
              <Input id="reward-cost" type="number" min={1} step={1} value={values.coin_cost} onChange={(e) => set("coin_cost", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reward-stock">Kho</Label>
              <Input
                id="reward-stock"
                type="number"
                min={0}
                step={1}
                placeholder="Không giới hạn"
                value={values.stock}
                onChange={(e) => set("stock", e.target.value)}
              />
            </div>
          </div>
          {!creating && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={values.is_active} onChange={(e) => set("is_active", e.target.checked)} />
              Đang bật (học viên thấy và đổi được)
            </label>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={submitting}>
              Huỷ
            </Button>
            <Button onClick={submit} disabled={submitting}>
              {submitting ? "Đang lưu…" : creating ? "Tạo" : "Lưu"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
