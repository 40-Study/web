import { describe, expect, it } from "vitest";
import { buildTimelinePoints } from "./class-pulse-timeline";

const bin = (bin_start_sec: number, focused: number, learners: number) => ({
  bin_start_sec,
  learners,
  focused,
  drifting: 0,
  distracted: learners - focused,
});

describe("buildTimelinePoints", () => {
  it("tính tỉ lệ tập trung theo ô và gắn nhãn mm:ss", () => {
    const points = buildTimelinePoints([bin(0, 3, 4), bin(30, 4, 4), bin(90, 1, 3)]);
    expect(points.map((p) => [p.label, p.focusedPct, p.focused, p.learners])).toEqual([
      ["00:00", 75, 3, 4],
      ["00:30", 100, 4, 4],
      ["01:30", 33, 1, 3],
    ]);
  });

  it("sắp theo thời gian và bỏ ô không có học sinh", () => {
    const points = buildTimelinePoints([bin(60, 1, 1), bin(30, 0, 0), bin(0, 0, 2)]);
    expect(points.map((p) => [p.startSec, p.focusedPct])).toEqual([
      [0, 0],
      [60, 100],
    ]);
  });

  it("ô trùng giờ bắt đầu thì lấy bản sau cùng", () => {
    expect(buildTimelinePoints([bin(0, 1, 4), bin(0, 4, 4)]).map((p) => p.focusedPct)).toEqual([100]);
  });

  it("không vượt 100% khi số liệu lệch", () => {
    expect(buildTimelinePoints([bin(0, 9, 4)])[0].focusedPct).toBe(100);
  });

  it("danh sách rỗng cho ra mảng rỗng", () => {
    expect(buildTimelinePoints([])).toEqual([]);
  });
});
