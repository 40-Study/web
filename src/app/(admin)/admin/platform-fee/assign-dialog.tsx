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
import { SELECT_CLASS } from "./tier-form-dialog";

/** "yyyy-mm-dd" (ô date) -> RFC3339 cuối ngày giờ Việt Nam; rỗng -> undefined (backend mặc định lúc gán + 30 ngày). */
export function paidUntilFromDateInput(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return `${value}T23:59:59+07:00`;
}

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
              <label className="block text-sm font-medium">
                Đối tượng
                <select
                  className={`${SELECT_CLASS} mt-1`}
                  value={ownerType}
                  onChange={(e) => {
                    setOwnerType(e.target.value as PlatformFeeTarget);
                    setOwnerId("");
                    setTierId("");
                  }}
                >
                  {(Object.keys(PLATFORM_FEE_TARGET_LABELS) as PlatformFeeTarget[]).map((t) => (
                    <option key={t} value={t}>
                      {PLATFORM_FEE_TARGET_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label={ownerType === "ORG" ? "Tìm trung tâm" : "Tìm giảng viên (tên hoặc email)"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <label className="block text-sm font-medium">
                {PLATFORM_FEE_TARGET_LABELS[ownerType]}
                <select className={`${SELECT_CLASS} mt-1`} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                  <option value="">{owners.isLoading ? "Đang tìm..." : "Chọn"}</option>
                  {(owners.data ?? []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                      {o.email ? ` (${o.email})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="block text-sm font-medium">
            Mức phí
            <select className={`${SELECT_CLASS} mt-1`} value={tierId} onChange={(e) => setTierId(e.target.value)}>
              <option value="">Chọn mức phí</option>
              {tierOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.scale}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Kỳ mặc định (hoá đơn gia hạn tự tạo)
            <select className={`${SELECT_CLASS} mt-1`} value={period} onChange={(e) => setPeriod(e.target.value as PlatformFeePeriod)}>
              {PLATFORM_FEE_PERIODS.map((p) => (
                <option key={p} value={p}>
                  {PLATFORM_FEE_PERIOD_LABELS[p]}
                </option>
              ))}
            </select>
          </label>
          <Input label="Hạn đóng phí (tuỳ chọn)" type="date" value={paidUntil} onChange={(e) => setPaidUntil(e.target.value)} />
          {short && (
            <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-sm dark:border-amber-700 dark:bg-amber-950/40">
              <input
                type="checkbox"
                className="mt-1"
                checked={forceShort}
                onChange={(e) => setForceShort(e.target.checked)}
              />
              <span>
                Hạn còn dưới 30 ngày. Đối tác phải được báo trước ít nhất 30 ngày; chỉ chọn cho phép hạn ngắn khi thật sự
                cần (được ghi nhật ký quản trị). Gia hạn thêm cho đối tác thì không bị giới hạn.
              </span>
            </label>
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
