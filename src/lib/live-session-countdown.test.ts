import { describe, expect, it } from "vitest";
import { canJoinNow, formatStartsIn, liveStartLabel, startTimeSentence, weekdayDayMonth } from "./live-session-countdown";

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
  it("live: luôn; scheduled: từ 10 phút trước giờ bắt đầu và cả khi quá giờ; còn xa hơn: không", () => {
    expect(canJoinNow({ status: "live", scheduled_at: "2026-12-05T10:00:00+07:00" }, NOW)).toBe(true);
    expect(canJoinNow(scheduled("2026-12-02T10:10:00+07:00"), NOW)).toBe(true); // đúng 10 phút
    expect(canJoinNow(scheduled("2026-12-02T10:11:00+07:00"), NOW)).toBe(false);
    expect(canJoinNow(scheduled("2026-12-02T08:00:00+07:00"), NOW)).toBe(true); // quá giờ chưa mở
    expect(canJoinNow({ status: "scheduled" }, NOW)).toBe(false);
  });

  it("buổi đã kết thúc hoặc đã huỷ: không", () => {
    expect(canJoinNow({ status: "ended", scheduled_at: "2026-12-02T09:00:00+07:00" }, NOW)).toBe(false);
    expect(canJoinNow({ status: "cancelled", scheduled_at: "2026-12-02T09:00:00+07:00" }, NOW)).toBe(false);
  });
});
