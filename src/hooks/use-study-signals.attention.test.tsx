import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GazeSnapshot } from "@/lib/attention-pipeline";
import { useStudySignals } from "./use-study-signals";

const service = vi.hoisted(() => ({
  postAttentionBin: vi.fn(),
  triggerStudyIntervention: vi.fn(),
}));
vi.mock("@/services/study-attention.service", () => service);

const scope = { session_id: "s1" };

describe("useStudySignals attention bins", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date", "performance"] });
    service.postAttentionBin.mockReset().mockResolvedValue(undefined);
    service.triggerStudyIntervention.mockReset().mockResolvedValue(null);
    // jsdom reports the document as unfocused, which the hook counts as off tab.
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
  });
  afterEach(() => vi.useRealTimers());

  const run = async (gazeRef: { current: GazeSnapshot } | undefined, seconds: number, onQuizSet = vi.fn()) => {
    const hook = renderHook(() => useStudySignals(null, true, true, null, { scope, gazeRef, onQuizSet }));
    for (let s = 0; s < seconds; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
    return { ...hook, onQuizSet };
  };

  it("with the camera off counts only tab time and interactions, with no penalty", async () => {
    const { result } = await run(undefined, 31);
    expect(service.postAttentionBin).toHaveBeenCalledTimes(1);
    const bin = service.postAttentionBin.mock.calls[0][1];
    expect(bin).toMatchObject({
      bin_start_sec: 0,
      camera_mode: "off",
      gaze_aligned_seconds: 0,
      look_away_seconds: 0,
      focus_score: 100,
      state: "focused",
      calibration_quality: "none",
    });
    expect(bin.on_tab_seconds).toBeGreaterThanOrEqual(29);
    expect(result.current.attention.state).toBe("focused");
  });

  it("with the camera on records the gaze classes and lowers the score for look_away", async () => {
    const gazeRef = { current: { gaze: "look_away", quality: "quiz_calibrated" } as GazeSnapshot };
    const { result } = await run(gazeRef, 31);
    const bin = service.postAttentionBin.mock.calls[0][1];
    expect(bin).toMatchObject({ camera_mode: "on", calibration_quality: "quiz_calibrated" });
    expect(bin.look_away_seconds).toBeGreaterThanOrEqual(29);
    expect(bin.focus_score).toBeLessThanOrEqual(45);
    expect(result.current.camera).toBe("away");
    expect(result.current.attention.state).toBe("distracted");
    expect(service.triggerStudyIntervention).toHaveBeenCalledTimes(1);
  });

  it("does not trigger an intervention while calibrating or when notes are being taken", async () => {
    const calibrating = { current: { gaze: null, quality: "none" } as GazeSnapshot };
    await run(calibrating, 40);
    expect(service.triggerStudyIntervention).not.toHaveBeenCalled();
    const notes = { current: { gaze: "taking_notes", quality: "initial" } as GazeSnapshot };
    await run(notes, 40);
    expect(service.triggerStudyIntervention).not.toHaveBeenCalled();
  });

  it("goes drifting then distracted when the tab is hidden and passes the quiz set on", async () => {
    service.triggerStudyIntervention.mockResolvedValue({ id: "q1" });
    const onQuizSet = vi.fn();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    const { result } = await run(undefined, 12, onQuizSet);
    expect(result.current.attention.state).toBe("drifting");
    for (let s = 0; s < 20; s++) await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(result.current.attention.state).toBe("distracted");
    expect(service.triggerStudyIntervention).toHaveBeenCalledWith(
      scope,
      expect.objectContaining({ reason: "off_tab_30s" })
    );
    expect(onQuizSet).toHaveBeenCalledWith({ id: "q1" });
  });
});
