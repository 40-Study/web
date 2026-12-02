import { describe, expect, it } from "vitest";
import type { TimetableEntry } from "@/types/class-schedule";
import { buildClassOccurrences, nextOccurrence, occurrencesOn, weeklySummaries } from "./teacher-class-occurrences";

// 2026-12-02 là thứ Tư.
const RANGE = { from: "2026-12-02", to: "2026-12-16" };
const weekly = (extra: Partial<TimetableEntry>): TimetableEntry => ({
  schedule_id: "s-1", class_id: "c-1", class_name: "ReactJS K12", day_of_week: 3, start_time: "19:00", end_time: "21:00", status: "active",
  ...extra,
});

describe("buildClassOccurrences + nextOccurrence", () => {
  it("trải lịch lặp trong 14 ngày, bỏ ngày đã huỷ; buổi đang diễn ra vẫn là 'buổi tới', buổi đã xong thì không", () => {
    const map = buildClassOccurrences([weekly({})], [{ schedule_id: "s-1", date: "2026-12-09" }], RANGE);
    const list = map.get("c-1")!;
    expect(list.map((o) => o.start.getDate())).toEqual([2, 16]);
    expect(nextOccurrence(list, new Date("2026-12-02T20:00:00"))?.start.getDate()).toBe(2);
    expect(nextOccurrence(list, new Date("2026-12-02T21:30:00"))?.start.getDate()).toBe(16);
    expect(occurrencesOn(map, new Date("2026-12-02T08:00:00")).map((o) => o.className)).toEqual(["ReactJS K12"]);
  });

  it("buổi đã hoàn thành bị bỏ; lớp không còn buổi nào thì không có mục", () => {
    const done: TimetableEntry = { session_id: "x", class_id: "c-2", class_name: "Go", day_of_week: 3, date: "2026-12-02", start_time: "08:00", end_time: "09:00", status: "completed" };
    expect(buildClassOccurrences([done], [], RANGE).has("c-2")).toBe(false);
  });
});

describe("weeklySummaries", () => {
  it("gom thứ theo khung giờ (T2 đầu, CN cuối; khung có ngày sớm hơn đứng trước), bỏ lịch đã hết hiệu lực và buổi lẻ", () => {
    const map = weeklySummaries(
      [
        weekly({ day_of_week: 5 }),
        weekly({ schedule_id: "s-2", day_of_week: 1 }),
        weekly({ schedule_id: "s-3", day_of_week: 0, start_time: "08:00:00", end_time: "10:00:00" }),
        weekly({ schedule_id: "s-4", day_of_week: 2, effective_until: "2026-11-30" }),
        { ...weekly({ day_of_week: 4 }), session_id: "ss" },
      ],
      "2026-12-02",
    );
    expect(map.get("c-1")).toBe("T2, T6 · 19:00–21:00; CN · 08:00–10:00");
  });
});
