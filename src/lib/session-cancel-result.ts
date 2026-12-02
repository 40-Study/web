import { toTimeOfDay } from "@/lib/class-schedule-validation";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import type { SessionCancelResult } from "@/services/session.service";

/**
 * Câu mô tả kết quả huỷ buổi có bài: bài dồn sang các buổi sau và buổi bù ở cuối lịch. undefined khi buổi không gắn bài
 * hoặc backend cũ (không có `data`).
 */
export function describeCancelResult(res: SessionCancelResult | null | undefined): string | undefined {
  const makeup = res?.makeup_session;
  if (!makeup) return undefined;
  const when = `${formatVnDateOnly(makeup.date.slice(0, 10))} ${toTimeOfDay(makeup.start_time)}`;
  const shifted = res.shifted_sessions > 0 ? `Bài học đã lùi sang buổi kế tiếp (${res.shifted_sessions} buổi đổi bài). ` : "";
  return `${shifted}Đã thêm buổi bù ${when}${makeup.lesson_title ? ` (${makeup.lesson_title})` : ""}.`;
}
