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

/**
 * Banner hạn phí sàn + chuyển về trang Phí sàn khi tài khoản bị khoá. Đặt trong khung giảng viên và khung tổ chức.
 *  - Còn <= 30 ngày: banner vàng nhắc gia hạn.
 *  - Đã hết hạn: banner đỏ, và mọi trang khác trong khu tự chuyển về `feeHref` (backend đã chặn mọi API khác bằng
 *    403 PLATFORM_FEE_EXPIRED; api-client phát PLATFORM_FEE_EXPIRED_EVENT cho cả trường hợp dữ liệu /me còn cũ).
 */
export function PlatformFeeLockGuard({ feeHref }: { feeHref: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const my = useMyPlatformFee();
  const { partner, scope, canPay, pending } = usePlatformFeeScope();
  const sub = my.data?.subscription ?? null;
  const onFeePage = pathname === feeHref || pathname.startsWith(`${feeHref}/`);

  useEffect(() => {
    const onExpired = (event: Event) => {
      const detail = (event as CustomEvent<PlatformFeeExpiredDetail>).detail;
      // Người đóng được phí (giảng viên, chủ trung tâm, vai có ORG_PLATFORM_FEE_MANAGE) được đưa về trang đóng phí. Nhân
      // sự khác của trung tâm hết hạn không tự đóng được: chỉ báo để họ liên hệ chủ trung tâm.
      // Quyền tổ chức chưa tải xong: chưa biết có đóng được không, không chuyển trang cũng không báo sai.
      if (pending) return;
      const isOwner = partner && canPay && (!detail?.ownerType || scope.startsWith(`${detail.ownerType}:`));
      if (!isOwner) {
        toast.error("Trung tâm đã hết hạn phí sàn nên tạm khoá. Vui lòng liên hệ chủ trung tâm để gia hạn.", {
          id: "platform-fee-expired",
        });
        return;
      }
      void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "my"] });
      if (!onFeePage) router.replace(feeHref);
    };
    window.addEventListener(PLATFORM_FEE_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(PLATFORM_FEE_EXPIRED_EVENT, onExpired);
  }, [feeHref, onFeePage, partner, scope, canPay, pending, qc, router]);

  useEffect(() => {
    if (sub?.locked && !pending && canPay && !onFeePage) router.replace(feeHref);
  }, [sub?.locked, pending, canPay, onFeePage, feeHref, router]);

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
          {canPay
            ? `Phí sàn đã hết hạn ngày ${formatVnDate(sub.paid_until)}. Tài khoản tạm khoá và học viên tạm thời không học được cho tới khi bạn gia hạn.`
            : `Phí sàn của trung tâm đã hết hạn ngày ${formatVnDate(sub.paid_until)}. Trung tâm tạm khoá và học viên tạm thời không học được. Vui lòng liên hệ chủ trung tâm hoặc kế toán để gia hạn.`}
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
        Phí sàn hết hạn ngày {formatVnDate(sub.paid_until)} (còn {sub.days_left} ngày). Hết hạn mà chưa gia hạn thì tài
        khoản bị khoá và học viên không học được.{!canPay && " Chủ trung tâm hoặc kế toán sẽ gia hạn."}
      </span>
      {canPay && !onFeePage && (
        <Link href={feeHref} className="font-semibold underline underline-offset-2">
          Gia hạn
        </Link>
      )}
    </div>
  );
}
