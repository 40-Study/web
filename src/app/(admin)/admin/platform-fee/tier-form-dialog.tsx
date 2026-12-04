"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSaveAdminPlatformFeeTier } from "@/hooks/queries/use-platform-fee";
import { formatCurrency } from "@/lib/utils";
import {
  PLATFORM_FEE_TARGET_LABELS,
  toMoney,
  type PlatformFeeTarget,
  type PlatformFeeTier,
  type PlatformFeeTierInput,
} from "@/services/platform-fee.service";
import { OptionSelect } from "@/components/admin/option-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";


const TARGET_OPTIONS = (Object.keys(PLATFORM_FEE_TARGET_LABELS) as PlatformFeeTarget[]).map((t) => ({
  value: t,
  label: PLATFORM_FEE_TARGET_LABELS[t],
}));

interface Draft {
  target: PlatformFeeTarget;
  name: string;
  scale: string;
  description: string;
  monthly: string;
  quarterly: string;
  yearly: string;
  active: boolean;
}

function draftFrom(tier: PlatformFeeTier | null): Draft {
  return {
    target: tier?.target ?? "TEACHER",
    name: tier?.name ?? "",
    scale: tier?.scale ?? "",
    description: tier?.description ?? "",
    monthly: tier ? String(toMoney(tier.monthly_price)) : "",
    quarterly: tier ? String(toMoney(tier.quarterly_price)) : "",
    yearly: tier ? String(toMoney(tier.yearly_price)) : "",
    active: tier?.is_active ?? true,
  };
}

/**
 * Kiểm giá phía client đúng luật backend (validatePlatformFeePrices): > 0, tối đa 2 số lẻ, quý rẻ hơn 3 tháng lẻ và
 * năm rẻ hơn 4 quý. Trả lỗi theo từng ô, hoặc input hợp lệ.
 */
export function validateTierDraft(d: Draft): { errors: Partial<Record<keyof Draft, string>> } | { input: PlatformFeeTierInput } {
  const errors: Partial<Record<keyof Draft, string>> = {};
  if (!d.name.trim()) errors.name = "Nhập tên mức phí";
  if (!d.scale.trim()) errors.scale = "Nhập quy mô (vd: tối đa 50 học viên)";
  const parse = (raw: string, key: "monthly" | "quarterly" | "yearly") => {
    const text = raw.trim();
    const n = Number(text);
    if (!text || !/^\d+(\.\d{1,2})?$/.test(text) || !(n > 0)) {
      errors[key] = "Giá phải là số dương, tối đa 2 chữ số thập phân";
      return 0;
    }
    return n;
  };
  const m = parse(d.monthly, "monthly");
  const q = parse(d.quarterly, "quarterly");
  const y = parse(d.yearly, "yearly");
  if (m && q && q >= m * 3) errors.quarterly = `Giá quý phải rẻ hơn 3 tháng lẻ (${formatCurrency(m * 3)})`;
  if (q && y && y >= q * 4) errors.yearly = `Giá năm phải rẻ hơn 4 quý (${formatCurrency(q * 4)})`;
  if (Object.keys(errors).length > 0) return { errors };
  return {
    input: {
      target: d.target,
      name: d.name.trim(),
      scale: d.scale.trim(),
      description: d.description.trim() || undefined,
      monthly_price: m,
      quarterly_price: q,
      yearly_price: y,
      is_active: d.active,
    },
  };
}

export function TierFormDialog({
  open,
  tier,
  onOpenChange,
}: {
  open: boolean;
  tier: PlatformFeeTier | null;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveAdminPlatformFeeTier();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(tier));
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});

  useEffect(() => {
    if (open) {
      setDraft(draftFrom(tier));
      setErrors({});
    }
  }, [open, tier]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const onSubmit = () => {
    const result = validateTierDraft(draft);
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }
    save.mutate({ id: tier?.id, input: result.input }, { onSuccess: () => onOpenChange(false) });
  };

  const inUse = (tier?.subscription_count ?? 0) > 0;
  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogTitle>{tier ? "Sửa mức phí" : "Thêm mức phí"}</DialogTitle>
        <DialogDescription>
          Đổi giá thì các hoá đơn đang chờ của mức này bị huỷ; đối tác tạo hoá đơn mới theo giá mới.
        </DialogDescription>
        <div className="space-y-3">
          <Label className="block text-sm font-medium leading-normal">
            Đối tượng
            <OptionSelect
              className="mt-1"
              value={draft.target}
              disabled={inUse}
              onValueChange={(next) => set("target", next as PlatformFeeTarget)}
              options={TARGET_OPTIONS}
            />
            {inUse && <span className="mt-1 block text-xs text-muted-foreground">Mức đang được gán nên không đổi đối tượng.</span>}
          </Label>
          <Input label="Tên mức phí" value={draft.name} error={errors.name} onChange={(e) => set("name", e.target.value)} />
          <Input label="Quy mô" value={draft.scale} error={errors.scale} onChange={(e) => set("scale", e.target.value)} />
          <Input label="Mô tả (tuỳ chọn)" value={draft.description} onChange={(e) => set("description", e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Giá 1 tháng (đ)" inputMode="decimal" value={draft.monthly} error={errors.monthly} onChange={(e) => set("monthly", e.target.value)} />
            <Input label="Giá 3 tháng (đ)" inputMode="decimal" value={draft.quarterly} error={errors.quarterly} onChange={(e) => set("quarterly", e.target.value)} />
            <Input label="Giá 12 tháng (đ)" inputMode="decimal" value={draft.yearly} error={errors.yearly} onChange={(e) => set("yearly", e.target.value)} />
          </div>
          <Label className="flex items-center gap-2 text-sm leading-normal font-normal">
            <Checkbox checked={draft.active} onCheckedChange={(checked) => set("active", checked === true)} />
            Đang dùng (mức tắt không gán thêm được)
          </Label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Huỷ
          </Button>
          <Button onClick={onSubmit} isLoading={save.isPending}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
