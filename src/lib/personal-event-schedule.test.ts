import { describe, expect, it } from "vitest";
import {
  emptyPersonalEventForm,
  hasLockedTimes,
  isPersonalScheduleEvent,
  personalEventCreateDto,
  personalEventRange,
  personalEventToForm,
  personalEventToScheduleEvent,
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
    const mapped = personalEventToScheduleEvent(event(), new Date("2026-12-01T00:00:00Z"));
    expect(isPersonalScheduleEvent(mapped)).toBe(true);
    expect(mapped.tag).toBe("Việc riêng");
    expect(mapped.status).toBe("upcoming");
    const start = new Date(mapped.startTime);
    expect([start.getFullYear(), start.getMonth() + 1, start.getDate(), start.getHours(), start.getMinutes()]).toEqual([2026, 12, 5, 20, 0]);
  });

  it("past events are completed; a missing or inverted end falls back to one hour", () => {
    const past = personalEventToScheduleEvent(event(), new Date("2026-12-10T00:00:00Z"));
    expect(past.status).toBe("completed");
    const inverted = personalEventToScheduleEvent(event({ end_time: "2026-12-05T19:00:00+07:00" }), new Date("2026-12-01T00:00:00Z"));
    expect(new Date(inverted.endTime).getTime() - new Date(inverted.startTime).getTime()).toBe(3_600_000);
  });

  it("an event crossing midnight is drawn to 24:00 and keeps its real end", () => {
    const mapped = personalEventToScheduleEvent(event({ end_time: "2026-12-06T01:00:00+07:00" }), new Date("2026-12-01T00:00:00Z"));
    expect(mapped.fullEndTime).toBeTruthy();
    expect(hasLockedTimes(event({ end_time: "2026-12-06T01:00:00+07:00" }))).toBe(true);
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
