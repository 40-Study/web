import { describe, expect, it } from "vitest";
import {
  PerclosWindow,
  eulerFromMatrix,
  gazeFromBlendshapes,
} from "./attention-face-metrics";

const rad = (d: number) => (d * Math.PI) / 180;
/** Column-major 4x4 with the given rotation columns and uniform scale. */
function matrix(right: number[], up: number[], forward: number[], scale = 1) {
  return [...right, 0, ...up, 0, ...forward, 0, 0, 0, 0, 1].map((v, i) =>
    [3, 7, 11, 12, 13, 14, 15].includes(i) ? v : v * scale
  );
}

describe("eulerFromMatrix", () => {
  it("reads zero for a face looking straight at the camera", () => {
    const e = eulerFromMatrix(matrix([1, 0, 0], [0, 1, 0], [0, 0, 1]))!;
    expect(e.yaw).toBeCloseTo(0);
    expect(e.pitch).toBeCloseTo(0);
    expect(e.roll).toBeCloseTo(0);
  });

  it("reports yaw for a head turn about the vertical axis", () => {
    const a = rad(25);
    const e = eulerFromMatrix(
      matrix([Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)])
    )!;
    expect(e.yaw).toBeCloseTo(25);
    expect(e.pitch).toBeCloseTo(0);
  });

  it("reports a positive pitch when the head tilts down", () => {
    const a = rad(20);
    // Looking down: the face forward axis points towards negative y (camera y is up).
    const e = eulerFromMatrix(
      matrix([1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)])
    )!;
    expect(e.pitch).toBeCloseTo(20);
    expect(e.yaw).toBeCloseTo(0);
  });

  it("is not affected by the matrix scale and rejects short or degenerate input", () => {
    const e = eulerFromMatrix(matrix([1, 0, 0], [0, 1, 0], [0, 0, 1], 7.5))!;
    expect(e.yaw).toBeCloseTo(0);
    expect(eulerFromMatrix([1, 0, 0])).toBeNull();
    expect(eulerFromMatrix(new Array(16).fill(0))).toBeNull();
  });

  it("reports roll for a head tilt towards the shoulder", () => {
    const a = rad(15);
    const e = eulerFromMatrix(
      matrix([Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1])
    )!;
    expect(e.roll).toBeCloseTo(15);
  });
});

describe("gazeFromBlendshapes", () => {
  const shapes = (m: Record<string, number>) =>
    Object.entries(m).map(([categoryName, score]) => ({ categoryName, score }));

  it("averages blinks and derives gaze offsets", () => {
    const g = gazeFromBlendshapes(
      shapes({
        eyeBlinkLeft: 0.8,
        eyeBlinkRight: 0.6,
        eyeLookInLeft: 0.4,
        eyeLookOutRight: 0.4,
        eyeLookUpLeft: 0.2,
        eyeLookUpRight: 0.2,
        eyeLookDownLeft: 0,
        eyeLookDownRight: 0,
      })
    );
    expect(g.eyeClose).toBeCloseTo(0.7);
    expect(g.irisH).toBeCloseTo(0.4);
    expect(g.irisV).toBeCloseTo(0.2);
  });

  it("defaults missing shapes to zero", () => {
    expect(gazeFromBlendshapes([])).toEqual({ eyeClose: 0, irisH: 0, irisV: 0 });
  });
});

describe("PerclosWindow", () => {
  it("stays at zero until enough frames were seen", () => {
    const w = new PerclosWindow();
    for (let i = 0; i < 9; i++) expect(w.push(i * 400, 0.9)).toBe(0);
  });

  it("is the share of closed frames in the last 30 s", () => {
    const w = new PerclosWindow();
    let value = 0;
    for (let i = 0; i < 20; i++) value = w.push(i * 400, i % 2 ? 0.9 : 0.1);
    expect(value).toBeCloseTo(0.5);
    // Old frames fall out of the window.
    for (let i = 0; i < 20; i++) value = w.push(40_000 + i * 400, 0.1);
    expect(value).toBe(0);
  });
});
