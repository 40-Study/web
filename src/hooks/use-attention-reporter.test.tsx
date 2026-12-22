import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttentionTick } from "@/lib/attention-bins";
import { studyAssistService } from "@/services/study-assist.service";
import { useAttentionReporter } from "./use-attention-reporter";

const service = vi.hoisted(() => ({ postAttentionBin: vi.fn() }));
vi.mock("@/services/study-attention.service", () => service);
const trigger = vi.hoisted(() => ({ fn: vi.fn() }));

const scope = { session_id: "s1" };
const quizSet = { id: "q1", questions: [] };
const tick = (over: Partial<AttentionTick> = {}): AttentionTick => ({
  seconds: 1,
  onTab: true,
  gaze: null,
  interactions: 0,
  ...over,
});

describe("useAttentionReporter", () => {
  beforeEach(() => {
    service.postAttentionBin.mockReset().mockResolvedValue(undefined);
    trigger.fn = vi.spyOn(studyAssistService, "triggerIntervention").mockResolvedValue(null);
  });

  const feed = (hook: { result: { current: ReturnType<typeof useAttentionReporter> } }, from: number, n: number, t: AttentionTick) =>
    act(() => {
      for (let i = 0; i < n; i++) hook.result.current.onTick(t, from + i);
    });

  it("posts a finished 30 s bin with the extended fields when the position crosses the boundary", () => {
    const hook = renderHook(() => useAttentionReporter({ scope, getQuality: () => "initial" }));
    feed(hook, 0, 30, tick({ gaze: "aligned", interactions: 1 }));
    expect(service.postAttentionBin).not.toHaveBeenCalled();
    feed(hook, 30, 1, tick({ gaze: "aligned" }));
    expect(service.postAttentionBin).toHaveBeenCalledTimes(1);
    const [calledScope, bin, id] = service.postAttentionBin.mock.calls[0];
    expect(calledScope).toEqual(scope);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(bin).toMatchObject({
      bin_start_sec: 0,
      seconds: 30,
      on_tab_seconds: 30,
      gaze_aligned_seconds: 30,
      interaction_count: 30,
      focus_score: 100,
      state: "focused",
      camera_mode: "on",
      calibration_quality: "initial",
    });
  });

  it("flushes the partial bin on unmount and posts nothing without a scope", () => {
    const hook = renderHook(() => useAttentionReporter({ scope }));
    feed(hook, 5, 10, tick());
    hook.unmount();
    expect(service.postAttentionBin).toHaveBeenCalledTimes(1);
    expect(service.postAttentionBin.mock.calls[0][1]).toMatchObject({ bin_start_sec: 0, seconds: 10 });

    service.postAttentionBin.mockClear();
    const noScope = renderHook(() => useAttentionReporter({}));
    feed(noScope, 0, 31, tick());
    expect(service.postAttentionBin).not.toHaveBeenCalled();
  });

  it("reports focused -> drifting -> distracted and triggers the quiz once on the transition", async () => {
    trigger.fn.mockResolvedValue(quizSet);
    const onQuizSet = vi.fn();
    const hook = renderHook(() => useAttentionReporter({ scope, onQuizSet }));
    feed(hook, 100, 9, tick({ onTab: false }));
    expect(hook.result.current.attention.state).toBe("focused");
    feed(hook, 109, 1, tick({ onTab: false }));
    expect(hook.result.current.attention.state).toBe("drifting");
    await feed(hook, 110, 20, tick({ onTab: false }));
    expect(hook.result.current.attention.state).toBe("distracted");
    await act(async () => {});
    expect(trigger.fn).toHaveBeenCalledTimes(1);
    expect(trigger.fn).toHaveBeenCalledWith(scope, 129, "off_tab_30s");
    expect(onQuizSet).toHaveBeenCalledWith(quizSet);
    await feed(hook, 130, 10, tick({ onTab: false }));
    expect(trigger.fn).toHaveBeenCalledTimes(1);
  });

  it("does not show anything when the backend has no quiz (204/409 resolve to null)", async () => {
    const onQuizSet = vi.fn();
    const hook = renderHook(() => useAttentionReporter({ scope, onQuizSet }));
    await feed(hook, 0, 30, tick({ onTab: false }));
    await act(async () => {});
    expect(trigger.fn).toHaveBeenCalledTimes(1);
    expect(onQuizSet).not.toHaveBeenCalled();
  });

  it("skips the trigger while a quiz is already open", async () => {
    const hook = renderHook(() => useAttentionReporter({ scope, canTrigger: () => false }));
    await feed(hook, 0, 30, tick({ onTab: false }));
    expect(trigger.fn).not.toHaveBeenCalled();
  });

  it("shows the sliding-window score, never the fixed bin's, next to the state", async () => {
    const hook = renderHook(() => useAttentionReporter({ scope }));
    await feed(hook, 0, 60, tick({ onTab: false }));
    // New bin starts at 60 s: the fixed bin would read 100 here while the state is still distracted.
    await feed(hook, 60, 1, tick());
    expect(hook.result.current.attention).toEqual({ state: "distracted", focusScore: 3 });
  });

  it("triggers on repeated short absences, but not on a low score alone", async () => {
    const hook = renderHook(() => useAttentionReporter({ scope }));
    // 19 s off then back: score falls below 40 (label distracted) but the learner was never gone 30 s.
    await feed(hook, 0, 19, tick({ onTab: false }));
    await feed(hook, 19, 1, tick());
    await act(async () => {});
    expect(hook.result.current.attention.state).toBe("distracted");
    expect(trigger.fn).not.toHaveBeenCalled();
    let pos = 20;
    for (let i = 0; i < 6; i++) {
      await feed(hook, pos, 10, tick());
      await feed(hook, pos + 10, 10, tick({ onTab: false }));
      pos += 20;
    }
    await act(async () => {});
    // Steady flickering is one episode: one trigger, not one per absence.
    expect(trigger.fn).toHaveBeenCalledTimes(1);
    expect(trigger.fn.mock.calls[0][2]).toBe("repeated_absence_60s");
    expect(hook.result.current.attention.state).toBe("distracted");
  });

  it("stamps the sharing switch on every posted bin (true by default, false once switched off)", () => {
    let sharing = true;
    const hook = renderHook(() => useAttentionReporter({ scope, isSharing: () => sharing }));
    feed(hook, 0, 31, tick());
    expect(service.postAttentionBin.mock.calls[0][1]).toMatchObject({ bin_start_sec: 0, shared: true });
    sharing = false;
    feed(hook, 31, 30, tick());
    expect(service.postAttentionBin.mock.calls[1][1]).toMatchObject({ bin_start_sec: 30, shared: false });

    service.postAttentionBin.mockClear();
    const vod = renderHook(() => useAttentionReporter({ scope }));
    feed(vod, 0, 31, tick());
    expect(service.postAttentionBin.mock.calls[0][1]).toMatchObject({ shared: true });
  });
});
