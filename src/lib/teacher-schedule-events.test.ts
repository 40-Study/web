/**
 * B-08/B-09: lịch giảng dạy phải thấy lịch lặp tuần và buổi học cụ thể của lớp, và vẽ đúng giờ kết thúc /
 * phòng đã lưu của buổi livestream (trước đây luôn +1 giờ).
 */

import { format } from "date-fns";
import { afterEach, describe, expect, it } from "vitest";
import type { LiveSession } from "@/services/live-session.service";
import type { TimetableEntry } from "@/types/class-schedule";
import {
  clampEndToStartDay,
  teacherScheduleClickTarget,
  liveScheduleUpdate,
  liveSessionToEvent,
  timetableEntriesToEvents,
  timetableSourceLabel,
  toVnWallClock,
  visibleDateRange,
  vnWallClockToIso,
} from "./teacher-schedule-events";

const hhmm = (iso: string) => format(new Date(iso), "HH:mm");

function live(over: Partial<LiveSession>): LiveSession {
  return {
    id: "ls1",
    title: "Live",
    description: "",
    host_id: "h",
    class_id: "c",
    room_name: "r",
    status: "scheduled",
    max_viewers: 100,
    is_recorded: false,
    settings: "{}",
    created_at: "2026-10-01T00:00:00+07:00",
    ...over,
  };
}

function entry(over: Partial<TimetableEntry>): TimetableEntry {
  return { class_name: "ReactJS K12", class_id: "c", day_of_week: 1, start_time: "19:00", end_time: "21:00", status: "active", ...over };
}

describe("liveSessionToEvent", () => {
  it("dùng giờ kết thúc dự kiến và phòng đã lưu thay vì mặc định 1 giờ", () => {
    const ev = liveSessionToEvent(
      live({ scheduled_at: "2026-10-05T14:00:00+07:00", scheduled_end_at: "2026-10-05T15:30:00+07:00", location: "Phòng 301" })
    );
    expect(new Date(ev.endTime).getTime() - new Date(ev.startTime).getTime()).toBe(90 * 60_000);
    expect(ev.location).toBe("Phòng 301");
    expect(ev.kind).toBe("livestream");
  });

  it("buổi cũ không có giờ kết thúc: vẽ 1 giờ; buổi đã kết thúc: dùng giờ kết thúc thật", () => {
    const old = liveSessionToEvent(live({ scheduled_at: "2026-10-05T14:00:00+07:00" }));
    expect(new Date(old.endTime).getTime() - new Date(old.startTime).getTime()).toBe(60 * 60_000);

    const ended = liveSessionToEvent(
      live({ status: "ended", scheduled_at: "2026-10-05T14:00:00+07:00", scheduled_end_at: "2026-10-05T15:00:00+07:00", ended_at: "2026-10-05T16:10:00+07:00" })
    );
    expect(new Date(ended.endTime).getTime() - new Date(ended.startTime).getTime()).toBe(130 * 60_000);
    expect(ended.status).toBe("completed");
  });

  it("giờ kết thúc không sau giờ bắt đầu không tạo khối âm", () => {
    const ev = liveSessionToEvent(live({ scheduled_at: "2026-10-05T14:00:00+07:00", scheduled_end_at: "2026-10-05T13:00:00+07:00" }));
    expect(new Date(ev.endTime).getTime()).toBeGreaterThan(new Date(ev.startTime).getTime());
  });
});

describe("liveSessionToEvent: buổi kéo qua nhiều ngày", () => {
  const dayOf = (iso: string) => format(new Date(iso), "yyyy-MM-dd");

  it("phòng mở rồi quên đóng (ended_at sau vài ngày) không vẽ khối nhiều ngày: dùng giờ dự kiến cùng ngày", () => {
    const ev = liveSessionToEvent(
      live({
        status: "ended",
        scheduled_at: "2026-11-30T13:23:00+07:00",
        scheduled_end_at: "2026-11-30T14:23:00+07:00",
        ended_at: "2026-12-02T09:00:00+07:00",
      })
    );
    expect(dayOf(ev.startTime)).toBe("2026-11-30");
    expect(hhmm(ev.endTime)).toBe("14:23");
    expect(dayOf(ev.endTime)).toBe("2026-11-30");
  });

  it("không có giờ dự kiến hợp lệ: vẽ 1 giờ từ giờ bắt đầu, vẫn trong ngày bắt đầu", () => {
    const ev = liveSessionToEvent(
      live({ status: "ended", scheduled_at: "2026-11-30T13:23:00+07:00", ended_at: "2026-12-02T09:00:00+07:00" })
    );
    expect(new Date(ev.endTime).getTime() - new Date(ev.startTime).getTime()).toBe(60 * 60_000);
  });

  it("bắt đầu sát nửa đêm: khối bị cắt ở 24:00 của ngày bắt đầu", () => {
    const ev = liveSessionToEvent(live({ scheduled_at: "2026-11-30T23:30:00+07:00" }));
    expect(dayOf(ev.startTime)).toBe("2026-11-30");
    expect(new Date(ev.endTime).getTime()).toBe(new Date(2026, 11 - 1, 30 + 1).getTime());
  });
});

describe("liveSessionToEvent: buổi dự kiến qua nửa đêm", () => {
  const overnight = live({ scheduled_at: "2026-12-03T22:00:00+07:00", scheduled_end_at: "2026-12-04T01:00:00+07:00" });

  it("vẽ 22:00-24:00 (không phải +1h) và giữ giờ kết thúc thật ở fullEndTime", () => {
    const ev = liveSessionToEvent(overnight);
    expect(hhmm(ev.startTime)).toBe("22:00");
    expect(new Date(ev.endTime).getTime()).toBe(new Date(2026, 11, 4).getTime());
    expect(ev.fullEndTime).toBeDefined();
    expect(format(new Date(ev.fullEndTime!), "yyyy-MM-dd HH:mm")).toBe("2026-12-04 01:00");
  });

  it("buổi trong ngày không có fullEndTime", () => {
    expect(liveSessionToEvent(live({ scheduled_at: "2026-12-03T14:00:00+07:00" })).fullEndTime).toBeUndefined();
  });

  it("đã kết thúc với ended_at quên đóng nhưng giờ dự kiến qua nửa đêm: dùng giờ dự kiến, cắt ở 24:00", () => {
    const ev = liveSessionToEvent({ ...overnight, status: "ended", ended_at: "2026-12-06T09:00:00+07:00" });
    expect(new Date(ev.endTime).getTime()).toBe(new Date(2026, 11, 4).getTime());
    expect(format(new Date(ev.fullEndTime!), "HH:mm")).toBe("01:00");
  });
});

describe("liveScheduleUpdate: không lưu giờ kết thúc đã bị cắt", () => {
  it("buổi qua nửa đêm: sửa form (kể cả giờ bắt đầu bị đổi) không gửi lại lịch", () => {
    const ev = liveSessionToEvent(live({ scheduled_at: "2026-12-03T22:00:00+07:00", scheduled_end_at: "2026-12-04T01:00:00+07:00" }));
    const form = { startTime: new Date(2026, 11, 3, 21, 0).toISOString(), endTime: ev.endTime };
    expect(liveScheduleUpdate(ev, form)).toEqual({});
  });

  it("buổi thường: chỉ gửi phần đổi; không đổi thì không gửi gì", () => {
    const ev = liveSessionToEvent(live({ scheduled_at: "2026-12-03T14:00:00+07:00", scheduled_end_at: "2026-12-03T15:00:00+07:00" }));
    expect(liveScheduleUpdate(ev, { startTime: ev.startTime, endTime: ev.endTime })).toEqual({});
    const moved = liveScheduleUpdate(ev, { startTime: ev.startTime, endTime: new Date(2026, 11, 3, 16, 0).toISOString() });
    expect(moved.scheduled_at).toBeUndefined();
    expect(moved.scheduled_end_at).toBe("2026-12-03T16:00:00+07:00");
  });
});

describe("clampEndToStartDay", () => {
  it("cắt giờ kết thúc ở ngày sau về 00:00 ngày đó, giữ nguyên giờ kết thúc cùng ngày", () => {
    const start = new Date(2026, 10, 30, 13, 0).toISOString();
    const sameDay = new Date(2026, 10, 30, 15, 0).toISOString();
    const nextDay = new Date(2026, 11, 2, 9, 0).toISOString();
    expect(clampEndToStartDay(start, sameDay)).toBe(sameDay);
    expect(clampEndToStartDay(start, nextDay)).toBe(new Date(2026, 11, 1).toISOString());
  });
});

describe("timetableEntriesToEvents", () => {
  it("lịch lặp tuần thành recurring event theo thứ, có giới hạn hiệu lực", () => {
    const [ev] = timetableEntriesToEvents([
      entry({ schedule_id: "sch1", day_of_week: 3, room: "Phòng 301", effective_from: "2026-09-01", effective_until: "2026-12-31" }),
    ]);
    expect(ev.kind).toBe("class-schedule");
    expect(ev.weekly).toEqual({ daysOfWeek: [3], startTime: "19:00", endTime: "21:00", startRecur: "2026-09-01", endRecur: "2027-01-01" });
    expect(ev.location).toBe("Phòng 301");
    expect(hhmm(ev.startTime)).toBe("19:00");
  });

  it("không có khoảng ngày: buổi ngoài lịch thành sự kiện một lần; buổi sinh từ lịch lặp bị lược (lịch lặp đã vẽ), không hiện đôi", () => {
    const events = timetableEntriesToEvents([
      entry({ session_id: "s1", date: "2026-10-05", start_time: "19:00", end_time: "20:30", topic: "Buổi 1" }),
      entry({ session_id: "s2", schedule_id: "sch1", date: "2026-10-12" }),
    ]);
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe("class-session");
    expect(events[0].title).toBe("ReactJS K12: Buổi 1");
    expect(format(new Date(events[0].startTime), "yyyy-MM-dd HH:mm")).toBe("2026-10-05 19:00");
    expect(hhmm(events[0].endTime)).toBe("20:30");
  });

  it("buổi cụ thể đang 'scheduled' mang cancelTarget; buổi đã xong/đang học, hoặc lịch của phụ huynh thì không", () => {
    const base = { session_id: "s1", date: "2026-10-05", start_time: "19:00", end_time: "20:30", class_id: "c9" };
    const [scheduled] = timetableEntriesToEvents([entry({ ...base, status: "scheduled" })]);
    expect(scheduled.cancelTarget).toEqual({ classId: "c9", sessionId: "s1", date: "2026-10-05", startTime: "19:00", personalClass: true });
    const [orgScheduled] = timetableEntriesToEvents([entry({ ...base, status: "scheduled", organization_id: "o1" })]);
    expect(orgScheduled.cancelTarget?.personalClass).toBe(false);
    for (const status of ["completed", "in_progress", "cancelled"]) {
      expect(timetableEntriesToEvents([entry({ ...base, status })])[0].cancelTarget).toBeUndefined();
    }
    expect(timetableEntriesToEvents([entry({ ...base, status: "scheduled" })], { audience: "family" })[0].cancelTarget).toBeUndefined();
  });

  it("nhận cả giờ dạng timestamp ISO (backend cũ) và bỏ mục không đọc được giờ", () => {
    const events = timetableEntriesToEvents([
      entry({ schedule_id: "a", start_time: "2026-09-02T19:00:00+07:00", end_time: "2026-09-02T21:00:00+07:00" }),
      entry({ schedule_id: "b", start_time: "rác", end_time: "21:00" }),
    ]);
    expect(events).toHaveLength(1);
    expect(events[0].weekly?.startTime).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("timetableEntriesToEvents: có khoảng ngày (buổi đã sửa giờ / đã huỷ)", () => {
  const range = { from: "2026-10-05", to: "2026-10-25" }; // thứ Hai 05, 12, 19
  const weekly = entry({ schedule_id: "sch1", day_of_week: 1, effective_from: "2026-09-01", effective_until: "2026-12-31" });
  const days = (events: ReturnType<typeof timetableEntriesToEvents>) =>
    events.map((e) => format(new Date(e.startTime), "yyyy-MM-dd HH:mm"));

  it("trải lịch lặp thành từng thứ Hai trong khoảng, đúng giờ lặp", () => {
    const events = timetableEntriesToEvents([weekly], { range });
    expect(days(events)).toEqual(["2026-10-05 19:00", "2026-10-12 19:00", "2026-10-19 19:00"]);
    expect(events.every((e) => e.kind === "class-schedule")).toBe(true);
  });

  it("buổi sinh từ lịch lặp đã SỬA GIỜ hiện theo giờ thật, ngày đó không còn giờ lặp gốc", () => {
    const events = timetableEntriesToEvents(
      [weekly, entry({ session_id: "s2", schedule_id: "sch1", date: "2026-10-12", start_time: "14:00", end_time: "15:30" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-05 19:00", "2026-10-12 14:00", "2026-10-19 19:00"]);
    expect(events.find((e) => e.id === "class-session-s2")?.kind).toBe("class-session");
  });

  it("buổi sinh từ lịch lặp đã HUỶ biến mất khỏi lịch, không hiện theo giờ lặp gốc", () => {
    const events = timetableEntriesToEvents([weekly], { range, cancelled: [{ schedule_id: "sch1", date: "2026-10-12" }] });
    expect(days(events)).toEqual(["2026-10-05 19:00", "2026-10-19 19:00"]);
  });

  it("buổi DỜI sang ngày khác trong tuần: hiện ở ngày mới, ngày gốc (cùng tuần) không còn bóng giờ lặp", () => {
    // thứ Hai 12/10 dời sang thứ Tư 14/10: backend chỉ trả buổi ở ngày mới, không báo ngày gốc.
    const events = timetableEntriesToEvents(
      [weekly, entry({ session_id: "s2", schedule_id: "sch1", date: "2026-10-14", day_of_week: 3, start_time: "19:00", end_time: "21:00" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-05 19:00", "2026-10-14 19:00", "2026-10-19 19:00"]);
  });

  it("lịch lặp Chủ nhật, buổi 11/10 dời sang thứ Hai 12/10: bỏ bóng 11/10, KHÔNG làm mất buổi lặp 18/10", () => {
    const sunday = entry({ schedule_id: "sch2", day_of_week: 0, effective_from: "2026-09-01", effective_until: "2026-12-31" });
    const events = timetableEntriesToEvents(
      [sunday, entry({ session_id: "s3", schedule_id: "sch2", date: "2026-10-12", day_of_week: 1, start_time: "19:00", end_time: "21:00" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-12 19:00", "2026-10-18 19:00", "2026-10-25 19:00"]);
  });

  it("dời qua ranh giới tuần, chiều ngược: lịch thứ Hai, buổi 12/10 dời sang Chủ nhật 11/10 → bỏ bóng 12/10, giữ 05/10 và 19/10", () => {
    const events = timetableEntriesToEvents(
      [weekly, entry({ session_id: "s4", schedule_id: "sch1", date: "2026-10-11", day_of_week: 0, start_time: "19:00", end_time: "21:00" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-05 19:00", "2026-10-11 19:00", "2026-10-19 19:00"]);
  });

  it("không chắc ngày gốc (lệch 3 ngày, hai ngày lặp cách 3 và 4): hiện cả bóng lẫn buổi thật thay vì ẩn nhầm", () => {
    const sunday = entry({ schedule_id: "sch2", day_of_week: 0, effective_from: "2026-09-01", effective_until: "2026-12-31" });
    // Thứ Năm 15/10: cách CN 11/10 là 4 ngày, cách CN 18/10 là 3 ngày. Có thể dời từ ngày nào cũng được.
    const events = timetableEntriesToEvents(
      [sunday, entry({ session_id: "s5", schedule_id: "sch2", date: "2026-10-15", day_of_week: 4, start_time: "19:00", end_time: "21:00" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-11 19:00", "2026-10-15 19:00", "2026-10-18 19:00", "2026-10-25 19:00"]);
  });

  it("buổi sinh từ lịch lặp ở đúng thứ của lịch (chỉ đổi giờ) không làm mất buổi của tuần khác", () => {
    const events = timetableEntriesToEvents(
      [weekly, entry({ session_id: "s2", schedule_id: "sch1", date: "2026-10-12", day_of_week: 1, start_time: "14:00", end_time: "15:30" })],
      { range },
    );
    expect(days(events).sort()).toEqual(["2026-10-05 19:00", "2026-10-12 14:00", "2026-10-19 19:00"]);
  });

  it("lịch lặp ngoài hiệu lực hoặc khác thứ không vẽ", () => {
    expect(timetableEntriesToEvents([{ ...weekly, effective_until: "2026-10-10" }], { range })).toHaveLength(1);
    expect(timetableEntriesToEvents([{ ...weekly, effective_from: "2026-10-20" }], { range })).toHaveLength(0);
    expect(timetableEntriesToEvents([{ ...weekly, day_of_week: 3 }], { range })).toHaveLength(3); // thứ Tư 07, 14, 21
  });
});

describe("giờ Việt Nam bất kể múi giờ trình duyệt", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it("livestream 14:00 giờ VN hiện 14:00 ở máy UTC và máy New York, như buổi lớp 'HH:MM'", () => {
    for (const tz of ["UTC", "America/New_York", "Asia/Ho_Chi_Minh"]) {
      process.env.TZ = tz;
      const ev = liveSessionToEvent(
        live({ scheduled_at: "2026-10-05T14:00:00+07:00", scheduled_end_at: "2026-10-05T15:30:00+07:00" }),
      );
      expect(format(new Date(ev.startTime), "yyyy-MM-dd HH:mm"), tz).toBe("2026-10-05 14:00");
      expect(format(new Date(ev.endTime), "HH:mm"), tz).toBe("15:30");
    }
  });

  it("gửi lên backend: giờ nhập trên form được ghi lại là giờ VN (+07:00), không theo múi giờ máy", () => {
    for (const tz of ["UTC", "America/New_York", "Asia/Ho_Chi_Minh"]) {
      process.env.TZ = tz;
      expect(vnWallClockToIso(new Date(2026, 9, 5, 14, 0, 0)), tz).toBe("2026-10-05T14:00:00+07:00");
    }
  });

  it("toVnWallClock là nghịch đảo của vnWallClockToIso", () => {
    process.env.TZ = "America/New_York";
    const instant = new Date("2026-10-05T14:00:00+07:00");
    expect(new Date(vnWallClockToIso(toVnWallClock(instant))).getTime()).toBe(instant.getTime());
  });
});

describe("visibleDateRange", () => {
  it("end loại trừ của FullCalendar thành ngày cuối gồm cả hai đầu", () => {
    expect(visibleDateRange(new Date(2026, 9, 5), new Date(2026, 9, 12))).toEqual({ from: "2026-10-05", to: "2026-10-11" });
  });
});

describe("nhãn nguồn lớp (cá nhân / tổ chức)", () => {
  it("lớp không có organization_id được ghi Cá nhân, lớp tổ chức ghi tên tổ chức", () => {
    expect(timetableSourceLabel({})).toBe("Cá nhân");
    expect(timetableSourceLabel({ organization_id: null })).toBe("Cá nhân");
    expect(timetableSourceLabel({ organization_id: "o1", organization_name: "Trung tâm A" })).toBe("Trung tâm A");
  });

  it("tổ chức đã xoá (còn id, mất tên) vẫn không bị ghi là Cá nhân", () => {
    expect(timetableSourceLabel({ organization_id: "o1" })).toBe("Tổ chức");
  });

  it("gắn nhãn cho lịch lặp, buổi trải theo khoảng ngày và buổi cụ thể", () => {
    const org = { organization_id: "o1", organization_name: "Trung tâm A" };
    const weekly = timetableEntriesToEvents([entry({ schedule_id: "s1", ...org })]);
    expect(weekly.map((e) => e.tag)).toEqual(["Trung tâm A"]);

    const expanded = timetableEntriesToEvents([entry({ schedule_id: "s1", effective_from: "2026-10-01" })], {
      range: { from: "2026-10-05", to: "2026-10-11" },
    });
    expect(expanded.length).toBeGreaterThan(0);
    expect(expanded.every((e) => e.tag === "Cá nhân")).toBe(true);

    const session = timetableEntriesToEvents([entry({ session_id: "x1", date: "2026-10-06", ...org })]);
    expect(session.map((e) => e.tag)).toEqual(["Trung tâm A"]);
  });
});

// Q5-PG-08: "Cá nhân" và "Bạn" không có nghĩa với phụ huynh xem lịch của con.
describe("audience: family", () => {
  it("không in 'Cá nhân'/'Bạn'; hiện tên giảng viên và tổ chức khi backend trả", () => {
    const [plain] = timetableEntriesToEvents([entry({ session_id: "x1", date: "2026-10-06" })], { audience: "family" });
    expect(plain.tag).toBeUndefined();
    expect(plain.teacher).toBeUndefined();

    const rich = entry({ session_id: "x2", date: "2026-10-06", organization_id: "o1", organization_name: "Trung tâm A", teacher_name: "Cô Lan" });
    const [withNames] = timetableEntriesToEvents([rich], { audience: "family" });
    expect(withNames.tag).toBe("Trung tâm A");
    expect(withNames.teacher).toBe("Cô Lan");
  });

  it("áp cho cả lịch lặp và buổi trải theo khoảng ngày; giảng viên vẫn thấy 'Bạn'", () => {
    const recurring = entry({ schedule_id: "s1", effective_from: "2026-10-01", teacher_name: "Cô Lan" });
    const [weekly] = timetableEntriesToEvents([recurring], { audience: "family" });
    expect(weekly.tag).toBeUndefined();
    expect(weekly.teacher).toBe("Cô Lan");
    const expanded = timetableEntriesToEvents([recurring], { audience: "family", range: { from: "2026-10-05", to: "2026-10-11" } });
    expect(expanded.length).toBeGreaterThan(0);
    expect(expanded.every((e) => e.tag === undefined && e.teacher === "Cô Lan")).toBe(true);

    const [teacherView] = timetableEntriesToEvents([recurring]);
    expect(teacherView.teacher).toBe("Bạn");
    expect(teacherView.tag).toBe("Cá nhân");
  });
});

// QA7 S7-06: lớp trong lịch của học viên không mang nhãn "Cá nhân" (đọc như ghi chú riêng của mình).
describe("audience: student", () => {
  it("không in 'Cá nhân'/'Bạn'; hiện tên tổ chức khi có; vẫn giữ cancelTarget như mặc định", () => {
    const base = { session_id: "x1", date: "2026-10-06", status: "scheduled" };
    const [plain] = timetableEntriesToEvents([entry(base)], { audience: "student" });
    expect(plain.tag).toBeUndefined();
    expect(plain.teacher).toBeUndefined();
    expect(plain.cancelTarget).toBeDefined();

    const [org] = timetableEntriesToEvents([entry({ ...base, organization_id: "o1", organization_name: "Trung tâm A" })], { audience: "student" });
    expect(org.tag).toBe("Trung tâm A");
  });
});

describe("teacherScheduleClickTarget", () => {
  it("buổi live đã kết thúc (có link bản ghi) mở chi tiết chỉ xem, không mở form sửa", () => {
    expect(teacherScheduleClickTarget({ kind: "livestream", recordingsUrl: "/rooms/s1/recordings" })).toBe("detail");
    expect(teacherScheduleClickTarget({ recordingsUrl: "/rooms/s1/recordings" })).toBe("detail");
  });
  it("buổi live chưa kết thúc mở form sửa; buổi của lớp mở chi tiết", () => {
    expect(teacherScheduleClickTarget({ kind: "livestream" })).toBe("edit");
    expect(teacherScheduleClickTarget({})).toBe("edit");
    expect(teacherScheduleClickTarget({ kind: "class-session" })).toBe("detail");
  });
});

describe("phòng live của buổi lớp", () => {
  it("buổi lớp cụ thể mang room khi mục có livestream_session_id; mục không có thì room vắng", () => {
    const base = { class_id: "c1", class_name: "Lớp A", day_of_week: 3, start_time: "19:00", end_time: "21:00", status: "scheduled", date: "2026-12-02" };
    const [withRoom, without] = timetableEntriesToEvents([
      { ...base, session_id: "s1", livestream_session_id: "room-1", livestream_status: "live" },
      { ...base, session_id: "s2", date: "2026-12-04" },
    ]);
    expect(withRoom.room).toEqual({ sessionId: "room-1", status: "live" });
    expect(without.room).toBeUndefined();
  });

  it("trường phòng bị OMIT (không phải null) và lịch lặp tuần không có phòng: không sinh room, không lỗi", () => {
    const entries = [
      // Buổi cụ thể: backend bỏ hẳn hai trường khi chưa có phòng.
      { class_id: "c1", class_name: "Lớp A", day_of_week: 3, start_time: "19:00", end_time: "21:00", status: "scheduled", date: "2026-12-02", session_id: "s1" },
      // Lịch lặp tuần: không bao giờ có phòng.
      { class_id: "c1", class_name: "Lớp A", day_of_week: 3, start_time: "19:00", end_time: "21:00", status: "scheduled", schedule_id: "w1" },
    ];
    expect("livestream_session_id" in entries[0]).toBe(false);
    const events = timetableEntriesToEvents(entries);
    expect(events).toHaveLength(2);
    expect(events.every((e) => e.room === undefined)).toBe(true);
  });
});

