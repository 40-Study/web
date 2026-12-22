import { describe, expect, it } from "vitest";
import {
  addTick,
  binStartFor,
  emptyBin,
  finalizeBin,
  focusScore,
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
  const on = (n: number) => repeat(n, tick());
  const off = (n: number) => repeat(n, tick({ onTab: false }));
  /** Runs a second-by-second script; returns the machine after each second (index = elapsed second). */
  const play = (script: AttentionTick[]) => {
    const out: MachineState[] = [];
    script.reduce((m, t) => {
      const next = machineOnTick(m, t);
      out.push(next);
      return next;
    }, newMachine());
    return out;
  };
  /** The label never contradicts the number shown beside it. */
  const consistent = (m: MachineState) =>
    (m.state !== "distracted" || m.score < 55 || m.alert) &&
    (m.state !== "focused" || m.score >= 70);

  it("starts focused and stays focused while attentive", () => {
    expect(ticks(newMachine(), 120, tick({ gaze: "aligned" }))).toMatchObject({
      state: "focused",
      score: 100,
      alert: false,
    });
  });

  it("drifts after 10 s of inattention and recovers gradually once attention returns", () => {
    let m = ticks(newMachine(), 9, tick({ onTab: false }));
    expect(m).toMatchObject({ state: "focused", score: 70 });
    m = ticks(m, 1, tick({ onTab: false }));
    expect(m.state).toBe("drifting");
    m = ticks(m, 1, tick());
    expect(m.state).toBe("drifting");
    m = ticks(m, 30, tick());
    expect(m).toMatchObject({ state: "focused", score: 100 });
  });

  it("raises the alert after 30 s of continuous inattention, with the reason", () => {
    const offTab = ticks(newMachine(), 30, tick({ onTab: false }));
    expect(offTab).toMatchObject({
      state: "distracted",
      score: 0,
      alert: true,
      reason: "off_tab_30s",
    });
    const away = ticks(newMachine(), 30, tick({ gaze: "look_away" }));
    expect(away).toMatchObject({ state: "distracted", alert: true, reason: "inattentive_30s" });
    const absent29 = ticks(newMachine(), 29, tick({ gaze: "face_absent" }));
    expect(absent29.alert).toBe(false);
  });

  it("does not count taking_notes as inattention", () => {
    expect(ticks(newMachine(), 60, tick({ gaze: "taking_notes" }))).toMatchObject({
      state: "focused",
      alert: false,
    });
  });

  // Bug: off tab 60 s then back showed "Mất tập trung" next to 100 for a whole bin.
  it("A: back after 60 s away, score and label recover together", () => {
    const run = play([...off(60), ...on(40)]);
    expect(run[59]).toMatchObject({ state: "distracted", score: 0 });
    expect(run[60]).toMatchObject({ state: "distracted", score: 3 });
    expect(run[70].state).toBe("distracted");
    expect(run[75]).toMatchObject({ state: "distracted", score: 53 }); // hysteresis: leaves only at >= 55
    expect(run[76]).toMatchObject({ state: "drifting", score: 57, alert: false });
    expect(run[89]).toMatchObject({ state: "focused", score: 100 });
    run.forEach((m) => expect(consistent(m)).toBe(true));
  });

  // Bug: leaving right before a bin boundary showed "Tập trung" next to 0 for almost 30 s.
  it("B: leaving at 29 s turns the label as the score falls", () => {
    const run = play([...on(29), ...off(40)]);
    expect(run[30]).toMatchObject({ state: "focused", score: 93 });
    expect(run[38]).toMatchObject({ state: "drifting", score: 67 });
    expect(run[47]).toMatchObject({ state: "distracted", score: 37, alert: false });
    expect(run[58]).toMatchObject({ state: "distracted", alert: true, reason: "off_tab_30s" });
    run.forEach((m) => expect(consistent(m)).toBe(true));
  });

  it("C: repeated short absences raise the alert though none lasts 30 s", () => {
    const flicker = Array.from({ length: 6 }, () => [...on(10), ...off(10)]).flat();
    const run = play([...on(30), ...flicker]);
    const firstAlert = run.findIndex((m) => m.alert);
    expect(firstAlert).toBeGreaterThan(0);
    expect(run[firstAlert]).toMatchObject({ state: "distracted", reason: "repeated_absence_60s" });
    expect(run.slice(firstAlert).every((m) => m.state === "distracted" && m.alert)).toBe(true);
  });

  it("D/E: a 5 s glance every 30 s or one 8 s absence stays focused", () => {
    const glances = Array.from({ length: 6 }, () => [...on(25), ...off(5)]).flat();
    expect(play(glances).every((m) => m.state === "focused" && !m.alert)).toBe(true);
    expect(play([...on(30), ...off(8), ...on(40)]).every((m) => m.state === "focused")).toBe(true);
  });

  it("counts a long throttled tick pro rata and keeps only about 60 s of ticks", () => {
    let m = ticks(newMachine(), 30, tick());
    m = machineOnTick(m, tick({ seconds: 45, onTab: false }));
    expect(m).toMatchObject({ state: "distracted", score: 0, alert: true });
    m = ticks(m, 200, tick());
    expect(m.ticks.reduce((sum, t) => sum + t.seconds, 0)).toBeLessThanOrEqual(61);
    expect(m.state).toBe("focused");
  });
});
