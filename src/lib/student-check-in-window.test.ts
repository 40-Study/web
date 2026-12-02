import { describe, expect, it } from "vitest";
import { CHECK_IN_OPENS_BEFORE_MINUTES, checkInHint, checkInWindow, vnWallClockAt } from "@/lib/student-check-in-window";

// Giờ tường VN của buổi 19:00–21:00 ngày 02/12/2026 (đồng hồ ghim qua tham số `now`).
const start = new Date(2026, 11, 2, 19, 0);
const end = new Date(2026, 11, 2, 21, 0);
const at = (h: number, m = 0) => new Date(2026, 11, 2, h, m);

describe("checkInWindow", () => {
  it("trước cửa sổ: chưa mời check-in, trả giờ mở", () => {
    const state = checkInWindow({ start, end }, at(15, 30));
    expect(state).toEqual({ kind: "not-yet", opensAt: new Date(start.getTime() - CHECK_IN_OPENS_BEFORE_MINUTES * 60_000) });
  });

  it("mở đúng 30 phút trước giờ học; sau giờ kết thúc vẫn check-in muộn tới hết ngày; sang ngày sau thì đóng", () => {
    expect(checkInWindow({ start, end }, at(18, 29)).kind).toBe("not-yet");
    expect(checkInWindow({ start, end }, at(18, 30)).kind).toBe("open");
    expect(checkInWindow({ start, end }, at(20, 59)).kind).toBe("open");
    expect(checkInWindow({ start, end }, at(21, 0)).kind).toBe("late");
    expect(checkInWindow({ start, end }, at(23, 59)).kind).toBe("late");
    expect(checkInWindow({ start, end }, new Date(2026, 11, 3, 0, 0)).kind).toBe("closed");
  });

  it("đã check-in thì mời check-out, đã check-out thì xong (kể cả sau giờ học)", () => {
    expect(checkInWindow({ start, end, checkedInAt: "2026-12-02T12:05:00Z" }, at(19, 10)).kind).toBe("checked-in");
    expect(checkInWindow({ start, end, checkedInAt: "x", checkedOutAt: "y" }, at(22, 0)).kind).toBe("done");
  });

  it("buổi đã kết thúc hoặc bị huỷ thì không còn hành động", () => {
    expect(checkInWindow({ start, end, sessionStatus: "completed" }, at(19, 30)).kind).toBe("closed");
    expect(checkInWindow({ start, end, sessionStatus: "cancelled" }, at(19, 30)).kind).toBe("closed");
  });
});

describe("checkInHint / vnWallClockAt", () => {
  it("câu chữ chung cho mọi trang; có nút thì không có chữ", () => {
    expect(checkInHint({ kind: "not-yet", opensAt: new Date(2026, 11, 2, 18, 30) })).toBe("Mở check-in lúc 18:30");
    expect(checkInHint({ kind: "done" })).toBe("Đã điểm danh");
    expect(checkInHint({ kind: "closed" })).toBe("Đã hết giờ check-in");
    expect(checkInHint({ kind: "open" })).toBeNull();
    expect(checkInHint({ kind: "late" })).toBeNull();
    expect(checkInHint({ kind: "checked-in" })).toBeNull();
  });

  it("ngày + giờ của lịch thành giờ tường VN, nhận cả ngày dạng ISO có giờ", () => {
    expect(vnWallClockAt("2026-12-02", "19:00")).toEqual(new Date(2026, 11, 2, 19, 0));
    expect(vnWallClockAt("2026-12-02T00:00:00+07:00", "08:30:00")).toEqual(new Date(2026, 11, 2, 8, 30));
  });
});
