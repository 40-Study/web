/**
 * Pure maths turning MediaPipe FaceLandmarker output into the signals the attention classifier uses.
 * Kept free of DOM/worker APIs so it is unit-testable; the worker only forwards MediaPipe results here.
 */

/** One analysed frame. Angles are degrees; `pitch` is positive when the head tilts DOWN. */
export interface FaceSample {
  /** Capture time in ms (monotonic, same clock for all samples). */
  t: number;
  present: boolean;
  yaw: number;
  pitch: number;
  roll: number;
  /** Horizontal / vertical gaze offsets from the eye blendshapes, -1..1. */
  irisH: number;
  irisV: number;
  /** Mean eye-blink blendshape, 0 (open) .. 1 (closed). */
  eyeClose: number;
  /** Share of recent frames with the eyes closed, 0..1. */
  perclos: number;
}

export interface BlendshapeCategory {
  categoryName: string;
  score: number;
}

const DEG = 180 / Math.PI;
/** A frame counts as "eyes closed" for PERCLOS above this blink score (same bar as the drowsy rule). */
export const EYE_CLOSED_SCORE = 0.65;
export const PERCLOS_WINDOW_MS = 30_000;
const PERCLOS_MIN_SAMPLES = 10;

/**
 * Head pose from MediaPipe's 4x4 facial transformation matrix (column-major, camera space x right,
 * y up, z towards the viewer; the face looks along its own +z axis). Scale is removed per column.
 */
export function eulerFromMatrix(data: ArrayLike<number>): { yaw: number; pitch: number; roll: number } | null {
  if (data.length < 16) return null;
  const col = (c: number) => {
    const x = data[c * 4];
    const y = data[c * 4 + 1];
    const z = data[c * 4 + 2];
    const n = Math.hypot(x, y, z);
    return n > 1e-9 ? [x / n, y / n, z / n] : null;
  };
  const right = col(0);
  const forward = col(2);
  if (!right || !forward) return null;
  return {
    yaw: Math.atan2(forward[0], forward[2]) * DEG,
    pitch: Math.atan2(-forward[1], Math.hypot(forward[0], forward[2])) * DEG,
    roll: Math.atan2(right[1], right[0]) * DEG,
  };
}

const score = (shapes: Map<string, number>, name: string) => shapes.get(name) ?? 0;

/** Eye-close and gaze offsets from the blendshape list (left/right are the subject's own sides). */
export function gazeFromBlendshapes(categories: BlendshapeCategory[]): {
  eyeClose: number;
  irisH: number;
  irisV: number;
} {
  const s = new Map(categories.map((c) => [c.categoryName, c.score]));
  const towardSubjectRight =
    (score(s, "eyeLookInLeft") + score(s, "eyeLookOutRight")) / 2 -
    (score(s, "eyeLookOutLeft") + score(s, "eyeLookInRight")) / 2;
  const up = (score(s, "eyeLookUpLeft") + score(s, "eyeLookUpRight")) / 2;
  const down = (score(s, "eyeLookDownLeft") + score(s, "eyeLookDownRight")) / 2;
  return {
    eyeClose: (score(s, "eyeBlinkLeft") + score(s, "eyeBlinkRight")) / 2,
    irisH: towardSubjectRight,
    irisV: up - down,
  };
}

/** Sliding window share of eyes-closed frames (PERCLOS). Returns 0 until enough frames are seen. */
export class PerclosWindow {
  private frames: { t: number; closed: boolean }[] = [];

  push(t: number, eyeClose: number): number {
    this.frames.push({ t, closed: eyeClose > EYE_CLOSED_SCORE });
    const min = t - PERCLOS_WINDOW_MS;
    while (this.frames.length && this.frames[0].t < min) this.frames.shift();
    if (this.frames.length < PERCLOS_MIN_SAMPLES) return 0;
    return this.frames.filter((f) => f.closed).length / this.frames.length;
  }

  reset() {
    this.frames = [];
  }
}

export function absentSample(t: number): FaceSample {
  return { t, present: false, yaw: 0, pitch: 0, roll: 0, irisH: 0, irisV: 0, eyeClose: 0, perclos: 0 };
}
