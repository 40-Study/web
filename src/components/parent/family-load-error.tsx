"use client";

import { Button } from "@/components/ui/button";

/**
 * Báo lỗi tải kèm nút "Thử lại" cho các thẻ Gia đình (review #38 W2): trước đây thẻ trả `null`
 * khi lỗi, nên học sinh không biết mình đang có yêu cầu liên kết chờ xác nhận.
 */
export function FamilyLoadError({ what, onRetry, className }: { what: string; onRetry: () => void; className?: string }) {
  return (
    <div className={className}>
      <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
        Không tải được {what}.{" "}
        <Button type="button" variant="link" className="h-auto p-0 text-[length:inherit] font-medium underline" onClick={onRetry}>
          Thử lại
        </Button>
      </p>
    </div>
  );
}
