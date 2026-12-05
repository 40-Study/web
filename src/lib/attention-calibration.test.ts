import { describe, expect, it } from "vitest";
import {
  EMA_ALPHA,
  canRecalibrate,
  classifyStep,
  feedInitialCalibration,
  isFaceStable,
  medianBaseline,
  newCalibration,
  newClassifier,
  recalibrate,
  type Baseline,
  type CalibrationState,
  type ClassifierState,
} from "./attention-calibration";
import { absentSample, type FaceSample } from "./attention-face-metrics";

const sample = (t: number, over: Partial<FaceSample> = {}): FaceSample => ({
  t,
  present: true,
  yaw: 0,
  pitch: 0,
  roll: 0,
  irisH: 0,
  irisV: 0,
  eyeClose: 0.1,
  perclos: 0,
  ...over,
});
const base: Baseline = { yaw0: 0, pitch0: 0, irisH0: 0, irisV0: 0 };

/** Runs one sample per second and returns the final class. */
function run(
  from: ClassifierState,
  startMs: number,
  seconds: number,
  over: Partial<FaceSample> | "absent"
) {
  let state = from;
  for (let s = 0; s <= seconds; s++) {
    const t = startMs + s * 1000;
    state = classifyStep(state, over === "absent" ? absentSample(t) : sample(t, over), base);
  }
  return state;
}

describe("initial calibration", () => {
  it("takes the per-axis median of the first 3 seconds", () => {
    const yaws = [2, 40, 4, 3, 5];
    const samples = yaws.map((yaw, i) => sample(i * 500, { yaw, pitch: -yaw / 2, irisH: 0.1 * i }));
    const b = medianBaseline(samples)!;
    expect(b.yaw0).toBe(4);
    expect(b.pitch0).toBe(-2);
    expect(b.irisH0).toBeCloseTo(0.2);
  });

  it("needs at least three face samples and ignores absent frames", () => {
    expect(medianBaseline([sample(0), sample(500), absentSample(1000)])).toBeNull();
  });

  it("finishes after 3 s and reports initial quality", () => {
    let state = newCalibration();
    for (let t = 0; t <= 2500; t += 500) state = feedInitialCalibration(state, sample(t, { yaw: 6 }));
    expect(state.baseline).toBeNull();
    state = feedInitialCalibration(state, sample(3000, { yaw: 6 }));
    expect(state.baseline?.yaw0).toBe(6);
    expect(state.quality).toBe("initial");
  });

  it("restarts the window when too few faces were seen", () => {
    let state = newCalibration();
    state = feedInitialCalibration(state, sample(0));
    state = feedInitialCalibration(state, absentSample(3000));
    expect(state.baseline).toBeNull();
    expect(state.pending).toHaveLength(0);
  });
});

describe("quiz-anchored recalibration", () => {
  const ready: CalibrationState = { ...newCalibration(), baseline: { ...base }, quality: "initial" };

  it("moves the baseline by alpha 0.15 towards the sample and marks quiz_calibrated", () => {
    const next = recalibrate(ready, sample(0, { yaw: 10, pitch: -8, irisH: 0.1 }));
    expect(next.baseline!.yaw0).toBeCloseTo(10 * EMA_ALPHA);
    expect(next.baseline!.pitch0).toBeCloseTo(-8 * EMA_ALPHA);
    expect(next.baseline!.irisH0).toBeCloseTo(0.1 * EMA_ALPHA);
    expect(next.quality).toBe("quiz_calibrated");
  });

  it("clips a large innovation so one jump cannot drag the baseline", () => {
    const next = recalibrate(ready, sample(0, { yaw: 25 }));
    expect(next.baseline!.yaw0).toBeCloseTo(12 * EMA_ALPHA);
  });

  it("ignores samples far from the baseline and absent faces", () => {
    expect(recalibrate(ready, sample(0, { yaw: 45 }))).toBe(ready);
    expect(recalibrate(ready, absentSample(0))).toBe(ready);
  });

  it("converges to a settled posture over repeated updates", () => {
    let state = ready;
    for (let i = 0; i < 40; i++) state = recalibrate(state, sample(i, { yaw: 9 }));
    expect(state.baseline!.yaw0).toBeCloseTo(9, 0);
  });

  it("only runs with an open quiz, a stable face, a foreground tab and interaction in the last 5 s", () => {
    const ok = { quizActive: true, faceStable: true, tabForeground: true, lastInteractionAt: 96_000, now: 100_000 };
    expect(canRecalibrate(ok)).toBe(true);
    expect(canRecalibrate({ ...ok, quizActive: false })).toBe(false);
    expect(canRecalibrate({ ...ok, faceStable: false })).toBe(false);
    expect(canRecalibrate({ ...ok, tabForeground: false })).toBe(false);
    expect(canRecalibrate({ ...ok, lastInteractionAt: null })).toBe(false);
    expect(canRecalibrate({ ...ok, lastInteractionAt: 94_999 })).toBe(false);
  });

  it("treats a still face as stable and a moving or missing one as unstable", () => {
    const still = [0, 1, 2, 3].map((i) => sample(i, { yaw: 1 + i * 0.5 }));
    expect(isFaceStable(still)).toBe(true);
    expect(isFaceStable([...still.slice(0, 3), sample(4, { yaw: 20 })])).toBe(false);
    expect(isFaceStable([...still.slice(0, 3), absentSample(4)])).toBe(false);
    expect(isFaceStable(still.slice(0, 2))).toBe(false);
  });
});

describe("hysteresis classifier", () => {
  const fresh = newClassifier();

  it("is aligned within 18 deg yaw and 16 deg pitch", () => {
    expect(run(fresh, 0, 5, { yaw: 18, pitch: 16 }).current).toBe("aligned");
    expect(run(fresh, 0, 5, { yaw: -18, pitch: -16 }).current).toBe("aligned");
  });

  it("is taking_notes for a 16..26 deg head-down posture, and only for under 12 s", () => {
    const early = run(fresh, 0, 11, { pitch: 20 });
    expect(early.current).toBe("taking_notes");
    expect(run(fresh, 0, 12, { pitch: 20 }).current).toBe("look_away");
  });

  it("does not treat head-up or sideways beyond the band as notes", () => {
    expect(run(fresh, 0, 20, { pitch: -30 }).current).toBe("look_away");
    expect(run(fresh, 0, 4, { pitch: 20, yaw: 25 }).current).toBe("aligned");
  });

  it("needs more than 22 deg continuously for 8 s to be look_away", () => {
    expect(run(fresh, 0, 7, { yaw: 30 }).current).toBe("aligned");
    expect(run(fresh, 0, 8, { yaw: 30 }).current).toBe("look_away");
  });

  it("restarts the look_away timer when the head returns in between", () => {
    let state = run(fresh, 0, 6, { yaw: 30 });
    state = run(state, 7000, 1, { yaw: 0 });
    state = run(state, 9000, 6, { yaw: 30 });
    expect(state.current).toBe("aligned");
  });

  it("holds the previous class in the 18..22 deg band instead of flapping", () => {
    const away = run(fresh, 0, 9, { yaw: 30 });
    expect(away.current).toBe("look_away");
    expect(run(away, 10_000, 5, { yaw: 20 }).current).toBe("look_away");
    expect(run(fresh, 0, 5, { yaw: 20 }).current).toBe("aligned");
    expect(run(away, 10_000, 2, { yaw: 0 }).current).toBe("aligned");
  });

  it("is face_absent only after 8 s without a face and recovers when it returns", () => {
    expect(run(fresh, 0, 7, "absent").current).toBe("aligned");
    const gone = run(fresh, 0, 8, "absent");
    expect(gone.current).toBe("face_absent");
    expect(run(gone, 9000, 1, {}).current).toBe("aligned");
  });

  it("is drowsy after eyeClose > 0.65 for 3 s, or at once for PERCLOS > 0.35", () => {
    expect(run(fresh, 0, 2, { eyeClose: 0.7 }).current).toBe("aligned");
    expect(run(fresh, 0, 3, { eyeClose: 0.7 }).current).toBe("drowsy");
    expect(run(fresh, 0, 0, { perclos: 0.4 }).current).toBe("drowsy");
    expect(run(fresh, 0, 5, { eyeClose: 0.65 }).current).toBe("aligned");
  });

  it("resets the drowsy timer when the eyes open", () => {
    let state = run(fresh, 0, 2, { eyeClose: 0.9 });
    state = run(state, 3000, 0, { eyeClose: 0.1 });
    state = run(state, 4000, 2, { eyeClose: 0.9 });
    expect(state.current).toBe("aligned");
  });

  it("ranks face_absent and drowsy above posture", () => {
    const drowsy = run(fresh, 0, 4, { eyeClose: 0.9, yaw: 40 });
    expect(drowsy.current).toBe("drowsy");
  });
});
