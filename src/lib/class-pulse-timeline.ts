/**
 * Biểu đồ "Nhịp lớp theo thời gian": đổi các ô 30 giây từ backend thành điểm vẽ (tỉ lệ cả lớp đang tập trung).
 * Thuần (không React) để kiểm thử được; không dùng AI, chỉ là phép chia số đếm.
 */
import { studyTimestamp } from "./study-assist";
import type { AttentionTimelineBin } from "@/services/live-attention-timeline.service";

export interface TimelinePoint {
  startSec: number;
  /** "mm:ss" tính từ lúc bắt đầu buổi. */
  label: string;
  /** Phần trăm (0-100) học viên có dữ liệu đang tập trung ở ô này. */
  focusedPct: number;
  focused: number;
  learners: number;
}

/** Bỏ ô không có học viên nào, sắp theo thời gian; ô trùng giờ bắt đầu thì lấy ô sau cùng (bản mới hơn). */
export function buildTimelinePoints(bins: readonly AttentionTimelineBin[]): TimelinePoint[] {
  const byStart = new Map<number, AttentionTimelineBin>();
  for (const bin of bins) {
    if (bin.learners > 0 && Number.isFinite(bin.bin_start_sec)) byStart.set(bin.bin_start_sec, bin);
  }
  return [...byStart.values()]
    .sort((a, b) => a.bin_start_sec - b.bin_start_sec)
    .map((bin) => ({
      startSec: bin.bin_start_sec,
      label: studyTimestamp(bin.bin_start_sec),
      focusedPct: Math.round((100 * Math.min(bin.focused, bin.learners)) / bin.learners),
      focused: bin.focused,
      learners: bin.learners,
    }));
}
