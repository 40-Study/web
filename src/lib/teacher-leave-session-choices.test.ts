import { describe, expect, it } from "vitest";
import type { TimetableEntry } from "@/types/class-schedule";
import { leaveChoiceRange, upcomingLeaveChoices } from "./teacher-leave-session-choices";

// 2026-12-07T03:00Z = 10:00 giờ VN.
const NOW = new Date("2026-12-07T03:00:00Z");
const entry = (over: Partial<TimetableEntry>): TimetableEntry => ({
  session_id: "s1",
  class_id: "c1",
  class_name: "Toán 9A",
  day_of_week: 3,
  date: "2026-12-09",
  start_time: "18:00",
  end_time: "19:30",
  status: "scheduled",
  ...over,
});

describe("upcomingLeaveChoices", () => {
  it("chỉ lấy buổi cụ thể còn scheduled chưa bắt đầu, xếp theo giờ, nhãn có lớp + ngày + giờ", () => {
    const choices = upcomingLeaveChoices(
      [
        entry({ session_id: "late", date: "2026-12-10" }),
        entry({ session_id: "soon", date: "2026-12-09", start_time: "08:00", end_time: "09:30" }),
        entry({ session_id: undefined, schedule_id: "w1" }),
        entry({ session_id: "past", date: "2026-12-07", start_time: "08:00" }),
        entry({ session_id: "cancelled", status: "cancelled" }),
        entry({ session_id: "done", status: "completed" }),
      ],
      NOW
    );
    expect(choices.map((c) => c.sessionId)).toEqual(["soon", "late"]);
    expect(choices[0]).toEqual({ sessionId: "soon", classId: "c1", personalClass: true, label: "Toán 9A · 09/12/2026 · 08:00–09:30" });
  });
});

describe("upcomingLeaveChoices: loại lớp", () => {
  it("lớp của tổ chức không phải lớp cá nhân (để hộp xin nghỉ báo đúng ai duyệt)", () => {
    const [org, personal] = upcomingLeaveChoices(
      [entry({ session_id: "a", organization_id: "o1" }), entry({ session_id: "b", date: "2026-12-10", organization_id: null })],
      NOW
    );
    expect(org.personalClass).toBe(false);
    expect(personal.personalClass).toBe(true);
  });
});

describe("leaveChoiceRange", () => {
  it("từ hôm nay (giờ VN) tới 90 ngày sau", () => {
    expect(leaveChoiceRange(NOW)).toEqual({ from: "2026-12-07", to: "2027-03-07" });
  });
});
