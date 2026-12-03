import { describe, expect, it } from "vitest";
import {
  canJoinNow,
  classRoomEntry,
  formatStartsIn,
  liveRoomEntry,
  liveRoomEntryNote,
  liveSessionRoomEntry,
  liveStartLabel,
  startTimeSentence,
  weekdayDayMonth,
} from "./live-session-countdown";

// 10:00 giờ VN thứ Tư 02/12/2026.
const NOW = new Date("2026-12-02T03:00:00Z");
const scheduled = (iso: string) => ({ status: "scheduled" as const, scheduled_at: iso });

describe("formatStartsIn", () => {
  it("giờ + phút, chỉ phút, chỉ giờ, dưới 1 phút", () => {
    expect(formatStartsIn(6 * 3_600_000 + 20 * 60_000)).toBe("6 giờ 20 phút");
    expect(formatStartsIn(45 * 60_000)).toBe("45 phút");
    expect(formatStartsIn(2 * 3_600_000)).toBe("2 giờ");
    expect(formatStartsIn(30_000)).toBe("dưới 1 phút");
  });
});

describe("liveStartLabel", () => {
  it("trong 24 giờ: đếm ngược theo giờ + phút", () => {
    expect(liveStartLabel(scheduled("2026-12-02T16:20:00+07:00"), NOW)).toBe("Bắt đầu sau 6 giờ 20 phút");
    expect(liveStartLabel(scheduled("2026-12-02T10:45:00+07:00"), NOW)).toBe("Bắt đầu sau 45 phút");
    // Đúng 24 giờ vẫn đếm ngược; hơn 24 giờ thì ghi mốc.
    expect(liveStartLabel(scheduled("2026-12-03T10:00:00+07:00"), NOW)).toBe("Bắt đầu sau 24 giờ");
  });

  it("xa hơn 24 giờ: ghi thứ + ngày + giờ theo giờ VN (không lệch múi giờ)", () => {
    expect(liveStartLabel(scheduled("2026-12-04T20:30:00+07:00"), NOW)).toBe("Bắt đầu T6 04/12 20:30");
    // 23:30 UTC ngày 04/12 là 06:30 ngày 05/12 giờ VN.
    expect(liveStartLabel(scheduled("2026-12-04T23:30:00Z"), NOW)).toBe("Bắt đầu T7 05/12 06:30");
  });

  it("đã quá giờ mà chưa bắt đầu; không có giờ; buổi không còn 'scheduled' thì không có nhãn", () => {
    expect(liveStartLabel(scheduled("2026-12-02T09:00:00+07:00"), NOW)).toBe("Đã đến giờ · chờ giảng viên bắt đầu");
    expect(liveStartLabel({ status: "scheduled" }, NOW)).toBe("Chưa có giờ bắt đầu");
    expect(liveStartLabel({ status: "live", scheduled_at: "2026-12-02T10:00:00+07:00" }, NOW)).toBeNull();
    expect(liveStartLabel({ status: "ended", scheduled_at: "2026-11-01T10:00:00+07:00" }, NOW)).toBeNull();
  });
});

describe("startTimeSentence", () => {
  it("hôm nay / ngày mai / ngày khác theo ngày VN, kể cả sát nửa đêm", () => {
    expect(startTimeSentence("2026-12-02T22:00:00+07:00", NOW)).toBe("Buổi học bắt đầu lúc 22:00 hôm nay.");
    expect(startTimeSentence("2026-12-03T08:00:00+07:00", NOW)).toBe("Buổi học bắt đầu lúc 08:00 ngày mai.");
    expect(startTimeSentence("2026-12-04T20:30:00+07:00", NOW)).toBe("Buổi học bắt đầu lúc 20:30 T6 04/12.");
    // 23:30 giờ VN vẫn là hôm nay; 00:30 hôm sau (17:30 UTC) là ngày mai so với 10:00 hôm nay.
    expect(startTimeSentence("2026-12-02T23:30:00+07:00", NOW)).toContain("hôm nay");
    expect(startTimeSentence("2026-12-02T17:30:00Z", NOW)).toBe("Buổi học bắt đầu lúc 00:30 ngày mai.");
  });

  it("không có hoặc sai giờ: null", () => {
    expect(startTimeSentence(undefined, NOW)).toBeNull();
    expect(startTimeSentence("khong-phai-gio", NOW)).toBeNull();
  });
});

describe("weekdayDayMonth", () => {
  it("Chủ nhật là CN", () => {
    expect(weekdayDayMonth(new Date("2026-12-06T05:00:00Z"))).toBe("CN 06/12");
  });
});

describe("canJoinNow", () => {
  it("live: luôn; scheduled: từ 15 phút trước giờ bắt đầu và cả khi quá giờ; còn xa hơn: không", () => {
    expect(canJoinNow({ status: "live", scheduled_at: "2026-12-05T10:00:00+07:00" }, NOW)).toBe(true);
    expect(canJoinNow(scheduled("2026-12-02T10:15:00+07:00"), NOW)).toBe(true); // đúng 15 phút
    expect(canJoinNow(scheduled("2026-12-02T10:16:00+07:00"), NOW)).toBe(false);
    expect(canJoinNow(scheduled("2026-12-02T08:00:00+07:00"), NOW)).toBe(true); // quá giờ chưa mở
    expect(canJoinNow({ status: "scheduled" }, NOW)).toBe(false);
  });

  it("buổi đã kết thúc hoặc đã huỷ: không", () => {
    expect(canJoinNow({ status: "ended", scheduled_at: "2026-12-02T09:00:00+07:00" }, NOW)).toBe(false);
    expect(canJoinNow({ status: "cancelled", scheduled_at: "2026-12-02T09:00:00+07:00" }, NOW)).toBe(false);
  });
});

describe("liveRoomEntry (một quy tắc vào phòng cho mọi nơi)", () => {
  // Giờ tường: buổi 12:40-12:50 ngày 03/12/2026 (như buổi "test 2" của báo lỗi).
  const start = new Date(2026, 11, 3, 12, 40);
  const end = new Date(2026, 11, 3, 12, 50);
  const at = (h: number, m: number) => new Date(2026, 11, 3, h, m);

  it("scheduled: trước T-15 là 'opens-at'; từ T-15 tới kết thúc + 15 vào được và chờ giáo viên; sau đó không", () => {
    expect(liveRoomEntry({ status: "scheduled", start, end }, at(12, 24))).toEqual({ kind: "opens-at", opensAt: at(12, 25) });
    expect(liveRoomEntry({ status: "scheduled", start, end }, at(12, 25))).toEqual({ kind: "join", waitingForHost: true });
    expect(liveRoomEntry({ status: "scheduled", start, end }, at(13, 5))).toEqual({ kind: "join", waitingForHost: true });
    expect(liveRoomEntry({ status: "scheduled", start, end }, at(13, 6))).toEqual({ kind: "none" });
  });

  it("live luôn vào được (kể cả quá giờ); ended/cancelled không bao giờ", () => {
    expect(liveRoomEntry({ status: "live", start, end }, at(15, 0))).toEqual({ kind: "join", waitingForHost: false });
    expect(liveRoomEntry({ status: "ended", start, end }, at(12, 45))).toEqual({ kind: "none" });
    expect(liveRoomEntry({ status: "cancelled", start, end }, at(12, 30))).toEqual({ kind: "none" });
  });

  it("không biết giờ kết thúc: scheduled vẫn vào được khi quá giờ (backend không chặn phía sau)", () => {
    expect(liveRoomEntry({ status: "scheduled", start }, at(18, 0)).kind).toBe("join");
    expect(liveRoomEntry({ status: "scheduled", start: null }, at(12, 30))).toEqual({ kind: "none" });
  });

  it("buổi lớp: chưa có phòng thì chỉ báo giờ mở (tới giờ mà chưa có phòng: không có lối vào); phòng thiếu trạng thái = scheduled", () => {
    expect(classRoomEntry(undefined, start, end, at(12, 0)).kind).toBe("opens-at");
    expect(classRoomEntry(undefined, start, end, at(12, 30))).toEqual({ kind: "none" });
    expect(classRoomEntry({ sessionId: "r1" }, start, end, at(12, 30))).toEqual({ kind: "join", waitingForHost: true });
    expect(classRoomEntry({ sessionId: "r1", status: "live" }, start, end, at(12, 30))).toEqual({ kind: "join", waitingForHost: false });
  });

  it("nhãn: 'Phòng mở lúc HH:mm' (thêm ngày nếu không phải hôm nay), 'Chờ giáo viên bắt đầu', live thì không nhãn", () => {
    expect(liveRoomEntryNote({ kind: "opens-at", opensAt: at(12, 25) }, at(9, 0))).toBe("Phòng mở lúc 12:25");
    expect(liveRoomEntryNote({ kind: "opens-at", opensAt: new Date(2026, 11, 5, 8, 45) }, at(9, 0))).toBe("Phòng mở lúc 08:45 05/12");
    expect(liveRoomEntryNote({ kind: "join", waitingForHost: true }, at(12, 30))).toBe("Chờ giáo viên bắt đầu");
    expect(liveRoomEntryNote({ kind: "join", waitingForHost: false }, at(12, 30))).toBeNull();
    expect(liveRoomEntryNote({ kind: "none" }, at(12, 30))).toBeNull();
  });

  it("phiên live (giờ ISO thật) quy về giờ VN: nhãn giờ mở phòng đúng giờ Việt Nam", () => {
    // NOW = 10:00 VN 02/12; buổi 11:00 VN -> mở phòng 10:45 VN.
    const entry = liveSessionRoomEntry({ status: "scheduled", scheduled_at: "2026-12-02T04:00:00Z", scheduled_end_at: "2026-12-02T05:00:00Z" }, NOW);
    expect(entry.kind).toBe("opens-at");
    expect(liveRoomEntryNote(entry, new Date(2026, 11, 2, 10, 0))).toBe("Phòng mở lúc 10:45");
    // Quá giờ kết thúc + 15 mà vẫn scheduled: không còn nút.
    expect(canJoinNow({ status: "scheduled", scheduled_at: "2026-12-02T09:00:00+07:00", scheduled_end_at: "2026-12-02T09:30:00+07:00" }, NOW)).toBe(false);
  });
});
