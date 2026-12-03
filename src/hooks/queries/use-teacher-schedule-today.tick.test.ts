/** "Bây giờ" của khối "Hôm nay" chạy theo đồng hồ (30 giây) mà không tải lại thời khoá biểu ở mỗi nhịp. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const timetable = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("@/hooks/queries/use-class-schedule", () => ({
  useMyTimetableEntries: (range: unknown) => {
    timetable.calls.push(range);
    return { data: { entries: [], cancelled: [] }, isPending: false, isError: false, refetch: vi.fn() };
  },
}));

import { TODAY_TICK_MS, useTeacherScheduleToday } from "./use-teacher-schedule-today";

describe("useTeacherScheduleToday — now tick", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T13:14:00Z")); // 20:14 VN
    timetable.calls = [];
  });
  afterEach(() => vi.useRealTimers());

  it("now tiến theo từng nhịp 30 giây, khoảng tải giữ nguyên trong ngày", () => {
    const { result } = renderHook(() => useTeacherScheduleToday([]));
    expect(result.current.now.getHours()).toBe(20);
    expect(result.current.now.getMinutes()).toBe(14);
    const firstRange = timetable.calls[0];

    act(() => {
      vi.advanceTimersByTime(2 * TODAY_TICK_MS);
    });
    expect(result.current.now.getMinutes()).toBe(15);
    expect(timetable.calls.every((r) => r === firstRange)).toBe(true);
  });
});
