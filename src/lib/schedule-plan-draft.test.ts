import { describe, expect, it } from "vitest";
import {
  lessonOptions,
  patchRow,
  planEndDate,
  planStartDate,
  rowsFromProposal,
  toConfirmRequest,
  validateRows,
  validateSlots,
  type PlanRow,
} from "@/lib/schedule-plan-draft";
import type { ScheduleProposal } from "@/services/schedule-plan.service";

const lesson = (id: string, section = "Chương 1") => ({ id, title: `Bài ${id}`, section_id: "s", section_title: section });

const proposal: ScheduleProposal = {
  course_id: "c",
  start_date: "2026-12-07",
  end_date: "2026-12-10",
  lesson_count: 3,
  lessons_per_session: 2,
  session_count: 2,
  slots: [],
  sessions: [
    { session_number: 1, date: "2026-12-07", day_of_week: 1, start_time: "08:00:00", end_time: "10:00", lesson_id: "a", lessons: [lesson("a"), lesson("b")], conflict: false },
    { session_number: 2, date: "2026-12-10", day_of_week: 4, start_time: "18:00", end_time: "20:00", lesson_id: "c", lessons: [lesson("c", "Chương 2")], conflict: false },
  ],
};

const row = (date: string, start: string, end: string, lesson_id = ""): PlanRow => ({ key: date + start, date, start_time: start, end_time: end, lesson_id });

describe("schedule plan draft", () => {
  it("validates weekly slots: time order and same-day overlap only", () => {
    expect(
      validateSlots([
        { day_of_week: 1, start_time: "08:00", end_time: "10:00" },
        { day_of_week: 1, start_time: "09:00", end_time: "11:00" },
        { day_of_week: 2, start_time: "09:00", end_time: "11:00" },
        { day_of_week: 3, start_time: "10:00", end_time: "10:00" },
      ]),
    ).toEqual(["Trùng giờ với một khung khác cùng thứ", "Trùng giờ với một khung khác cùng thứ", null, "Giờ kết thúc 10:00 phải sau giờ bắt đầu 10:00 (tính theo 24 giờ)"]);
  });

  it("builds editable rows and the lesson list in course order", () => {
    expect(rowsFromProposal(proposal).map((r) => [r.date, r.start_time, r.lesson_id])).toEqual([
      ["2026-12-07", "08:00", "a"],
      ["2026-12-10", "18:00", "c"],
    ]);
    expect(lessonOptions(proposal).map((l) => l.id)).toEqual(["a", "b", "c"]);
  });

  it("flags past, pre-start and overlapping sessions", () => {
    const rows = [row("2026-12-01", "08:00", "09:00"), row("2026-12-05", "08:00", "09:00"), row("2026-12-08", "08:00", "09:00"), row("2026-12-08", "08:30", "10:00"), row("2026-12-09", "08:00", "10:00")];
    expect(validateRows(rows, "2026-12-07", "2026-12-03")).toEqual(["Ngày đã qua", "Trước ngày bắt đầu", "Trùng giờ với buổi khác", "Trùng giờ với buổi khác", null]);
  });

  it("flags a session today whose start time has already passed, but not later today or other days", () => {
    const rows = [row("2026-12-07", "08:00", "10:00"), row("2026-12-07", "15:07", "16:00"), row("2026-12-07", "18:00", "20:00"), row("2026-12-14", "08:00", "10:00")];
    const errors = validateRows(rows, "2026-12-07", "2026-12-07", "15:07");
    expect(errors[0]).toContain("Giờ đã qua");
    expect(errors[1]).toContain("Giờ đã qua");
    expect(errors.slice(2)).toEqual([null, null]);
    // Không truyền giờ hiện tại thì không xét giờ (giữ hành vi cũ cho nơi gọi khác).
    expect(validateRows(rows, "2026-12-07", "2026-12-07")).toEqual([null, null, null, null]);
  });

  it("blocks a proposed session that clashes with the teacher's timetable until its time changes", () => {
    const clashing: PlanRow = { ...row("2026-12-07", "18:00", "20:00"), conflict: true };
    expect(validateRows([clashing], "2026-12-07", "2026-12-03")).toEqual(["Trùng giờ một buổi bạn đang dạy, hãy đổi ngày hoặc giờ"]);
    expect(patchRow(clashing, { lesson_id: "a" }).conflict).toBe(true);
    const moved = patchRow(clashing, { start_time: "19:00" });
    expect(moved.conflict).toBe(false);
    expect(validateRows([moved], "2026-12-07", "2026-12-03")).toEqual([null]);
  });

  it("computes the date range from edited rows and drops empty lessons from the request", () => {
    const rows = [row("2026-12-14", "08:00", "10:00", "a"), row("2026-12-07", "08:00", "10:00")];
    expect([planStartDate(rows), planEndDate(rows)]).toEqual(["2026-12-07", "2026-12-14"]);
    expect(toConfirmRequest("2026-12-07", [], rows).sessions).toEqual([
      { date: "2026-12-14", start_time: "08:00", end_time: "10:00", lesson_id: "a" },
      { date: "2026-12-07", start_time: "08:00", end_time: "10:00", lesson_id: undefined },
    ]);
  });
});
