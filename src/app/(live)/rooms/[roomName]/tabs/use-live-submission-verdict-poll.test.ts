import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get } };
});

import { useLiveSubmissionVerdictPoll, VERDICT_POLL_INTERVAL_MS } from "./use-live-submission-verdict-poll";

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("useLiveSubmissionVerdictPoll", () => {
  it("đổi sang bài nộp mới khi GET bài cũ đang bay: kết quả cũ về muộn bị bỏ qua, chuyển sang hỏi bài mới", async () => {
    let resolveStale: (value: unknown) => void = () => {};
    get.mockImplementation((path: string) =>
      path === "/submissions/s1"
        ? new Promise((resolve) => (resolveStale = resolve))
        : Promise.resolve({ data: { id: "s2", verdict: "pending" } })
    );
    const onFinal = vi.fn();
    const { rerender } = renderHook(({ sub }) => useLiveSubmissionVerdictPoll(sub, onFinal), {
      initialProps: { sub: { id: "s1", verdict: "pending" } },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(VERDICT_POLL_INTERVAL_MS);
    });
    expect(get).toHaveBeenCalledWith("/submissions/s1");

    rerender({ sub: { id: "s2", verdict: "pending" } });
    await act(async () => {
      resolveStale({ data: { id: "s1", verdict: "accepted" } });
    });
    expect(onFinal).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(VERDICT_POLL_INTERVAL_MS);
    });
    expect(get.mock.calls.filter(([p]) => p === "/submissions/s2")).toHaveLength(1);
    expect(onFinal).not.toHaveBeenCalled();
  });
});
