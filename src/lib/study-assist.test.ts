import { describe, expect, it } from "vitest";
import {
  LIVE_NO_CAM_CHECKIN_MS,
  addReviewMoment,
  reviewContext,
  shouldTriggerLiveQuiz,
  updateSuspicion,
} from "./study-assist";
import { relevantStudyMaterials } from "./study-materials";

describe("study assistance", () => {
  it("accumulates repeated distraction and recovers gradually, with a distinct note-taking weight", () => {
    let score = updateSuspicion(0, 25, true, "off", false);
    expect(score).toBe(50);
    score = updateSuspicion(score, 1, false, "off", false);
    expect(score).toBe(49);
    expect(updateSuspicion(score, 16, true, "off", false)).toBe(81);
    expect(updateSuspicion(0, 20, false, "away", true)).toBe(5);
    expect(updateSuspicion(20, 30, false, "off", false)).toBe(0);
  });
  it("groups pause/rewind timestamps without treating pauses as distraction", () => {
    let moments = addReviewMoment([], 62, "pause");
    moments = addReviewMoment(moments, 75, "rewind");
    expect(moments).toEqual([{ start: 60, end: 90, pauses: 1, rewinds: 1 }]);
    expect(addReviewMoment(moments, NaN, "pause")).toBe(moments);
  });
  it("targets revisited material and excludes future transcript", () => {
    const cues = Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      start: i * 30,
      end: (i + 1) * 30,
      text: `Knowledge ${i}`,
    }));
    const context = reviewContext(cues, [{ start: 60, end: 90, pauses: 3, rewinds: 2 }], 100);
    expect(context.map((c) => c.start)).toEqual([30, 60, 90]);
    expect(context.every((c) => c.start <= 100)).toBe(true);
  });
  it("keeps relevant learning materials within the context budget", () => {
    const text = "lịch sử ".repeat(200) + "\n" + "vòng lặp for duyệt phần tử ".repeat(200);
    const result = relevantStudyMaterials(
      text,
      [{ start: 0, end: 20, text: "vòng lặp for duyệt phần tử" }],
      1400
    );
    expect(result.length).toBeLessThanOrEqual(1400);
    expect(result).toContain("vòng lặp");
  });
  it("triggers live quiz immediately on long tab return, after 10s camera warning, or on periodic no-cam check-in", () => {
    expect(
      shouldTriggerLiveQuiz({
        suspicion: 85,
        warningElapsedMs: 0,
        returnedFromLongAway: true,
        cameraEnabled: false,
        activeSinceCheckinMs: 60_000,
      })
    ).toBe(true);
    expect(
      shouldTriggerLiveQuiz({
        suspicion: 85,
        warningElapsedMs: 5_000,
        returnedFromLongAway: false,
        cameraEnabled: true,
        activeSinceCheckinMs: 60_000,
      })
    ).toBe(false);
    expect(
      shouldTriggerLiveQuiz({
        suspicion: 85,
        warningElapsedMs: 10_000,
        returnedFromLongAway: false,
        cameraEnabled: true,
        activeSinceCheckinMs: 60_000,
      })
    ).toBe(true);
    expect(
      shouldTriggerLiveQuiz({
        suspicion: 0,
        warningElapsedMs: 0,
        returnedFromLongAway: false,
        cameraEnabled: false,
        activeSinceCheckinMs: LIVE_NO_CAM_CHECKIN_MS,
      })
    ).toBe(true);
    expect(
      shouldTriggerLiveQuiz({
        suspicion: 0,
        warningElapsedMs: 0,
        returnedFromLongAway: false,
        cameraEnabled: true,
        activeSinceCheckinMs: LIVE_NO_CAM_CHECKIN_MS,
      })
    ).toBe(false);
  });
});
