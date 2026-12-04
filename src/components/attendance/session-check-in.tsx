"use client";

import { useCheckIn, useCheckOut } from "@/hooks/queries/use-sessions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Nút tự check-in/check-out cho một buổi học.
 *
 * Backend (schedule_service.go StudentCheckIn/StudentCheckOut):
 * - check-in là upsert: chưa có bản ghi thì tạo mới với status = "present";
 *   đã có thì chỉ cập nhật check_in_time. Chỉ mở trong NGÀY của buổi (giờ VN), buổi chưa huỷ/kết thúc (khác: 409).
 * - check-out BÁO LỖI nếu chưa từng check-in ("no check-in found").
 *   => nút check-out chỉ hiện sau khi đã check-in.
 */
export function SessionCheckIn({
  sessionId,
  checkedInAt,
  checkedOutAt,
  className,
  checkInLabel = "Check-in",
}: {
  sessionId: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  className?: string;
  /** Nhãn nút check-in, vd. "Check-in (muộn)" khi đã qua giờ kết thúc. */
  checkInLabel?: string;
}) {
  const checkIn = useCheckIn(sessionId);
  const checkOut = useCheckOut(sessionId);
  const busy = checkIn.isPending || checkOut.isPending;

  if (checkedOutAt) {
    return (
      <p className={cn("text-sm text-muted-foreground dark:text-gray-400", className)}>
        Đã điểm danh xong buổi này.
      </p>
    );
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {!checkedInAt ? (
        <Button type="button" disabled={busy} onClick={() => checkIn.mutate()}>
          {checkIn.isPending ? "Đang check-in…" : checkInLabel}
        </Button>
      ) : (
        <Button type="button" variant="outline" disabled={busy} onClick={() => checkOut.mutate()}>
          {checkOut.isPending ? "Đang check-out…" : "Check-out"}
        </Button>
      )}
    </div>
  );
}
