"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  useAdminAssignPlatformFee,
  useAdminPlatformFeeOwners,
  useAdminPlatformFeeTiers,
} from "@/hooks/queries/use-platform-fee";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  PLATFORM_FEE_PERIOD_LABELS,
  PLATFORM_FEE_PERIODS,
  PLATFORM_FEE_TARGET_LABELS,
  type PlatformFeePeriod,
  type PlatformFeeTarget,
  type PlatformSubscription,
} from "@/services/platform-fee.service";
import { OptionSelect } from "@/components/admin/option-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

/** "yyyy-mm-dd" (ô date) -> RFC3339 cuối ngày giờ Việt Nam; rỗng -> undefined (backend mặc định lúc gán + 30 ngày). */
export function paidUntilFromDateInput(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return `${value}T23:59:59+07:00`;
}

const TARGET_OPTIONS = (Object.keys(PLATFORM_FEE_TARGET_LABELS) as PlatformFeeTarget[]).map((t) => ({
  value: t,
  label: PLATFORM_FEE_TARGET_LABELS[t],
}));
const PERIOD_OPTIONS = PLATFORM_FEE_PERIODS.map((p) => ({ value: p, label: PLATFORM_FEE_PERIOD_LABELS[p] }));

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Hạn chọn còn dưới 30 ngày: backend từ chối (luật báo trước 30 ngày) trừ khi admin bật "cho phép hạn ngắn". */
export function isShortNotice(value: string, now = Date.now()): boolean {
  const iso = paidUntilFromDateInput(value);
  return iso !== undefined && new Date(iso).getTime() < now + THIRTY_DAYS_MS;
}

/**
 * Gán / đổi mức phí. `existing` có giá trị: đổi mức cho đăng ký đó (chủ cố định). Không: chọn giảng viên / trung tâm.
 * Hạn đầu để trống = lúc gán + 30 ngày (đủ báo trước 30 ngày), đặt hạn mới thì cũng mở khoá nếu đang khoá.
 */
export function AssignDialog({
  open,
  existing,
  onOpenChange,
}: {
  open: boolean;
  existing: PlatformSubscription | null;
  onOpenChange: (open: boolean) => void;
}) {
  const assign = useAdminAssignPlatformFee();
  const tiers = useAdminPlatformFeeTiers();
  const [ownerType, setOwnerType] = useState<PlatformFeeTarget>("TEACHER");
  const [query, setQuery] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [tierId, setTierId] = useState("");
  const [period, setPeriod] = useState<PlatformFeePeriod>("MONTHLY");
  const [paidUntil, setPaidUntil] = useState("");
  const [forceShort, setForceShort] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const debounced = useDebouncedValue(query, 300);
  const owners = useAdminPlatformFeeOwners(ownerType, debounced, open && !existing);

  useEffect(() => {
    if (!open) return;
    setOwnerType(existing?.owner_type ?? "TEACHER");
    setOwnerId(existing?.owner_id ?? "");
    setTierId(existing?.tier?.id ?? "");
    setPeriod(existing?.period ?? "MONTHLY");
    setPaidUntil("");
    setForceShort(false);
    setQuery("");
    setError(undefined);
  }, [open, existing]);

  const tierOptions = (tiers.data ?? []).filter((t) => t.target === ownerType && t.is_active);

  const short = isShortNotice(paidUntil);

  const onSubmit = () => {
    if (!ownerId) return setError("Chọn giảng viên hoặc trung tâm");
    if (!tierId) return setError("Chọn mức phí");
    if (paidUntil && new Date(`${paidUntil}T23:59:59+07:00`).getTime() <= Date.now()) {
      return setError("Hạn phải ở tương lai");
    }
    setError(undefined);
    assign.mutate(
      {
        owner_type: ownerType,
        owner_id: ownerId,
        tier_id: tierId,
        period,
        paid_until: paidUntilFromDateInput(paidUntil),
        force_short_notice: short && forceShort ? true : undefined,
      },
      { onSuccess: () => onOpenChange(false) }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !assign.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogTitle>{existing ? `Đổi mức phí: ${existing.owner_name ?? ""}` : "Gán mức phí"}</DialogTitle>
        <DialogDescription>
          Đổi mức thì hoá đơn chờ của mức cũ bị huỷ. Để trống hạn: lần gán đầu có hạn = hôm nay + 30 ngày; lần đổi mức giữ
          nguyên hạn.
        </DialogDescription>
        <div className="space-y-3">
          {!existing && (
            <>
              <Label className="block text-sm font-medium leading-normal">
                Đối tượng
                <OptionSelect
                  className="mt-1"
                  value={ownerType}
                  onValueChange={(next) => {
                    setOwnerType(next as PlatformFeeTarget);
                    setOwnerId("");
                    setTierId("");
                  }}
                  options={TARGET_OPTIONS}
                />
              </Label>
              <Input
                label={ownerType === "ORG" ? "Tìm trung tâm" : "Tìm giảng viên (tên hoặc email)"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Label className="block text-sm font-medium leading-normal">
                {PLATFORM_FEE_TARGET_LABELS[ownerType]}
                <OptionSelect
                  className="mt-1"
                  value={ownerId}
                  onValueChange={setOwnerId}
                  options={[
                    { value: "", label: owners.isLoading ? "Đang tìm..." : "Chọn" },
                    ...(owners.data ?? []).map((o) => ({ value: o.id, label: `${o.name}${o.email ? ` (${o.email})` : ""}` })),
                  ]}
                />
              </Label>
            </>
          )}
          <Label className="block text-sm font-medium leading-normal">
            Mức phí
            <OptionSelect
              className="mt-1"
              value={tierId}
              onValueChange={setTierId}
              options={[
                { value: "", label: "Chọn mức phí" },
                ...tierOptions.map((t) => ({ value: t.id, label: `${t.name} · ${t.scale}` })),
              ]}
            />
          </Label>
          <Label className="block text-sm font-medium leading-normal">
            Kỳ mặc định (hoá đơn gia hạn tự tạo)
            <OptionSelect
              className="mt-1"
              value={period}
              onValueChange={(next) => setPeriod(next as PlatformFeePeriod)}
              options={PERIOD_OPTIONS}
            />
          </Label>
          <Input label="Hạn đóng phí (tuỳ chọn)" type="date" value={paidUntil} onChange={(e) => setPaidUntil(e.target.value)} />
          {short && (
            <Label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm dark:border-amber-700 dark:bg-amber-950/40 leading-normal font-normal">
              <Checkbox className="mt-1" checked={forceShort} onCheckedChange={(checked) => setForceShort(checked === true)} />
              <span>
                Hạn còn dưới 30 ngày. Đối tác phải được báo trước ít nhất 30 ngày; chỉ chọn cho phép hạn ngắn khi thật sự
                cần (được ghi nhật ký quản trị). Gia hạn thêm cho đối tác thì không bị giới hạn.
              </span>
            </Label>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={assign.isPending}>
            Huỷ
          </Button>
          <Button onClick={onSubmit} isLoading={assign.isPending}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
