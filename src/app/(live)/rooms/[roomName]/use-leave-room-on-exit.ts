"use client";

import { useEffect } from "react";
import { liveSessionService } from "@/services/live-session.service";

/** Chờ trước khi báo rời khi RoomClient bị gỡ: React (dev) gỡ rồi dựng lại ngay, không phải người dùng rời thật. */
export const LEAVE_AFTER_UNMOUNT_MS = 3000;

const pendingLeaves = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Báo backend (POST /livestream/:id/leave) khi người dùng rời phòng bằng bất kỳ đường nào: nút "Rời phòng", chuyển trang
 * trong app (RoomClient bị gỡ), đóng tab hay chuyển đi nơi khác (`pagehide`). Thiếu bước này thì `participants.left_at`
 * không bao giờ được ghi và nhận xét AI sau buổi live tính người đó có mặt tới hết buổi.
 */
export function useLeaveRoomOnExit(sessionId: string) {
  useEffect(() => {
    const pending = pendingLeaves.get(sessionId);
    if (pending) {
      clearTimeout(pending);
      pendingLeaves.delete(sessionId);
    }
    const onPageHide = (e: PageTransitionEvent) => {
      // `persisted`: trang vào bfcache và có thể được khôi phục, chưa phải rời thật.
      if (!e.persisted) liveSessionService.leaveKeepalive(sessionId);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      pendingLeaves.set(
        sessionId,
        setTimeout(() => {
          pendingLeaves.delete(sessionId);
          liveSessionService.leaveKeepalive(sessionId);
        }, LEAVE_AFTER_UNMOUNT_MS),
      );
    };
  }, [sessionId]);
}
