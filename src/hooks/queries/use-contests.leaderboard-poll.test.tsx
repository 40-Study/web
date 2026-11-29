/**
 * G25: BXH cuộc thi đang diễn ra tự tải lại mỗi 10 giây, DỪNG khi qua giờ kết thúc và khi tab bị ẩn.
 */
import { renderHook } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const leaderboard = vi.fn();
vi.mock("@/services/contest.service", () => ({
  contestService: { leaderboard: (...args: unknown[]) => leaderboard(...args) },
}));

import { CONTEST_LEADERBOARD_POLL_MS, contestLeaderboardPollInterval, useContestLeaderboard } from "./use-contests";

const NOW = Date.parse("2026-11-29T10:00:00Z");

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  leaderboard.mockReset();
  leaderboard.mockResolvedValue({ items: [], page: 1, total_pages: 1, finalized: false });
  focusManager.setFocused(true);
});
afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

describe("contestLeaderboardPollInterval", () => {
  it("10 giây khi còn xa mốc, nhịp cuối rút về đúng mốc, false khi qua mốc hoặc không có mốc", () => {
    expect(contestLeaderboardPollInterval(NOW + 60_000, NOW)).toBe(CONTEST_LEADERBOARD_POLL_MS);
    expect(contestLeaderboardPollInterval(NOW + 4_000, NOW)).toBe(4_000);
    expect(contestLeaderboardPollInterval(NOW + 1, NOW)).toBe(1_000);
    expect(contestLeaderboardPollInterval(NOW, NOW)).toBe(false);
    expect(contestLeaderboardPollInterval(null, NOW)).toBe(false);
    expect(contestLeaderboardPollInterval(undefined, NOW)).toBe(false);
  });
});

describe("useContestLeaderboard — poll", () => {
  it("poll mỗi 10 giây rồi dừng hẳn sau giờ kết thúc", async () => {
    renderHook(() => useContestLeaderboard("c1", 1, true, NOW + 25_000), { wrapper: wrapper() });
    await vi.advanceTimersByTimeAsync(0);
    expect(leaderboard).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(leaderboard).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(leaderboard).toHaveBeenCalledTimes(3);
    // Nhịp cuối rút còn 5 giây: tải lần chót đúng giây 25 (giờ kết thúc)...
    await vi.advanceTimersByTimeAsync(5_000);
    expect(leaderboard).toHaveBeenCalledTimes(4);
    // ...rồi dừng hẳn, kể cả đợi thêm rất lâu.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(leaderboard).toHaveBeenCalledTimes(4);
  });

  it("tab ẩn thì không poll", async () => {
    renderHook(() => useContestLeaderboard("c1", 1, true, NOW + 600_000), { wrapper: wrapper() });
    await vi.advanceTimersByTimeAsync(0);
    expect(leaderboard).toHaveBeenCalledTimes(1);
    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(35_000);
    expect(leaderboard).toHaveBeenCalledTimes(1);
  });

  it("không có mốc (cuộc thi không trực tiếp) thì chỉ tải một lần", async () => {
    renderHook(() => useContestLeaderboard("c1", 1, true, null), { wrapper: wrapper() });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(leaderboard).toHaveBeenCalledTimes(1);
  });
});
