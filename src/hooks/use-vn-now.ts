"use client";

import { useEffect, useState } from "react";
import { toVnWallClock } from "@/lib/teacher-schedule-events";

/** Chu kỳ làm mới "bây giờ": đủ để cửa sổ check-in mở/đóng đúng phút. */
export const VN_NOW_TICK_MS = 60_000;

export interface VnNow {
  /** Thời điểm thật (so với hạn ISO của bài tập). */
  realNow: Date;
  /** Giờ tường VN (cùng hệ giờ với lịch, xếp vào ngày). */
  vnNow: Date;
}

const read = (): VnNow => {
  const realNow = new Date();
  return { realNow, vnNow: toVnWallClock(realNow) };
};

/**
 * "Bây giờ" cho các khối theo ngày (Hôm nay, Bài tập cần làm): tính lại mỗi phút và khi tab hiện lại, để tab mở lâu
 * vẫn mở nút Check-in đúng giờ và qua nửa đêm thì buổi hôm qua biến khỏi "Hôm nay".
 */
export function useVnNow(tickMs: number = VN_NOW_TICK_MS): VnNow {
  const [now, setNow] = useState<VnNow>(read);
  useEffect(() => {
    const tick = () => setNow(read());
    const id = setInterval(tick, tickMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [tickMs]);
  return now;
}
