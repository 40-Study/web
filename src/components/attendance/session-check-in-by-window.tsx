"use client";

import { checkInHint, checkInWindow, type CheckInWindowInput } from "@/lib/student-check-in-window";
import { SessionCheckIn } from "./session-check-in";

interface Props extends CheckInWindowInput {
  sessionId: string;
  /** "Bây giờ" theo giờ tường VN (`useVnNow().vnNow`), tính lại mỗi phút. */
  now: Date;
  className?: string;
}

/**
 * Hành động điểm danh của một buổi theo cửa sổ check-in chung (`checkInWindow`): nút Check-in / Check-out trong cửa sổ,
 * "Check-in (muộn)" sau giờ kết thúc trong ngày, ngoài cửa sổ là một dòng chữ ("Mở check-in lúc 18:30", "Đã điểm danh", "Đã hết giờ check-in"). Dùng ở mọi trang có
 * nút điểm danh để các trang luôn nói cùng một điều về cùng một buổi.
 */
export function SessionCheckInByWindow({ sessionId, now, className, ...input }: Props) {
  const state = checkInWindow(input, now);
  const hint = checkInHint(state);
  if (hint) return <span className="text-xs text-muted-foreground">{hint}</span>;
  return (
    <SessionCheckIn
      sessionId={sessionId}
      checkedInAt={input.checkedInAt ?? undefined}
      className={className}
      checkInLabel={state.kind === "late" ? "Check-in (muộn)" : undefined}
    />
  );
}
