import { describe, expect, it } from "vitest";
import { getWeekActiveFlags, getWeekStreakFlags } from "./streak-card";

describe("getWeekStreakFlags", () => {
  it("đánh dấu hôm nay và các ngày trước trong chuỗi khi đã học hôm nay", () => {
    // Hôm nay = T4 (index 2), chuỗi 2 ngày → T3, T4
    expect(getWeekStreakFlags(2, true, 2)).toEqual([false, true, true, false, false, false, false]);
  });

  it("đếm từ hôm qua khi chưa học hôm nay", () => {
    // Hôm nay = T5 (index 3), chuỗi 2 ngày, chưa học hôm nay → T3, T4
    expect(getWeekStreakFlags(2, false, 3)).toEqual([false, true, true, false, false, false, false]);
  });

  it("không tràn sang tuần trước", () => {
    expect(getWeekStreakFlags(10, true, 1)).toEqual([true, true, false, false, false, false, false]);
  });

  it("chuỗi 0 thì không ô nào sáng", () => {
    expect(getWeekStreakFlags(0, false, 4).some(Boolean)).toBe(false);
  });
});

describe("getWeekActiveFlags", () => {
  // Thứ Hai 07/12/2026: chuỗi kéo từ tuần trước nhưng tuần này chỉ có hôm nay là ngày học.
  const days = (active: string[], today: string) =>
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(new Date(`${today}T00:00:00Z`).getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10);
      return { date: d, active: active.includes(d) };
    });

  it("đã học hôm nay (T2): chỉ ô T2 sáng dù chuỗi dài hơn", () => {
    expect(getWeekActiveFlags(days(["2026-12-07", "2026-12-06", "2026-12-05"], "2026-12-07"), "2026-12-07")).toEqual([
      true, false, false, false, false, false, false,
    ]);
  });

  it("giữa tuần: tô đúng các ngày học thật, ngày chưa tới không sáng", () => {
    expect(getWeekActiveFlags(days(["2026-12-08", "2026-12-10"], "2026-12-10"), "2026-12-10")).toEqual([
      false, true, false, true, false, false, false,
    ]);
  });
});
