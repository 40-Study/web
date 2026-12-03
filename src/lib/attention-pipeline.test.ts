import { describe, expect, it } from "vitest";
import { createAttentionPipeline } from "./attention-pipeline";
import type { FaceSample } from "./attention-face-metrics";

const sample = (t: number, over: Partial<FaceSample> = {}): FaceSample => ({
  t, present: true, yaw: 0, pitch: 0, roll: 0, irisH: 0, irisV: 0, eyeClose: 0.1, perclos: 0, ...over,
});
const ctx = (over = {}) => ({ quizActive: false, tabForeground: true, lastInteractionAt: null, now: 0, ...over });

function calibrated(yaw = 0) {
  const pipeline = createAttentionPipeline();
  for (let t = 0; t <= 3000; t += 500) pipeline.push(sample(t, { yaw }), ctx());
  return pipeline;
}

describe("attention pipeline", () => {
  it("claims nothing about gaze until the initial calibration is done", () => {
    const pipeline = createAttentionPipeline();
    expect(pipeline.push(sample(0), ctx())).toEqual({ gaze: null, quality: "none" });
    expect(pipeline.push(sample(2500), ctx()).gaze).toBeNull();
  });

  it("classifies against the calibrated screen axis", () => {
    const pipeline = calibrated(30);
    expect(pipeline.push(sample(3500, { yaw: 30 }), ctx())).toEqual({ gaze: "aligned", quality: "initial" });
    // Looking at the centre was yaw 30 for this student; yaw 0 is now far off-axis for 8 s.
    let snapshot = pipeline.push(sample(4000, { yaw: 0 }), ctx());
    for (let t = 5000; t <= 12_000; t += 1000) snapshot = pipeline.push(sample(t, { yaw: 0 }), ctx());
    expect(snapshot.gaze).toBe("look_away");
  });

  it("recalibrates to quiz_calibrated only under the quiz conditions", () => {
    const pipeline = calibrated();
    const open = ctx({ quizActive: true, lastInteractionAt: 99_000, now: 100_000 });
    for (let i = 0; i < 4; i++) pipeline.push(sample(4000 + i * 400, { yaw: 8 }), ctx({ ...open, quizActive: false }));
    expect(pipeline.push(sample(6000, { yaw: 8 }), ctx({ ...open, quizActive: false })).quality).toBe("initial");
    let snapshot = pipeline.push(sample(6400, { yaw: 8 }), open);
    for (let i = 0; i < 3; i++) snapshot = pipeline.push(sample(6800 + i * 400, { yaw: 8 }), open);
    expect(snapshot.quality).toBe("quiz_calibrated");
  });
});
