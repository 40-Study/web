/**
 * Lỗi "khối xanh dài" trên lịch tuần: sự kiện có giờ kéo qua nhiều ngày bị FullCalendar trải thành cột kín 00:00-24:00 ở
 * mọi ngày giữa, đè lên thẻ thật. Và màu thẻ phải khớp chú thích ở cột trái.
 */

import { describe, expect, it } from "vitest";
import { getEventColor } from "./calendar-event-card";
import { SCHEDULE_KINDS, SCHEDULE_KIND_COLOR } from "./schedule-kind-colors";
import { movedEnd, toFcEvents, type ScheduleEvent } from "./week-calendar-grid";

function ev(over: Partial<ScheduleEvent>): ScheduleEvent {
  return {
    id: "e1",
    title: "Buổi",
    startTime: new Date(2026, 10, 30, 13, 23).toISOString(),
    endTime: new Date(2026, 10, 30, 14, 23).toISOString(),
    type: "livestream",
    status: "upcoming",
    ...over,
  };
}

describe("toFcEvents: sự kiện nhiều ngày", () => {
  it("cắt giờ kết thúc về cuối ngày bắt đầu để không tạo cột kín qua nhiều ngày", () => {
    const [fc] = toFcEvents([ev({ endTime: new Date(2026, 11, 2, 9, 0).toISOString() })]);
    expect("end" in fc && fc.end).toBe(new Date(2026, 11, 1).toISOString());
  });

  it("sự kiện trong ngày giữ nguyên giờ; lịch lặp tuần không bị đổi", () => {
    const same = ev({});
    const [fc] = toFcEvents([same]);
    expect("end" in fc && fc.end).toBe(same.endTime);
    const [weekly] = toFcEvents([ev({ kind: "class-schedule", weekly: { daysOfWeek: [1], startTime: "19:00", endTime: "21:00" } })]);
    expect("daysOfWeek" in weekly && weekly.daysOfWeek).toEqual([1]);
    expect("end" in weekly).toBe(false);
  });
});

describe("getEventColor khớp chú thích", () => {
  it.each(SCHEDULE_KINDS.map((k) => [k.key, k.color] as const))("nguồn %s dùng màu chú thích %s", (kind, color) => {
    const status = ["completed", "upcoming"] as const;
    for (const s of status) {
      const e = ev({ kind: kind === "livestream" ? undefined : kind, status: s });
      expect(getEventColor(e).fc).toBe(color);
    }
  });

  it("buổi của lớp (tím) và thời khoá biểu (xanh ngọc) khác màu nhau", () => {
    const session = getEventColor(ev({ kind: "class-session", type: "video" }));
    const schedule = getEventColor(ev({ kind: "class-schedule", type: "video" }));
    expect(session.border).toBe("border-l-violet-600");
    expect(schedule.border).toBe("border-l-teal-600");
    expect(session.fc).toBe(SCHEDULE_KIND_COLOR["class-session"]);
  });

  it("buổi live đang diễn ra vẫn đỏ", () => {
    expect(getEventColor(ev({ status: "ongoing" })).fc).toBe("#ef4444");
  });
});

describe("buổi bị cắt ở 24:00 không được lưu giờ đã cắt", () => {
  const start = new Date(2026, 11, 3, 22, 0);
  const clipped = ev({
    startTime: start.toISOString(),
    endTime: new Date(2026, 11, 4).toISOString(),
    fullEndTime: new Date(2026, 11, 4, 1, 0).toISOString(),
  });

  it("không cho kéo giãn (durationEditable false); buổi thường vẫn kéo giãn được", () => {
    expect(toFcEvents([clipped])[0].durationEditable).toBe(false);
    expect(toFcEvents([ev({})])[0].durationEditable).toBe(true);
  });

  it("kéo dời giữ độ dài thật (3 giờ), không phải độ dài đã cắt (2 giờ)", () => {
    const newStart = new Date(2026, 11, 5, 10, 0);
    const displayedEnd = new Date(2026, 11, 5, 12, 0);
    expect(movedEnd(clipped, newStart, displayedEnd).getTime()).toBe(new Date(2026, 11, 5, 13, 0).getTime());
    expect(movedEnd(ev({}), newStart, displayedEnd)).toBe(displayedEnd);
  });
});

describe("ghi chú cá nhân", () => {
  it("có màu và loại riêng trong chú thích, khác hẳn tím của buổi học lớp", () => {
    const note = getEventColor(ev({ kind: "personal-note", type: "hybrid" }));
    expect(note.fc).toBe(SCHEDULE_KIND_COLOR["personal-note"]);
    expect(note.border).toBe("border-l-amber-600");
    expect(note.fc).not.toBe(SCHEDULE_KIND_COLOR["class-session"]);
  });
});
