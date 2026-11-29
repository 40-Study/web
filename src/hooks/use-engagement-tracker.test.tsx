/**
 * Engagement tracker (G2, contract C1): tạo phiên khi vào bài, gom sự kiện, gửi lô mỗi 15s, beacon
 * khi ẩn tab/rời trang, end khi video kết thúc. API 404/501/503 → tắt im lặng, không ném lỗi.
 */

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, NotFoundError } from "@/lib/errors";

const svc = vi.hoisted(() => ({
  create: vi.fn(),
  sendEvents: vi.fn(),
  beaconEvents: vi.fn(),
  end: vi.fn(),
  endKeepalive: vi.fn(),
}));

vi.mock("@/services/learning-session.service", () => ({
  MAX_EVENTS_PER_BATCH: 200,
  learningSessionService: svc,
}));

import {
  EVENT_FLUSH_INTERVAL_MS,
  IDLE_THRESHOLD_MS,
  INTERACTION_THROTTLE_MS,
  useEngagementTracker,
} from "./use-engagement-tracker";

const FEEDBACK = {
  session_id: "s-1",
  focus_score: 82,
  label: "effective",
  active_seconds: 300,
  suggestions: [],
  source: "rule_based",
};

/** jsdom không phát media thật: tự đặt các thuộc tính đọc được rồi bắn sự kiện. */
function fakeVideo() {
  const video = document.createElement("video");
  const state = { currentTime: 0, paused: true, ended: false, seeking: false, playbackRate: 1 };
  for (const key of Object.keys(state) as (keyof typeof state)[]) {
    Object.defineProperty(video, key, {
      configurable: true,
      get: () => state[key],
      set: (v) => {
        (state as Record<string, unknown>)[key] = v;
      },
    });
  }
  const fire = (name: string) => video.dispatchEvent(new Event(name));
  return { video, state, fire };
}

async function flushMicrotasks() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function mountTracker(lessonId = "lesson-1") {
  const hook = renderHook((props: { lessonId: string }) => useEngagementTracker({ lessonId: props.lessonId }), {
    initialProps: { lessonId },
  });
  await flushMicrotasks();
  const media = fakeVideo();
  act(() => hook.result.current.bindMedia(media.video));
  return { ...hook, ...media };
}

const sentEvents = () => svc.sendEvents.mock.calls.flatMap((call) => call[1] as { type: string }[]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T03:00:00Z"));
  Object.values(svc).forEach((fn) => fn.mockReset());
  svc.create.mockResolvedValue("s-1");
  svc.sendEvents.mockResolvedValue(undefined);
  svc.beaconEvents.mockReturnValue(true);
  svc.end.mockResolvedValue(FEEDBACK);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useEngagementTracker — phiên + lô sự kiện", () => {
  it("tạo phiên khi vào bài với client_started_at ISO UTC", async () => {
    await mountTracker();
    expect(svc.create).toHaveBeenCalledWith("lesson-1", "2026-11-29T03:00:00.000Z");
  });

  it("gom play/pause/seek/rate_change rồi gửi một lô sau 15s, at_ms tính từ lúc bắt đầu", async () => {
    const { state, fire } = await mountTracker();

    act(() => {
      vi.advanceTimersByTime(2_000);
      fire("play");
      state.currentTime = 30;
      fire("timeupdate");
      // Tua lùi 30 → 10 (tua lại): from/to phải đúng.
      state.currentTime = 10;
      fire("seeking");
      state.playbackRate = 1.5;
      fire("ratechange");
      fire("pause");
    });
    expect(svc.sendEvents).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });

    expect(svc.sendEvents).toHaveBeenCalledTimes(1);
    const [sessionId, events] = svc.sendEvents.mock.calls[0];
    expect(sessionId).toBe("s-1");
    expect(events.map((e: { type: string }) => e.type)).toEqual(["play", "seek", "rate_change", "pause"]);
    expect(events[0].at_ms).toBe(2_000);
    expect(events[1]).toMatchObject({ type: "seek", from_seconds: 30, to_seconds: 10 });
    expect(events[2]).toMatchObject({ type: "rate_change", rate: 1.5 });
  });

  it("seek trước lần play đầu (resume vị trí cũ) không được ghi", async () => {
    const { state, fire } = await mountTracker();
    act(() => {
      state.currentTime = 120;
      fire("seeking");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(sentEvents().some((e) => e.type === "seek")).toBe(false);
  });

  it("chia lô tối đa 200 sự kiện mỗi request", async () => {
    const { fire } = await mountTracker();
    act(() => {
      for (let i = 0; i < 450; i++) fire("pause");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.sendEvents.mock.calls.map((c) => c[1].length)).toEqual([200, 200, 50]);
  });

  it("lỗi mạng giữ hàng đợi và gửi lại ở nhịp sau", async () => {
    const { fire } = await mountTracker();
    svc.sendEvents.mockRejectedValueOnce(new Error("offline"));
    act(() => fire("pause"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.sendEvents).toHaveBeenCalledTimes(2);
    expect(svc.sendEvents.mock.calls[1][1]).toHaveLength(1);
  });
});

describe("useEngagementTracker — tab, idle, interaction", () => {
  it("ẩn tab → ghi tab_hidden và beacon ngay hàng đợi", async () => {
    const { fire } = await mountTracker();
    act(() => fire("pause"));

    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    visibility.mockRestore();

    expect(svc.beaconEvents).toHaveBeenCalledTimes(1);
    const [sessionId, events] = svc.beaconEvents.mock.calls[0];
    expect(sessionId).toBe("s-1");
    expect(events.map((e: { type: string }) => e.type)).toEqual(["pause", "tab_hidden"]);
    // Đã beacon thì nhịp sau không gửi lại.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.sendEvents).not.toHaveBeenCalled();
  });

  it("window blur/focus được ghi", async () => {
    await mountTracker();
    act(() => {
      window.dispatchEvent(new Event("blur"));
      window.dispatchEvent(new Event("focus"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(sentEvents().map((e) => e.type)).toEqual(["window_blur", "window_focus"]);
  });

  it("idle_start sau 60s không thao tác KHI video chạy, idle_end khi thao tác lại", async () => {
    const { state, fire } = await mountTracker();
    act(() => {
      state.paused = false;
      fire("play");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_THRESHOLD_MS);
    });
    act(() => {
      window.dispatchEvent(new Event("pointermove"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    const types = sentEvents().map((e) => e.type);
    expect(types).toContain("idle_start");
    expect(types.indexOf("idle_end")).toBeGreaterThan(types.indexOf("idle_start"));
  });

  it("video đang dừng thì ngồi im không tính idle", async () => {
    const { state, fire } = await mountTracker();
    act(() => {
      state.paused = false;
      fire("play");
      state.paused = true;
      fire("pause");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_THRESHOLD_MS * 2);
    });
    expect(sentEvents().some((e) => e.type === "idle_start")).toBe(false);
  });

  it("interaction được throttle — nhiều thao tác liên tiếp chỉ ghi một lần mỗi 10s, không kèm phím gõ", async () => {
    await mountTracker();
    act(() => {
      for (let i = 0; i < 20; i++) window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    });
    act(() => {
      vi.advanceTimersByTime(INTERACTION_THROTTLE_MS);
      window.dispatchEvent(new Event("wheel"));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    const interactions = sentEvents().filter((e) => e.type === "interaction");
    expect(interactions).toHaveLength(2);
    expect(JSON.stringify(interactions)).not.toContain('"a"');
  });
});

describe("useEngagementTracker — kết thúc phiên", () => {
  it("video ended → gửi nốt sự kiện rồi end, trả phản hồi", async () => {
    const { result, fire } = await mountTracker();
    act(() => fire("play"));
    await act(async () => {
      fire("ended");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(svc.sendEvents).toHaveBeenCalledTimes(1);
    expect(svc.end).toHaveBeenCalledWith("s-1");
    expect(svc.sendEvents.mock.invocationCallOrder[0]).toBeLessThan(svc.end.mock.invocationCallOrder[0]);
    expect(result.current.feedback).toEqual(FEEDBACK);
    expect(result.current.isActive).toBe(false);
  });

  it("play lại sau khi đã end → mở phiên mới", async () => {
    const { fire } = await mountTracker();
    await act(async () => {
      fire("ended");
      await vi.advanceTimersByTimeAsync(0);
    });
    svc.create.mockResolvedValueOnce("s-2");
    await act(async () => {
      fire("play");
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.create).toHaveBeenCalledTimes(2);
    expect(svc.sendEvents).toHaveBeenLastCalledWith("s-2", [expect.objectContaining({ type: "play", at_ms: 0 })]);
  });

  it("pagehide → beacon sự kiện + end keepalive", async () => {
    const { fire } = await mountTracker();
    act(() => fire("pause"));
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(svc.beaconEvents).toHaveBeenCalledWith("s-1", [expect.objectContaining({ type: "pause" })]);
    expect(svc.endKeepalive).toHaveBeenCalledWith("s-1");
  });

  it("đổi bài với hàng đợi > 200 → beacon HẾT theo lô ≤ 200 rồi mới end", async () => {
    const { rerender, fire } = await mountTracker("lesson-1");
    act(() => {
      for (let i = 0; i < 450; i++) fire("pause");
    });
    rerender({ lessonId: "lesson-2" });
    await flushMicrotasks();
    expect(svc.beaconEvents.mock.calls.map((c) => [c[0], c[1].length])).toEqual([
      ["s-1", 200],
      ["s-1", 200],
      ["s-1", 50],
    ]);
    expect(svc.sendEvents).not.toHaveBeenCalled();
    expect(svc.end).toHaveBeenCalledWith("s-1");
  });

  it("beacon bị từ chối giữa chừng → phần còn lại gửi bằng fetch từng lô, không mất sự kiện", async () => {
    const { unmount, fire } = await mountTracker("lesson-1");
    svc.beaconEvents.mockReturnValueOnce(true).mockReturnValue(false);
    act(() => {
      for (let i = 0; i < 450; i++) fire("pause");
    });
    unmount();
    await flushMicrotasks();
    expect(svc.sendEvents.mock.calls.map((c) => c[1].length)).toEqual([200, 50]);
    expect(svc.end).toHaveBeenCalledWith("s-1");
    expect(svc.sendEvents.mock.invocationCallOrder.at(-1)!).toBeLessThan(svc.end.mock.invocationCallOrder[0]);
  });

  it("đổi bài → kết thúc phiên cũ, tạo phiên cho bài mới", async () => {
    const { rerender } = await mountTracker("lesson-1");
    svc.create.mockResolvedValueOnce("s-2");
    rerender({ lessonId: "lesson-2" });
    await flushMicrotasks();
    expect(svc.end).toHaveBeenCalledWith("s-1");
    expect(svc.create).toHaveBeenLastCalledWith("lesson-2", expect.any(String));
  });
});

describe("useEngagementTracker — API chưa khả dụng", () => {
  it.each([
    ["404", new NotFoundError()],
    ["501", new ApiError(501, "NOT_IMPLEMENTED", "x")],
    ["503", new ApiError(503, "UNAVAILABLE", "x")],
  ])("create %s → tắt im lặng, không gửi gì, không ném lỗi", async (_label, error) => {
    svc.create.mockRejectedValue(error);
    const { result, fire } = await mountTracker();
    act(() => {
      fire("play");
      fire("pause");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS * 3);
    });
    expect(svc.create).toHaveBeenCalledTimes(1);
    expect(svc.sendEvents).not.toHaveBeenCalled();
    expect(result.current.isActive).toBe(false);
    await expect(result.current.endSession()).resolves.toBeNull();
  });

  it("events trả 409 SESSION_ENDED → bỏ lô, phiên mới khi play lại", async () => {
    const { fire } = await mountTracker();
    svc.sendEvents.mockRejectedValueOnce(new ApiError(409, "SESSION_ENDED", "x"));
    act(() => fire("pause"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    act(() => fire("pause")); // phiên đã đóng: bị bỏ
    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.sendEvents).toHaveBeenCalledTimes(1);
    svc.create.mockResolvedValueOnce("s-2");
    await act(async () => {
      fire("play");
      await vi.advanceTimersByTimeAsync(EVENT_FLUSH_INTERVAL_MS);
    });
    expect(svc.sendEvents).toHaveBeenLastCalledWith("s-2", [expect.objectContaining({ type: "play" })]);
  });
});
