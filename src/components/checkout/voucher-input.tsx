"use client";

/**
 * VoucherInput - inline voucher code field with Apply button
 * Calls voucherService.getVoucherByCode, tính discount tại client (backend
 * chưa có endpoint validate tiền cho voucher — xem calculateVoucherDiscount),
 * rồi báo kết quả cho parent qua onApplied callback.
 */

import { useEffect, useRef, useState } from "react";
import { Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatCurrency } from "@/lib/utils";
import { useVoucherLookup, voucherLookupErrorMessage } from "@/hooks/queries/use-voucher";
import { useAuthStore } from "@/stores/auth.store";
import { calculateVoucherDiscount, type Voucher as ServiceVoucher } from "@/services/voucher.service";
import type { VoucherValidateResponse } from "@/types/voucher";

/** Khách chưa đăng nhập tra mã "đơn hàng đầu tiên": chưa kiểm được quyền hưởng nên không hiện mức giảm. */
export const GUEST_FIRST_ORDER_VOUCHER_MESSAGE =
  "Mã này chỉ áp dụng cho đơn hàng đầu tiên của tài khoản. Hãy đăng nhập để kiểm tra và áp dụng.";

interface VoucherInputProps {
  /** Course ID(s) áp dụng voucher — dùng để hiển thị ngữ cảnh, chưa gửi lên backend */
  courseIds: string[];
  onApplied: (result: VoucherValidateResponse | null) => void;
  className?: string;
  /**
   * Tổng tiền trước giảm giá (VND) — bắt buộc để tính đúng voucher PERCENT
   * và kiểm tra min_purchase_money. Nếu không truyền, mặc định 0 (voucher
   * PERCENT/có mức tối thiểu sẽ báo không áp dụng được). Khi giá trị này đổi
   * lúc voucher đang áp (vd tick/bỏ tick khoá trong giỏ), mức giảm được tính
   * lại; nếu đơn không còn đủ điều kiện thì voucher bị gỡ kèm lý do.
   */
  subtotal?: number;
  /**
   * Mã voucher tiền-điền sẵn (vd từ `?voucher=` khi chuyển từ /cart sang
   * /checkout — M-01, giỏ hàng cho áp voucher nhưng checkout trước đây không
   * đọc lại param nên user phải nhập lại). Tự động áp dụng 1 lần khi mount.
   */
  initialCode?: string;
}

export function VoucherInput({
  courseIds,
  onApplied,
  className,
  subtotal = 0,
  initialCode,
}: VoucherInputProps) {
  const [code, setCode] = useState(initialCode ? initialCode.toUpperCase() : "");
  const [applied, setApplied] = useState<VoucherValidateResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Giữ voucher gốc để tính lại mức giảm khi `subtotal` đổi mà không phải gọi API lần nữa.
  const appliedVoucherRef = useRef<ServiceVoucher | null>(null);
  // Tra mã là bất đồng bộ: callback onSuccess phải tính theo `subtotal` LÚC CÓ KẾT QUẢ, không phải lúc bấm.
  // Khi tự áp mã lúc mount (giỏ khôi phục mã sau khi tải lại, QA-A-10) giỏ còn chưa chọn khoá nên subtotal = 0;
  // dùng giá trị trong closure thì mã bị gỡ oan với lý do "chưa đủ giá trị tối thiểu".
  const subtotalRef = useRef(subtotal);
  subtotalRef.current = subtotal;

  const lookupMutation = useVoucherLookup();
  // Chỉ chặn khi ĐÃ biết là khách; "checking" (đang khôi phục phiên) không được coi là khách.
  const isGuest = useAuthStore((s) => s.sessionStatus === "anonymous");

  function clearApplied(message: string | null) {
    appliedVoucherRef.current = null;
    setApplied(null);
    setErrorMessage(message);
    onApplied(null);
  }

  function handleApply() {
    const trimmed = code.trim();
    if (!trimmed) return;

    setErrorMessage(null);
    lookupMutation.mutate(trimmed, {
      onSuccess(voucher: ServiceVoucher) {
        if (voucher.first_order_only && isGuest) {
          clearApplied(GUEST_FIRST_ORDER_VOUCHER_MESSAGE);
          return;
        }
        const calc = calculateVoucherDiscount(voucher, subtotalRef.current);
        if (!calc.ok) {
          clearApplied(calc.errorMessage ?? "Mã voucher không hợp lệ");
          return;
        }
        const result: VoucherValidateResponse = {
          valid: true,
          voucher: { id: voucher.id, code: voucher.code },
          discount_amount: calc.discountAmount,
        };
        appliedVoucherRef.current = voucher;
        setApplied(result);
        onApplied(result);
      },
      onError(error) {
        clearApplied(voucherLookupErrorMessage(error));
      },
    });
  }

  function handleRemove() {
    setCode("");
    clearApplied(null);
  }

  // M-01: chỉ tự áp dụng 1 lần lúc mount (không phụ thuộc `subtotal` đổi theo
  // mỗi lần tick chọn khoá — người dùng vẫn bấm "Áp dụng" lại nếu muốn).
  useEffect(() => {
    if (initialCode) handleApply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A-04 (QA hồi quy 03/10): trước đây giỏ hàng xoá kết quả voucher của parent mỗi lần tick khoá
  // nhưng chip ở đây vẫn hiện "đang áp dụng" -> người dùng tưởng được giảm trong khi tổng không giảm.
  // Giờ chính component này tính lại theo `subtotal` mới, nên chip và tổng tiền luôn khớp nhau.
  useEffect(() => {
    const voucher = appliedVoucherRef.current;
    if (!voucher) return;
    const calc = calculateVoucherDiscount(voucher, subtotal);
    if (!calc.ok) {
      clearApplied(calc.errorMessage ?? "Mã voucher không còn áp dụng được cho đơn này");
      return;
    }
    if (applied && applied.discount_amount !== calc.discountAmount) {
      const next = { ...applied, discount_amount: calc.discountAmount };
      setApplied(next);
      onApplied(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  if (applied?.valid) {
    return (
      <div className={cn("flex items-center justify-between rounded-lg bg-green-50 border border-green-200 px-3 py-2", className)}>
        {/* S5-15: không dùng dấu gạch đầu dòng làm phân cách (bị bẻ dòng lẻ loi ở hàng sau); mỗi cụm không bẻ dòng. */}
        <div className="flex min-w-0 items-center gap-2 text-green-700">
          <Tag className="h-4 w-4 shrink-0" />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-medium break-all">{applied.voucher?.code}</span>
            <span className="text-sm whitespace-nowrap">Giảm {formatCurrency(applied.discount_amount)}</span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleRemove}
          className="h-7 w-7 rounded p-1 hover:bg-green-100 dark:hover:bg-green-500/15"
          aria-label="Xoá voucher"
        >
          <X className="h-4 w-4 text-green-600 dark:text-green-400" />
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex gap-2">
        <Input
          placeholder="Nhập mã voucher"
          aria-label="Mã voucher"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setErrorMessage(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && handleApply()}
          className="flex-1 uppercase placeholder:normal-case"
          disabled={lookupMutation.isPending}
        />
        <Button
          variant="outline"
          onClick={handleApply}
          disabled={!code.trim() || lookupMutation.isPending}
          className="shrink-0"
        >
          {lookupMutation.isPending ? "Đang kiểm tra..." : "Áp dụng"}
        </Button>
      </div>
      {errorMessage && (
        <p className="text-sm text-red-500">{errorMessage}</p>
      )}
      {courseIds.length === 0 && (
        <p className="sr-only">Không có khoá học nào để áp dụng voucher</p>
      )}
    </div>
  );
}
