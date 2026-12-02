import type { ClassSchedule, ClassSession } from "@/services/session.service";

/**
 * Lớp đã có lịch (khớp ClassHasSchedulePlan ở backend): lịch tuần đang hoạt động còn hiệu lực từ hôm nay, hoặc buổi chưa huỷ từ hôm
 * nay trở đi. Chưa có thì tab Lịch mời lập lịch theo khung chương trình. `today` dạng YYYY-MM-DD (giờ Việt Nam).
 */
export function classHasSchedulePlan(schedules: ClassSchedule[], sessions: ClassSession[], today: string): boolean {
  const activeSchedule = schedules.some(
    (s) => s.is_active !== false && (!s.effective_until || s.effective_until.slice(0, 10) >= today),
  );
  return activeSchedule || sessions.some((s) => s.status !== "cancelled" && s.date.slice(0, 10) >= today);
}
