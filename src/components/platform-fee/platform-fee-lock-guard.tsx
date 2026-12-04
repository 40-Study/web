"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Lock } from "lucide-react";
import { toast } from "sonner";
import { platformFeeKeys, useMyPlatformFee, usePlatformFeeScope } from "@/hooks/queries/use-platform-fee";
import { PLATFORM_FEE_EXPIRED_EVENT, type PlatformFeeExpiredDetail } from "@/lib/auth-events";
import { formatVnDate } from "@/lib/vn-datetime";

/** Số ngày trước hạn bắt đầu hiện banner nhắc (khớp mốc nhắc 30 ngày của backend). */
export const PLATFORM_FEE_BANNER_DAYS = 30;

/** Câu banner / toast khi tổ chức quá hạn (B0e: vai làm việc của tổ chức chỉ còn đọc, thanh toán vẫn được). */
export const ORG_FEE_READ_ONLY_MESSAGE =
  "Tổ chức quá hạn phí sàn — chỉ xem được, không thao tác được cho tới khi thanh toán.";

/**
 * Banner hạn phí sàn. Đặt trong khung giảng viên và khung tổ chức.
 *  - Còn <= 30 ngày: banner vàng nhắc gia hạn.
 *  - Phí GIẢNG VIÊN hết hạn: khoá toàn phần, banner đỏ và mọi trang khác trong khu tự chuyển về `feeHref`.
 *  - Phí TỔ CHỨC hết hạn (GD0 B0e): chỉ đọc. Banner đỏ, KHÔNG chuyển trang; thao tác ghi bị 403 PLATFORM_FEE_EXPIRED thì
 *    báo toast (kèm lối thanh toán nếu người này đóng được phí).
 * api-client phát PLATFORM_FEE_EXPIRED_EVENT cho mọi 403 PLATFORM_FEE_EXPIRED (kể cả khi dữ liệu /me còn cũ).
 */
export function PlatformFeeLockGuard({ feeHref }: { feeHref: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const my = useMyPlatformFee();
  const { partner, ownerType, canPay, pending } = usePlatformFeeScope();
  const sub = my.data?.subscription ?? null;
  const onFeePage = pathname === feeHref || pathname.startsWith(`${feeHref}/`);
  const orgScope = ownerType === "ORG";

  useEffect(() => {
    const onExpired = (event: Event) => {
      const detail = (event as CustomEvent<PlatformFeeExpiredDetail>).detail;
      const eventOwner = detail?.ownerType ?? ownerType;
      if (eventOwner === "ORG" || (!detail?.ownerType && !partner)) {
        // Tổ chức quá hạn: chỉ đọc, không chuyển trang. Đóng được phí (ORG_PLATFORM_FEE_MANAGE) thì kèm lối thanh toán;
        // chưa biết quyền (đang tải) thì coi như không đóng được (không hứa nút có thể bị từ chối).
        if (orgScope) void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
        const payable = orgScope && canPay && !pending;
        toast.error(ORG_FEE_READ_ONLY_MESSAGE, {
          id: "platform-fee-expired",
          description: payable ? undefined : "Vui lòng liên hệ chủ trung tâm hoặc kế toán để gia hạn.",
          action: payable && !onFeePage ? { label: "Thanh toán", onClick: () => router.push(feeHref) } : undefined,
        });
        return;
      }
      // Phí giảng viên của chính mình: khoá toàn phần, đưa về trang đóng phí.
      if (partner && ownerType === "TEACHER") {
        void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
        if (!onFeePage) router.replace(feeHref);
      }
    };
    window.addEventListener(PLATFORM_FEE_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(PLATFORM_FEE_EXPIRED_EVENT, onExpired);
  }, [feeHref, onFeePage, partner, ownerType, orgScope, canPay, pending, qc, router]);

  // Chỉ phí giảng viên mới khoá toàn phần (chuyển về trang Phí sàn). Tổ chức quá hạn vẫn xem được mọi trang.
  useEffect(() => {
    if (sub?.locked && ownerType === "TEACHER" && !onFeePage) router.replace(feeHref);
  }, [sub?.locked, ownerType, onFeePage, feeHref, router]);

  // Banner nằm trong <main>, trên nội dung trang: báo chiều cao của nó (--app-banner-h) cho khung để các trang lấp đầy
  // màn hình (h-app-main) trừ đi, không tràn xuống dưới khi banner hiện.
  const bannerRef = useRef<HTMLDivElement>(null);
  const bannerShown = !!sub && !pending && (sub.locked || sub.days_left <= PLATFORM_FEE_BANNER_DAYS);
  useLayoutEffect(() => {
    const banner = bannerRef.current;
    const host = banner?.closest("main");
    if (!banner || !host) return;
    const apply = () => {
      const margin = parseFloat(getComputedStyle(banner).marginBottom) || 0;
      host.style.setProperty("--app-banner-h", `${banner.offsetHeight + margin}px`);
    };
    apply();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    observer?.observe(banner);
    return () => {
      observer?.disconnect();
      host.style.removeProperty("--app-banner-h");
    };
  }, [bannerShown, sub?.locked]);

  // Chờ quyền tổ chức: banner và nút thanh toán phụ thuộc canPay nên không vẽ phiên bản đoán trước.
  if (!sub || pending) return null;
  if (sub.locked) {
    return (
      <div
        ref={bannerRef}
        role="alert"
        className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
      >
        <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1">
          {orgScope
            ? `${ORG_FEE_READ_ONLY_MESSAGE} Phí sàn hết hạn ngày ${formatVnDate(sub.paid_until)}.${canPay ? "" : " Vui lòng liên hệ chủ trung tâm hoặc kế toán để gia hạn."}`
            : `Phí sàn đã hết hạn ngày ${formatVnDate(sub.paid_until)}. Tài khoản tạm khoá và học viên tạm thời không học được cho tới khi bạn gia hạn.`}
        </span>
        {canPay && !onFeePage && (
          <Link href={feeHref} className="font-semibold underline underline-offset-2">
            Thanh toán ngay
          </Link>
        )}
      </div>
    );
  }
  if (sub.days_left > PLATFORM_FEE_BANNER_DAYS) return null;
  return (
    <div
      ref={bannerRef}
      role="status"
      className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">
        Phí sàn hết hạn ngày {formatVnDate(sub.paid_until)} (còn {sub.days_left} ngày).{" "}
        {orgScope
          ? "Hết hạn mà chưa gia hạn thì tổ chức chỉ còn xem được, không thao tác được."
          : "Hết hạn mà chưa gia hạn thì tài khoản bị khoá và học viên không học được."}
        {!canPay && " Chủ trung tâm hoặc kế toán sẽ gia hạn."}
      </span>
      {canPay && !onFeePage && (
        <Link href={feeHref} className="font-semibold underline underline-offset-2">
          Gia hạn
        </Link>
      )}
    </div>
  );
}
