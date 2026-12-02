import { describe, expect, it } from "vitest";
import { classHasSchedulePlan } from "@/lib/class-has-schedule-plan";
import type { ClassSchedule, ClassSession } from "@/services/session.service";

const schedule = (patch: Partial<ClassSchedule>) => ({ id: "s", class_id: "c", day_of_week: 1, start_time: "18:00", end_time: "20:00", ...patch }) as ClassSchedule;
const session = (date: string, status: ClassSession["status"] = "scheduled") =>
  ({ id: date, class_id: "c", date, start_time: "18:00", end_time: "20:00", status }) as ClassSession;

describe("classHasSchedulePlan", () => {
  const today = "2026-12-03";
  it("lịch tuần còn hiệu lực hoặc buổi chưa huỷ từ hôm nay: đã có lịch", () => {
    expect(classHasSchedulePlan([schedule({ effective_until: "2026-12-31" })], [], today)).toBe(true);
    expect(classHasSchedulePlan([schedule({})], [], today)).toBe(true);
    expect(classHasSchedulePlan([], [session("2026-12-03")], today)).toBe(true);
  });
  it("lịch đã hết hạn/tắt, buổi đã qua hoặc đã huỷ: chưa có lịch", () => {
    expect(classHasSchedulePlan([schedule({ effective_until: "2026-12-02T00:00:00Z" }), schedule({ is_active: false })], [session("2026-12-01"), session("2026-12-10", "cancelled")], today)).toBe(false);
  });
});
