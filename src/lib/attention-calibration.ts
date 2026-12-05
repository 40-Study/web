/**
 * Screen-axis calibration and the gaze/posture classifier. Pure and time-driven by `sample.t` (ms),
 * so every transition is unit-testable without a camera, worker or timers.
 */
import type { FaceSample } from "./attention-face-metrics";

export type CalibrationQuality = "none" | "initial" | "quiz_calibrated";
export type GazeClass = "aligned" | "taking_notes" | "look_away" | "face_absent" | "drowsy";

export interface Baseline {
  yaw0: number;
  pitch0: number;
  irisH0: number;
  irisV0: number;
}

export const INITIAL_CALIBRATION_MS = 3000;
const INITIAL_MIN_SAMPLES = 3;
export const EMA_ALPHA = 0.15;
/** Largest single-sample step an online update may take (Huber-style clip), per axis. */
const EMA_CLIP = { angle: 12, iris: 0.12 };
/** Beyond this the student is clearly not looking at the quiz, so the sample is ignored. */
const EMA_REJECT_ANGLE = 30;
export const INTERACTION_WINDOW_MS = 5000;
const STABLE_WINDOW = 4;
const STABLE_RANGE_DEG = 6;

export const THRESHOLDS = {
  alignedYaw: 18,
  alignedPitch: 16,
  notesMin: 16,
  notesMax: 26,
  notesMaxMs: 12_000,
  lookAwayDeg: 22,
  lookAwayMs: 8000,
  faceAbsentMs: 8000,
  drowsyEyeClose: 0.65,
  drowsyMs: 3000,
  drowsyPerclos: 0.35,
} as const;

const median = (values: number[]) => {
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

export function medianBaseline(samples: FaceSample[]): Baseline | null {
  const present = samples.filter((s) => s.present);
  if (present.length < INITIAL_MIN_SAMPLES) return null;
  return {
    yaw0: median(present.map((s) => s.yaw)),
    pitch0: median(present.map((s) => s.pitch)),
    irisH0: median(present.map((s) => s.irisH)),
    irisV0: median(present.map((s) => s.irisV)),
  };
}

export interface CalibrationState {
  baseline: Baseline | null;
  quality: CalibrationQuality;
  /** Samples collected during the initial 3 s window. */
  pending: FaceSample[];
  startedAt: number | null;
}

export const newCalibration = (): CalibrationState => ({
  baseline: null,
  quality: "none",
  pending: [],
  startedAt: null,
});

/** Initial calibration: median of the first 3 s of face samples (student looks at the video centre). */
export function feedInitialCalibration(state: CalibrationState, sample: FaceSample): CalibrationState {
  if (state.baseline) return state;
  const startedAt = state.startedAt ?? sample.t;
  const pending = sample.present ? [...state.pending, sample] : state.pending;
  if (sample.t - startedAt < INITIAL_CALIBRATION_MS) return { ...state, startedAt, pending };
  const baseline = medianBaseline(pending);
  if (!baseline) return { ...state, startedAt: sample.t, pending: [] };
  return { baseline, quality: "initial", pending: [], startedAt };
}

export function isFaceStable(recent: FaceSample[]): boolean {
  const tail = recent.slice(-STABLE_WINDOW);
  if (tail.length < STABLE_WINDOW || tail.some((s) => !s.present)) return false;
  const range = (pick: (s: FaceSample) => number) => {
    const v = tail.map(pick);
    return Math.max(...v) - Math.min(...v);
  };
  return range((s) => s.yaw) <= STABLE_RANGE_DEG && range((s) => s.pitch) <= STABLE_RANGE_DEG;
}

export interface RecalibrationContext {
  quizActive: boolean;
  faceStable: boolean;
  tabForeground: boolean;
  /** `performance.now()`-style ms of the last mouse/key interaction, or null. */
  lastInteractionAt: number | null;
  now: number;
}

/** Online recalibration only runs while a quiz is open and the student is visibly reading it. */
export function canRecalibrate(ctx: RecalibrationContext): boolean {
  return (
    ctx.quizActive &&
    ctx.faceStable &&
    ctx.tabForeground &&
    ctx.lastInteractionAt !== null &&
    ctx.now - ctx.lastInteractionAt <= INTERACTION_WINDOW_MS
  );
}

const clip = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

function emaAxis(base: number, sample: number, limit: number, alpha: number) {
  return base + alpha * clip(sample - base, limit);
}

/** Robust EMA (alpha 0.15, clipped innovation); gross outliers leave the baseline untouched. */
export function recalibrate(
  state: CalibrationState,
  sample: FaceSample,
  alpha = EMA_ALPHA
): CalibrationState {
  const base = state.baseline;
  if (!base || !sample.present) return state;
  if (
    Math.abs(sample.yaw - base.yaw0) > EMA_REJECT_ANGLE ||
    Math.abs(sample.pitch - base.pitch0) > EMA_REJECT_ANGLE
  )
    return state;
  return {
    ...state,
    quality: "quiz_calibrated",
    baseline: {
      yaw0: emaAxis(base.yaw0, sample.yaw, EMA_CLIP.angle, alpha),
      pitch0: emaAxis(base.pitch0, sample.pitch, EMA_CLIP.angle, alpha),
      irisH0: emaAxis(base.irisH0, sample.irisH, EMA_CLIP.iris, alpha),
      irisV0: emaAxis(base.irisV0, sample.irisV, EMA_CLIP.iris, alpha),
    },
  };
}

export interface ClassifierState {
  current: GazeClass;
  absentSince: number | null;
  drowsySince: number | null;
  awaySince: number | null;
  notesSince: number | null;
}

export const newClassifier = (): ClassifierState => ({
  current: "aligned",
  absentSince: null,
  drowsySince: null,
  awaySince: null,
  notesSince: null,
});

/**
 * Hysteresis classifier. Precedence: face_absent > drowsy > (taking_notes | look_away) > aligned.
 * Deviations between the "aligned" and "look away" thresholds keep the previous class instead of flapping.
 */
export function classifyStep(
  state: ClassifierState,
  sample: FaceSample,
  baseline: Baseline
): ClassifierState {
  const t = sample.t;
  const T = THRESHOLDS;
  if (!sample.present) {
    const absentSince = state.absentSince ?? t;
    return {
      ...state,
      absentSince,
      drowsySince: null,
      awaySince: null,
      notesSince: null,
      current: t - absentSince >= T.faceAbsentMs ? "face_absent" : state.current,
    };
  }
  const drowsySince = sample.eyeClose > T.drowsyEyeClose ? (state.drowsySince ?? t) : null;
  const next = { ...state, absentSince: null, drowsySince };
  if ((drowsySince !== null && t - drowsySince >= T.drowsyMs) || sample.perclos > T.drowsyPerclos)
    return { ...next, current: "drowsy" };

  const dyaw = Math.abs(sample.yaw - baseline.yaw0);
  const dpitch = sample.pitch - baseline.pitch0;
  if (dyaw <= T.alignedYaw && Math.abs(dpitch) <= T.alignedPitch)
    return { ...next, current: "aligned", awaySince: null, notesSince: null };

  const notesPosture = dpitch > T.notesMin && dpitch <= T.notesMax && dyaw <= T.alignedYaw;
  if (notesPosture) {
    const notesSince = state.notesSince ?? t;
    const away = t - notesSince >= T.notesMaxMs;
    return {
      ...next,
      notesSince,
      awaySince: away ? (state.awaySince ?? t) : null,
      current: away ? "look_away" : "taking_notes",
    };
  }
  if (Math.max(dyaw, Math.abs(dpitch)) > T.lookAwayDeg) {
    const awaySince = state.awaySince ?? t;
    return {
      ...next,
      notesSince: null,
      awaySince,
      current: t - awaySince >= T.lookAwayMs ? "look_away" : state.current,
    };
  }
  return { ...next, notesSince: null, awaySince: null };
}
