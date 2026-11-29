/** Buổi để xin phép vắng: ghép lịch sắp tới + tuần này, bỏ buổi huỷ, trùng id; "đã diễn ra" theo giờ VN (CI chạy UTC). */
import { describe, expect, it } from "vitest";
import { absenceSessionLabel, buildAbsenceSessionOptions } from "./child-absence-sessions";

const upcoming = [
  { id: "s2", class_id: "k1", class_name: "Toán 9A", session_number: 4, date: "2026-12-02T00:00:00Z", start_time: "08:00:00", end_time: "09:30:00" },
];
const timetable = [
  { session_id: "s1", class_id: "k1", class_name: "Toán 9A", day_of_week: 1, date: "2026-11-30", start_time: "19:00", end_time: "20:30", status: "scheduled" },
  { session_id: "s2", class_id: "k1", class_name: "Toán 9A", day_of_week: 3, date: "2026-12-02", start_time: "08:00", end_time: "09:30", status: "scheduled" },
  { session_id: "s3", class_id: "k1", class_name: "Toán 9A", day_of_week: 4, date: "2026-12-03", start_time: "08:00", end_time: "09:30", status: "cancelled" },
  { class_id: "k1", class_name: "Lịch tuần không có buổi", day_of_week: 5, start_time: "08:00", end_time: "09:30", status: "scheduled" },
];

describe("buildAbsenceSessionOptions", () => {
  it("ghép, bỏ trùng + buổi huỷ + dòng không có session_id, sắp theo ngày giờ", () => {
    const opts = buildAbsenceSessionOptions(upcoming, timetable, new Date("2026-11-29T05:00:00Z"));
    expect(opts.map((o) => o.id)).toEqual(["s1", "s2"]);
    expect(opts[1].sessionNumber).toBe(4);
    expect(opts[1].date).toBe("2026-12-02");
  });

  it("19:00 giờ VN ngày 30/11 = 12:00 UTC: 12:30 UTC đã diễn ra, 11:30 UTC thì chưa", () => {
    expect(buildAbsenceSessionOptions([], timetable, new Date("2026-11-30T12:30:00Z"))[0].isPast).toBe(true);
    expect(buildAbsenceSessionOptions([], timetable, new Date("2026-11-30T11:30:00Z"))[0].isPast).toBe(false);
  });

  it("nhãn tiếng Việt có ngày, giờ, lớp, số buổi", () => {
    const [, s2] = buildAbsenceSessionOptions(upcoming, timetable, new Date("2026-11-29T05:00:00Z"));
    expect(absenceSessionLabel(s2)).toBe("02/12/2026 · 08:00–09:30 · Toán 9A · Buổi 4");
  });
});
