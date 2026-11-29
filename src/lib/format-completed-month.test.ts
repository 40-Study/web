import { describe, expect, it } from "vitest";
import { formatCompletedMonth } from "./format-completed-month";

describe("formatCompletedMonth (S5-08)", () => {
  it("'Hoàn thành tháng 10/2026', không còn 'thg'", () => {
    const out = formatCompletedMonth(new Date(2026, 9, 8).toISOString());
    expect(out).toBe("Hoàn thành tháng 10/2026");
    expect(out).not.toContain("thg");
  });

  it("nhận cả Date (trang hồ sơ) và cho cùng một định dạng với chuỗi ISO", () => {
    const d = new Date(2026, 9, 8);
    expect(formatCompletedMonth(d)).toBe(formatCompletedMonth(d.toISOString()));
    expect(formatCompletedMonth(new Date("không phải ngày"))).toBe("");
  });

  // Review 29/11 #8: getMonth() theo múi giờ trình duyệt. Đổi TZ của tiến trình sang UTC để mốc 01:00 giờ VN ngày 1/11
  // (= 18:00 UTC 31/10) phân biệt được cách đọc theo giờ máy và theo giờ VN, chạy ở máy nào cũng như nhau.
  it("tháng theo giờ Việt Nam, không theo múi giờ máy", () => {
    const savedTz = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      expect(formatCompletedMonth("2026-10-31T18:00:00Z")).toBe("Hoàn thành tháng 11/2026");
      expect(formatCompletedMonth("2026-12-31T17:30:00Z")).toBe("Hoàn thành tháng 1/2027");
    } finally {
      if (savedTz === undefined) delete process.env.TZ;
      else process.env.TZ = savedTz;
    }
  });

  it("thiếu hoặc không hợp lệ -> chuỗi rỗng", () => {
    expect(formatCompletedMonth(undefined)).toBe("");
    expect(formatCompletedMonth("không phải ngày")).toBe("");
  });
});
