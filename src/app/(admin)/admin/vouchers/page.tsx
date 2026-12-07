"use client";

import { useState, type ComponentProps } from "react";
import { AlertTriangle, Ticket } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { OptionSelect } from "@/components/admin/option-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { useAdminVouchers, useCreateVoucher, useUpdateVoucher } from "@/hooks/queries/use-voucher";
import { formatVoucherDiscountLabel, type Voucher } from "@/services/voucher.service";
import {
  FIRST_ORDER_ONLY_BADGE_LABEL,
  FIRST_ORDER_ONLY_LABEL,
  HOLDERS_ONLY_ENABLE_NOTE,
  HOLDERS_ONLY_HINT,
  HOLDERS_ONLY_LABEL,
  buildCreateVoucherPayload,
  buildUpdateVoucherPayload,
  emptyVoucherForm,
  VOUCHER_RUN_STATE_LABEL,
  voucherRunState,
  voucherToForm,
  voucherValidityText,
  type VoucherFormState,
  type VoucherRunState,
} from "./voucher-form-model";
import { Label } from "@/components/ui/label";

type BadgeVariant = NonNullable<ComponentProps<typeof Badge>["variant"]>;

const RUN_STATE_VARIANT: Record<VoucherRunState, BadgeVariant> = {
  running: "success",
  scheduled: "default",
  expired: "destructive",
  exhausted: "warning",
  disabled: "outline",
};

function VoucherRunBadge({ state }: { state: VoucherRunState }) {
  return (
    <Badge variant={RUN_STATE_VARIANT[state]} className="whitespace-nowrap">
      {VOUCHER_RUN_STATE_LABEL[state]}
    </Badge>
  );
}

// Quản lý voucher (L1): backend đã có POST/PUT/GET /vouchers (quyền SYSTEM_SETTINGS_MANAGE) nhưng
// web chưa có trang nào để admin dùng. Trang này tạo/sửa voucher, gồm công tắc "Dành riêng"
// (holders_only). Mã, loại giảm và cách giảm không đổi được sau khi tạo (backend không cho sửa).

const DISCOUNT_UNIT_OPTIONS = [
  { value: "MONEY", label: "Tiền (VNĐ)" },
  { value: "POINT", label: "Điểm" },
];
const DISCOUNT_METHOD_OPTIONS = [
  { value: "FIXED", label: "Số cố định" },
  { value: "PERCENT", label: "Phần trăm" },
];

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <Label className="block space-y-1 text-sm leading-normal font-normal">
      <span className="font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground dark:text-gray-400">{hint}</span>}
    </Label>
  );
}

export default function AdminVouchersPage() {
  // L6 mục 8: phân trang thật (trước đây chỉ tải 100 voucher đầu).
  const [page, setPage] = useState(1);
  const { data: pageData, isLoading, isError, refetch } = useAdminVouchers(page);
  const data = pageData?.vouchers ?? [];
  const totalPages = pageData?.totalPages ?? 1;
  const createVoucher = useCreateVoucher();
  const updateVoucher = useUpdateVoucher();

  const [form, setForm] = useState<VoucherFormState>(emptyVoucherForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof VoucherFormState>(key: K, value: VoucherFormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const reset = () => {
    setForm(emptyVoucherForm);
    setEditingId(null);
    setError(null);
  };

  const startEdit = (v: Voucher) => {
    setForm(voucherToForm(v));
    setEditingId(v.id);
    setError(null);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      const result = buildUpdateVoucherPayload(form);
      if (result.error !== undefined) return setError(result.error);
      setError(null);
      updateVoucher.mutate({ id: editingId, dto: result.payload }, { onSuccess: reset });
      return;
    }
    const result = buildCreateVoucherPayload(form);
    if (result.error !== undefined) return setError(result.error);
    setError(null);
    createVoucher.mutate(result.payload, { onSuccess: reset });
  };

  const isPercent = form.discount_method === "PERCENT";
  const isMoney = form.discount_unit === "MONEY";
  const pending = createVoucher.isPending || updateVoucher.isPending;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Voucher</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tạo và sửa mã giảm giá. Voucher &quot;{HOLDERS_ONLY_LABEL}&quot; không hiện ở danh sách công khai và chỉ người đã được cấp mới dùng được.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <QueryState
            hasData={pageData !== undefined}
            isLoading={isLoading}
            isError={isError}
            isEmpty={data.length === 0}
            emptyTitle="Chưa có voucher nào"
            onRetry={() => refetch()}
          >
            {data.map((v) => (
              <div
                key={v.id}
                data-testid="admin-voucher-row"
                className={`rounded-xl bg-card p-4 shadow-sm ${editingId === v.id ? "ring-2 ring-primary-200" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Ticket className="h-4 w-4 text-primary-500" aria-hidden="true" />
                  <span className="font-mono font-bold tracking-wide text-foreground">{v.code}</span>
                  {v.holders_only && (
                    <Badge variant="warning">{HOLDERS_ONLY_LABEL}</Badge>
                  )}
                  {v.first_order_only && (
                    <Badge variant="default">{FIRST_ORDER_ONLY_BADGE_LABEL}</Badge>
                  )}
                  <VoucherRunBadge state={voucherRunState(v)} />
                </div>
                <p className="mt-1 text-sm text-foreground">{v.name}</p>
                <p className="text-sm font-medium text-primary-600 dark:text-primary-400">{formatVoucherDiscountLabel(v)}</p>
                <p className="mt-1 text-xs text-muted-foreground" data-testid="voucher-validity">
                  {voucherValidityText(v)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground dark:text-gray-400">
                  Đã dùng {v.used_count ?? 0}
                  {v.usage_limit ? `/${v.usage_limit}` : ""} lượt
                </p>
                <div className="mt-3">
                  <Button type="button" variant="secondary" size="sm" className="h-7 px-3 text-xs" onClick={() => startEdit(v)}>
                    Sửa
                  </Button>
                </div>
              </div>
            ))}
          </QueryState>

          {pageData && totalPages > 1 && (
            <nav className="flex items-center justify-between px-1 text-sm text-muted-foreground" aria-label="Phân trang voucher" data-testid="voucher-pagination">
              <span>
                Trang {page}/{totalPages} — {pageData.total} voucher
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                </Button>
              </div>
            </nav>
          )}
        </div>

        {/* noValidate: để buildCreate/UpdateVoucherPayload báo lỗi tiếng Việt trong khung đỏ bên dưới thay vì tooltip
            tiếng Anh của trình duyệt cho min/max ("Value must be less than or equal to 100", ADM-L1, QA2 261013). */}
        <form onSubmit={onSubmit} noValidate className="h-fit space-y-3 rounded-xl bg-card p-4 shadow-sm" data-testid="voucher-form">
          <h2 className="text-base font-semibold text-foreground">{editingId ? "Cập nhật voucher" : "Tạo voucher mới"}</h2>

          <Field label="Mã voucher">
            <Input
              value={form.code}
              disabled={!!editingId}
              onChange={(e) => set("code", e.target.value.toUpperCase())}
              placeholder="VD: GIAM50K"
            />
          </Field>
          <Field label="Tên voucher">
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Mô tả (tuỳ chọn)">
            <Input value={form.description} onChange={(e) => set("description", e.target.value)} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Loại giảm">
              <OptionSelect
                value={form.discount_unit}
                disabled={!!editingId}
                onValueChange={(v) => set("discount_unit", v as VoucherFormState["discount_unit"])}
                options={DISCOUNT_UNIT_OPTIONS}
              />
            </Field>
            <Field label="Cách giảm">
              <OptionSelect
                value={form.discount_method}
                disabled={!!editingId}
                onValueChange={(v) => set("discount_method", v as VoucherFormState["discount_method"])}
                options={DISCOUNT_METHOD_OPTIONS}
              />
            </Field>
          </div>

          {isPercent ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Giảm (%)">
                <Input type="number" value={form.discount_percent} onChange={(e) => set("discount_percent", e.target.value)} />
              </Field>
              <Field label={isMoney ? "Giảm tối đa (VNĐ)" : "Giảm tối đa (điểm)"} hint={editingId ? "Để trống rồi lưu = bỏ trần giảm" : "Để trống = không giới hạn"}>
                <MoneyInput value={form.max_discount} onValueChange={(plain) => set("max_discount", plain)} />
              </Field>
            </div>
          ) : (
            <Field label={isMoney ? "Số tiền giảm (VNĐ)" : "Số điểm giảm"}>
              <MoneyInput value={form.discount_amount} onValueChange={(plain) => set("discount_amount", plain)} />
            </Field>
          )}

          <Field label="Đơn tối thiểu (VNĐ)" hint="Để trống = không yêu cầu">
            <MoneyInput value={form.min_purchase_money} onValueChange={(plain) => set("min_purchase_money", plain)} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tổng số lượt dùng" hint="0 = không giới hạn">
              <Input type="number" min={0} value={form.usage_limit} onChange={(e) => set("usage_limit", e.target.value)} />
            </Field>
            <Field label="Lượt mỗi người" hint="0 = không giới hạn">
              <Input type="number" min={0} value={form.usage_per_user} onChange={(e) => set("usage_per_user", e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Bắt đầu" hint={editingId ? "Xoá ô này rồi lưu để bỏ ngày bắt đầu" : undefined}>
              <Input type="datetime-local" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
            </Field>
            <Field label="Kết thúc" hint={editingId ? "Xoá ô này rồi lưu để bỏ ngày kết thúc" : undefined}>
              <Input type="datetime-local" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} />
            </Field>
          </div>

          <Label className="flex items-center gap-2 text-sm text-foreground leading-normal font-normal">
            <Checkbox checked={form.is_active} onCheckedChange={(checked) => set("is_active", checked === true)} />
            Đang bật
          </Label>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
            <Label className="flex items-start gap-2 text-sm font-medium text-foreground leading-normal">
              <Checkbox
                className="mt-0.5"
                checked={form.holders_only}
                onCheckedChange={(checked) => set("holders_only", checked === true)}
                aria-describedby="holders-only-hint"
              />
              <span>Voucher {HOLDERS_ONLY_LABEL.toLowerCase()}</span>
            </Label>
            <p id="holders-only-hint" className="mt-1 pl-6 text-xs text-muted-foreground">
              {HOLDERS_ONLY_HINT}
            </p>
            {/* L6 mục 7: bật cho voucher đã công khai không thu hồi quyền người đã lưu. */}
            <p className="mt-1 pl-6 text-xs text-amber-800 dark:text-amber-300" data-testid="holders-only-enable-note">
              {HOLDERS_ONLY_ENABLE_NOTE}
            </p>
          </div>

          <Label className="flex items-center gap-2 text-sm text-foreground leading-normal font-normal">
            <Checkbox
              checked={form.first_order_only}
              onCheckedChange={(checked) => set("first_order_only", checked === true)}
            />
            {FIRST_ORDER_ONLY_LABEL}
          </Label>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-2">
            <Button type="submit" isLoading={pending} disabled={pending}>
              {editingId ? "Lưu" : "Tạo voucher"}
            </Button>
            <Button type="button" variant="outline" onClick={reset} disabled={pending}>
              {editingId ? "Huỷ sửa" : "Làm mới"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
