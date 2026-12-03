import { describe, expect, it } from "vitest";
import {
  addTick,
  binStartFor,
  emptyBin,
  finalizeBin,
  focusScore,
  machineOnBin,
  machineOnTick,
  newMachine,
  type AttentionTick,
  type MachineState,
} from "./attention-bins";

const tick = (over: Partial<AttentionTick> = {}): AttentionTick => ({
  seconds: 1,
  onTab: true,
  gaze: null,
  interactions: 0,
  ...over,
});

function fill(ticks: AttentionTick[], start = 0) {
  return ticks.reduce(addTick, emptyBin(start));
}
const repeat = (n: number, t: AttentionTick) => Array.from({ length: n }, () => t);

describe("bin aggregation", () => {
  it("aligns bins to 30 s boundaries", () => {
    expect(binStartFor(0)).toBe(0);
    expect(binStartFor(29.9)).toBe(0);
    expect(binStartFor(30)).toBe(30);
    expect(binStartFor(1234)).toBe(1230);
    expect(binStartFor(-5)).toBe(0);
  });

  it("sums tab, gaze and interaction seconds per class", () => {
    const bin = fill([
      ...repeat(10, tick({ gaze: "aligned" })),
      ...repeat(5, tick({ gaze: "taking_notes", interactions: 1 })),
      ...repeat(4, tick({ gaze: "look_away", onTab: false })),
      ...repeat(3, tick({ gaze: "face_absent" })),
      ...repeat(2, tick({ gaze: "drowsy" })),
    ]);
    expect(bin).toMatchObject({
      seconds: 24,
      on_tab_seconds: 20,
      gaze_aligned_seconds: 10,
      taking_notes_seconds: 5,
      look_away_seconds: 4,
      face_absent_seconds: 3,
      drowsy_seconds: 2,
      interaction_count: 5,
      camera_mode: "on",
    });
  });

  it("stays camera_mode off when no gaze was classified", () => {
    const bin = fill(repeat(30, tick()));
    expect(bin.camera_mode).toBe("off");
    expect(bin.gaze_aligned_seconds).toBe(0);
  });

  it("stamps quality and state when finalised", () => {
    const done = finalizeBin(fill(repeat(30, tick())), "quiz_calibrated", "drifting");
    expect(done).toMatchObject({ calibration_quality: "quiz_calibrated", state: "drifting", focus_score: 100 });
  });
});

describe("focus_score", () => {
  it("is 100 for a fully attentive camera-on bin", () => {
    expect(focusScore(fill(repeat(30, tick({ gaze: "aligned" }))))).toBe(100);
  });

  it("does not penalise taking_notes", () => {
    expect(focusScore(fill(repeat(30, tick({ gaze: "taking_notes" }))))).toBe(100);
  });

  it("drops with look_away, face_absent and drowsy seconds when the camera is on", () => {
    expect(focusScore(fill(repeat(30, tick({ gaze: "look_away" }))))).toBe(40);
    expect(focusScore(fill(repeat(30, tick({ gaze: "face_absent" }))))).toBe(40);
    expect(focusScore(fill(repeat(30, tick({ gaze: "drowsy" }))))).toBe(40);
    const half = fill([...repeat(15, tick({ gaze: "aligned" })), ...repeat(15, tick({ gaze: "look_away" }))]);
    expect(focusScore(half)).toBe(70);
  });

  it("uses only tab time with the camera off, without any gaze penalty", () => {
    expect(focusScore(fill(repeat(30, tick())))).toBe(100);
    expect(focusScore(fill([...repeat(15, tick()), ...repeat(15, tick({ onTab: false }))]))).toBe(50);
    expect(focusScore(fill(repeat(30, tick({ onTab: false }))))).toBe(0);
  });

  it("adds a capped bonus for interactions but never for a bin fully off tab", () => {
    const half = [...repeat(15, tick()), ...repeat(15, tick({ onTab: false }))];
    expect(focusScore(fill([...half.slice(0, 14), tick({ interactions: 3 }), ...half.slice(15)]))).toBe(56);
    expect(focusScore(fill([...half.slice(0, 14), tick({ interactions: 99 }), ...half.slice(15)]))).toBe(60);
    expect(focusScore(fill(repeat(30, tick({ onTab: false, interactions: 9 }))))).toBe(0);
  });

  it("is 100 for an empty bin and never leaves 0..100", () => {
    expect(focusScore(emptyBin(0))).toBe(100);
    expect(focusScore(fill(repeat(30, tick({ interactions: 50 }))))).toBe(100);
  });
});

describe("attention state machine", () => {
  const ticks = (m: MachineState, n: number, t: AttentionTick) =>
    Array.from({ length: n }).reduce<MachineState>((s) => machineOnTick(s, t), m);

  it("starts focused and stays focused while attentive", () => {
    expect(ticks(newMachine(), 120, tick({ gaze: "aligned" })).state).toBe("focused");
  });

  it("drifts after 10 s of inattention and recovers once attention returns", () => {
    let m = ticks(newMachine(), 9, tick({ onTab: false }));
    expect(m.state).toBe("focused");
    m = ticks(m, 1, tick({ onTab: false }));
    expect(m.state).toBe("drifting");
    m = ticks(m, 1, tick());
    expect(m.state).toBe("focused");
  });

  it("becomes distracted after 30 s of continuous inattention", () => {
    const off = ticks(newMachine(), 30, tick({ onTab: false }));
    expect(off).toMatchObject({ state: "distracted", reason: "off_tab_30s" });
    const away = ticks(newMachine(), 30, tick({ gaze: "look_away" }));
    expect(away).toMatchObject({ state: "distracted", reason: "inattentive_30s" });
    expect(ticks(newMachine(), 29, tick({ gaze: "face_absent" })).state).toBe("drifting");
  });

  it("does not count taking_notes or a brief return as inattention", () => {
    expect(ticks(newMachine(), 60, tick({ gaze: "taking_notes" })).state).toBe("focused");
    let m = ticks(newMachine(), 25, tick({ onTab: false }));
    m = ticks(m, 1, tick());
    m = ticks(m, 25, tick({ onTab: false }));
    expect(m.state).toBe("drifting");
  });

  it("drifts after one bin under 55 and is distracted after two in a row", () => {
    let m = machineOnBin(newMachine(), 54);
    expect(m.state).toBe("drifting");
    m = machineOnBin(m, 54);
    expect(m).toMatchObject({ state: "distracted", reason: "low_focus_2_bins" });
    m = machineOnBin(m, 55);
    expect(m.state).toBe("focused");
  });

  it("does not stack bins that are not consecutive", () => {
    let m = machineOnBin(newMachine(), 40);
    m = machineOnBin(m, 80);
    m = machineOnBin(m, 40);
    expect(m.state).toBe("drifting");
  });

  it("keeps only the last two bin scores", () => {
    let m = newMachine();
    for (const s of [10, 20, 90]) m = machineOnBin(m, s);
    expect(m.recentScores).toEqual([20, 90]);
  });
});
