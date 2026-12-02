import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRunAtNextSessionStart } from "./use-run-at-next-session-start";

const s = (date: string, start_time: string, status = "scheduled") => ({ date, start_time, status });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-11-24T05:00:00Z")); // 12:00 giờ VN
});
afterEach(() => vi.useRealTimers());

describe("useRunAtNextSessionStart", () => {
  it("gọi một lần ở mốc bắt đầu gần nhất rồi hẹn mốc kế, không polling", () => {
    const onStart = vi.fn();
    const sessions = [s("2026-11-24", "13:00"), s("2026-11-24", "12:30"), s("2026-11-24", "09:00")];
    renderHook(() => useRunAtNextSessionStart(sessions, onStart));

    act(() => { vi.advanceTimersByTime(29 * 60_000); });
    expect(onStart).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2 * 60_000); }); // 12:31
    expect(onStart).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(30 * 60_000); }); // 13:01
    expect(onStart).toHaveBeenCalledTimes(2);
    act(() => { vi.advanceTimersByTime(24 * 60 * 60_000); });
    expect(onStart).toHaveBeenCalledTimes(2);
  });

  it("bỏ qua buổi đã huỷ, buổi đã bắt đầu và buổi thiếu giờ", () => {
    const onStart = vi.fn();
    const sessions = [
      s("2026-11-24", "12:30", "cancelled"),
      s("2026-11-24", "09:00"),
      { date: "2026-11-24", start_time: undefined },
    ];
    renderHook(() => useRunAtNextSessionStart(sessions, onStart));
    act(() => { vi.advanceTimersByTime(24 * 60 * 60_000); });
    expect(onStart).not.toHaveBeenCalled();
  });

  it("dọn timer khi unmount", () => {
    const onStart = vi.fn();
    const { unmount } = renderHook(() => useRunAtNextSessionStart([s("2026-11-24", "12:30")], onStart));
    unmount();
    act(() => { vi.advanceTimersByTime(60 * 60_000); });
    expect(onStart).not.toHaveBeenCalled();
  });

  it("mốc quá xa (> 24 ngày) không hẹn giờ (setTimeout sẽ chạy ngay)", () => {
    const onStart = vi.fn();
    renderHook(() => useRunAtNextSessionStart([s("2027-03-01", "09:00")], onStart));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onStart).not.toHaveBeenCalled();
  });
});
