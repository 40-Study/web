"use client";

/**
 * Sửa cơ cấu giải (khoảng hạng → chứng nhận / voucher).
 * `allowVoucher=false` (form giảng viên): KHÔNG render ô voucher — giảng viên không được gắn voucher
 * (contract §7, backend 403 CONTEST_VOUCHER_ADMIN_ONLY). Chỉ trang admin truyền `voucherOptions`.
 */

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CONTEST_MAX_PRIZES, type PrizeDraft } from "@/lib/contest-manage/form";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/admin/option-select";
import { Label } from "@/components/ui/label";

export interface VoucherOption {
  id: string;
  label: string;
  /** Hiện nhưng không chọn được (vd voucher hết hạn trước khi cuộc thi kết thúc — QA-C-22). */
  disabled?: boolean;
}

interface PrizeEditorProps {
  value: PrizeDraft[];
  onChange: (next: PrizeDraft[]) => void;
  allowVoucher: boolean;
  voucherOptions?: VoucherOption[];
  error?: string;
  disabled?: boolean;
}

const FIELD = "h-9 px-2 text-sm";

export function PrizeEditor({
  value,
  onChange,
  allowVoucher,
  voucherOptions = [],
  error,
  disabled,
}: PrizeEditorProps) {
  const update = (index: number, patch: Partial<PrizeDraft>) =>
    onChange(value.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const addPrize = () => {
    // Gợi ý hạng kế tiếp sau giải cuối để giảm lỗi chồng khoảng.
    const last = value[value.length - 1];
    const next = last && /^\d+$/.test(last.rank_to) ? Number(last.rank_to) + 1 : 1;
    onChange([
      ...value,
      { rank_from: String(next), rank_to: String(next), grant_certificate: true, voucher_id: null },
    ]);
  };

  return (
    <div className="space-y-3" data-testid="prize-editor">
      {value.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Chưa có giải nào. Cuộc thi vẫn xếp hạng, chỉ không trao thưởng theo hạng.
        </p>
      )}
      {value.map((prize, index) => (
        <div
          key={index}
          data-testid={`prize-row-${index}`}
          className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[repeat(2,minmax(0,6rem))_1fr_auto] sm:items-end"
        >
          <Label className="text-xs text-muted-foreground leading-normal font-normal">
            Từ hạng
            <Input
              type="number"
              min={1}
              max={100}
              inputMode="numeric"
              value={prize.rank_from}
              disabled={disabled}
              onChange={(e) => update(index, { rank_from: e.target.value })}
              className={FIELD}
              aria-label={`Giải ${index + 1} từ hạng`}
            />
          </Label>
          <Label className="text-xs text-muted-foreground leading-normal font-normal">
            Đến hạng
            <Input
              type="number"
              min={1}
              max={100}
              inputMode="numeric"
              value={prize.rank_to}
              disabled={disabled}
              onChange={(e) => update(index, { rank_to: e.target.value })}
              className={FIELD}
              aria-label={`Giải ${index + 1} đến hạng`}
            />
          </Label>
          <div className="flex min-w-0 flex-col gap-2">
            <Label className="flex items-center gap-2 text-sm leading-normal font-normal">
              <Checkbox
                checked={prize.grant_certificate}
                disabled={disabled}
                onCheckedChange={(checked) => update(index, { grant_certificate: checked === true })}
              />
              Trao chứng nhận
            </Label>
            {!allowVoucher && prize.voucher_id && (
              // Voucher admin gắn trước khi từ chối: giảng viên chỉ xem được và gỡ, không chọn lại (m5).
              <div
                className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                data-testid={`prize-admin-voucher-${index}`}
              >
                <span className="min-w-0 break-words">Voucher do quản trị viên gắn: {prize.voucher_label ?? "không rõ tên"}</span>
                <Button
                  type="button"
                  variant="link"
                  disabled={disabled}
                  className="h-auto p-0 text-xs font-medium text-amber-800 underline dark:text-amber-200"
                  onClick={() => update(index, { voucher_id: null, voucher_label: undefined })}
                  data-testid={`prize-remove-voucher-${index}`}
                >
                  Gỡ voucher
                </Button>
              </div>
            )}
            {allowVoucher && (
              <OptionSelect
                value={prize.voucher_id ?? ""}
                disabled={disabled}
                onValueChange={(next) => update(index, { voucher_id: next || null })}
                className={FIELD}
                aria-label={`Giải ${index + 1} voucher`}
                data-testid={`prize-voucher-${index}`}
                options={[
                  { value: "", label: "Không tặng voucher" },
                  ...voucherOptions.map((v) => ({ value: v.id, label: v.label, disabled: v.disabled })),
                ]}
              />
            )}
          </div>
          <Button
            type="button"
            variant="destructiveGhost"
            size="icon"
            disabled={disabled}
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            aria-label={`Xoá giải ${index + 1}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400" data-testid="prize-error">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={addPrize}
        disabled={disabled || value.length >= CONTEST_MAX_PRIZES}
      >
        <Plus className="mr-1 h-4 w-4" />
        Thêm giải
      </Button>
    </div>
  );
}
