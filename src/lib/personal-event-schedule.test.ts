import { describe, expect, it } from "vitest";
import {
  emptyPersonalEventForm,
  hasLockedTimes,
  isPersonalScheduleEvent,
  nextPersonalEventSlot,
  personalEventCreateDto,
  personalEventRange,
  personalEventToForm,
  personalEventIdOf,
  personalEventToScheduleEvents,
  personalEventUpdateDto,
  validatePersonalEventForm,
} from "./personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";

const event = (extra: Partial<PersonalEvent> = {}): PersonalEvent => ({
  id: "e1",
  user_id: "u1",
  title: "Nhắc tôi nộp báo cáo",
  start_time: "2026-12-05T20:00:00+07:00",
  end_time: "2026-12-05T21:00:00+07:00",
  is_all_day: false,
  created_at: "2026-12-04T00:00:00Z",
  updated_at: "2026-12-04T00:00:00Z",
  ...extra,
});

describe("personal events on the schedule", () => {
  it("range covers the whole visible days in Vietnam time", () => {
    expect(personalEventRange({ from: "2026-11-30", to: "2026-12-06" })).toEqual({
      start: "2026-11-30T00:00:00+07:00",
      end: "2026-12-06T23:59:59+07:00",
    });
  });

  it("maps to a personal-note event whose local fields are the Vietnam wall clock, whatever the browser zone", () => {
    const mapped = personalEventToScheduleEvents(event(), new Date("2026-12-01T00:00:00Z"))[0];
    expect(isPersonalScheduleEvent(mapped)).toBe(true);
    expect(mapped.tag).toBe("Việc riêng");
    expect(mapped.status).toBe("upcoming");
    const start = new Date(mapped.startTime);
    expect([start.getFullYear(), start.getMonth() + 1, start.getDate(), start.getHours(), start.getMinutes()]).toEqual([2026, 12, 5, 20, 0]);
  });

  it("past events are completed; a missing or inverted end falls back to one hour", () => {
    const past = personalEventToScheduleEvents(event(), new Date("2026-12-10T00:00:00Z"))[0];
    expect(past.status).toBe("completed");
    const inverted = personalEventToScheduleEvents(event({ end_time: "2026-12-05T19:00:00+07:00" }), new Date("2026-12-01T00:00:00Z"))[0];
    expect(new Date(inverted.endTime).getTime() - new Date(inverted.startTime).getTime()).toBe(3_600_000);
  });

  const hm = (iso: string) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  it("an event crossing midnight is drawn on both days and keeps one record id", () => {
    const segs = personalEventToScheduleEvents(event({ end_time: "2026-12-06T01:00:00+07:00" }), new Date("2026-12-01T00:00:00Z"));
    expect(segs.map((s) => [hm(s.startTime), hm(s.endTime)])).toEqual([
      ["12/5 20:00", "12/6 00:00"],
      ["12/6 00:00", "12/6 01:00"],
    ]);
    expect(segs.map((s) => personalEventIdOf(s.id))).toEqual(["e1", "e1"]);
    expect(new Set(segs.map((s) => s.id)).size).toBe(2);
    expect(hasLockedTimes(event({ end_time: "2026-12-06T01:00:00+07:00" }))).toBe(true);
  });

  it("a three-day event covers every day; ending exactly at midnight adds no empty day", () => {
    const three = personalEventToScheduleEvents(
      event({ start_time: "2026-12-05T20:00:00+07:00", end_time: "2026-12-07T10:00:00+07:00" }),
      new Date("2026-12-01T00:00:00Z")
    );
    expect(three.map((s) => [hm(s.startTime), hm(s.endTime)])).toEqual([
      ["12/5 20:00", "12/6 00:00"],
      ["12/6 00:00", "12/7 00:00"],
      ["12/7 00:00", "12/7 10:00"],
    ]);
    const midnight = personalEventToScheduleEvents(event({ end_time: "2026-12-06T00:00:00+07:00" }), new Date("2026-12-01T00:00:00Z"));
    expect(midnight).toHaveLength(1);
  });

  it("an absurdly long event is capped; the cap counts from the visible week, so an old event still shows there", () => {
    const long = event({ start_time: "2025-01-05T20:00:00+07:00", end_time: "2027-12-05T10:00:00+07:00" });
    expect(personalEventToScheduleEvents(long, new Date("2026-12-01T00:00:00Z")).length).toBeLessThanOrEqual(62);
    const week = personalEventToScheduleEvents(long, new Date("2026-12-01T00:00:00Z"), { from: "2026-11-30", to: "2026-12-06" });
    expect(week.map((s) => hm(s.startTime).split(" ")[0])).toEqual(["11/30", "12/1", "12/2", "12/3", "12/4", "12/5", "12/6"]);
    expect(new Set(week.map((s) => s.id)).size).toBe(7);
    expect(week.every((s) => personalEventIdOf(s.id) === "e1")).toBe(true);
  });

  it("a visible range after the event end draws nothing", () => {
    expect(personalEventToScheduleEvents(event(), new Date("2026-12-01T00:00:00Z"), { from: "2026-12-07", to: "2026-12-13" })).toEqual([]);
  });

  it("default slot: next full hour today (Vietnam wall clock); from 22:00 it opens tomorrow 08:00 so start < end", () => {
    const day = (h: number, m = 0) => new Date(2026, 11, 4, h, m);
    expect(nextPersonalEventSlot(day(10, 20))).toEqual({ date: day(10, 20), hour: 11 });
    expect(nextPersonalEventSlot(day(21, 59)).hour).toBe(22);
    for (const late of [day(22, 0), day(22, 30), day(23, 15)]) {
      const slot = nextPersonalEventSlot(late);
      expect(slot.hour).toBe(8);
      expect(slot.date.getDate()).toBe(5);
      const form = emptyPersonalEventForm(slot.date, slot.hour);
      expect([form.date, form.start, form.end]).toEqual(["2026-12-05", "08:00", "09:00"]);
      expect(validatePersonalEventForm({ ...form, title: "x" }, false)).toBeNull();
    }
  });

  it("picking the 23:00 grid cell never gives start = end", () => {
    const form = emptyPersonalEventForm(new Date(2026, 11, 4), 23);
    expect([form.start, form.end]).toEqual(["23:00", "23:59"]);
    expect(validatePersonalEventForm({ ...form, title: "x" }, false)).toBeNull();
  });

  it("a dragged range keeps its own end time instead of start + 1h", () => {
    const form = emptyPersonalEventForm(new Date(2026, 11, 8), 14, "15:30");
    expect([form.start, form.end]).toEqual(["14:00", "15:30"]);
  });

  it("edit form reads Vietnam time back; the update dto sends RFC3339 +07:00 and clears emptied text", () => {
    const form = personalEventToForm(event({ location: "Phòng A", description: "x" }));
    expect(form).toMatchObject({ date: "2026-12-05", start: "20:00", end: "21:00", location: "Phòng A", reminder: "0" });
    const dto = personalEventUpdateDto({ ...form, title: " Đổi tên ", description: "", location: "" }, false);
    expect(dto).toMatchObject({
      title: "Đổi tên",
      description: "",
      location: "",
      start_time: "2026-12-05T20:00:00+07:00",
      end_time: "2026-12-05T21:00:00+07:00",
    });
  });

  it("locked times (all-day / multi-day) are never sent", () => {
    const dto = personalEventUpdateDto(personalEventToForm(event()), true);
    expect(dto).not.toHaveProperty("start_time");
    expect(dto).not.toHaveProperty("end_time");
    expect(hasLockedTimes(event({ is_all_day: true }))).toBe(true);
  });

  it("create dto drops empty text and defaults to a 15 minute reminder form", () => {
    const form = { ...emptyPersonalEventForm(new Date(2026, 11, 5), 9), title: "Họp phụ huynh" };
    expect(form.reminder).toBe("15");
    const dto = personalEventCreateDto(form);
    expect(dto).toEqual({
      title: "Họp phụ huynh",
      start_time: "2026-12-05T09:00:00+07:00",
      end_time: "2026-12-05T10:00:00+07:00",
      is_all_day: false,
      reminder_minutes: 15,
    });
  });

  it("validates title and time order", () => {
    const base = { ...emptyPersonalEventForm(new Date(2026, 11, 5), 9), title: "x" };
    expect(validatePersonalEventForm({ ...base, title: " " }, false)).toBe("Nhập tiêu đề.");
    expect(validatePersonalEventForm({ ...base, end: "08:00" }, false)).toBe("Giờ kết thúc phải sau giờ bắt đầu.");
    expect(validatePersonalEventForm({ ...base, end: "08:00" }, true)).toBeNull();
    expect(validatePersonalEventForm(base, false)).toBeNull();
  });
});
