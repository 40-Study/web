/**
 * 30-second attention bins, the 0..100 focus score and the focused -> drifting -> distracted machine.
 * Pure: the hook feeds one tick per elapsed interval and posts finished bins.
 */
import type { CalibrationQuality, GazeClass } from "./attention-calibration";

export const BIN_SECONDS = 30;
export const LOW_FOCUS_SCORE = 55;
const DRIFTING_RUN_SEC = 10;
const DISTRACTED_RUN_SEC = 30;
const INTERACTION_BONUS_PER_EVENT = 2;
const INTERACTION_BONUS_MAX = 10;
/** Gaze can pull the score down to this share of the tab-time score (camera on only). */
const GAZE_WEIGHT = 0.6;

export type AttentionState = "focused" | "drifting" | "distracted";

export interface AttentionTick {
  seconds: number;
  onTab: boolean;
  /** Gaze class for this interval, or null when the camera is off or not calibrated yet. */
  gaze: GazeClass | null;
  interactions: number;
}

export interface AttentionBin {
  bin_start_sec: number;
  on_tab_seconds: number;
  gaze_aligned_seconds: number;
  taking_notes_seconds: number;
  look_away_seconds: number;
  face_absent_seconds: number;
  drowsy_seconds: number;
  interaction_count: number;
  focus_score: number;
  state: AttentionState;
  camera_mode: "on" | "off";
  calibration_quality: CalibrationQuality;
  /** Seconds actually observed in this bin (<= 30); not part of the bin contract. */
  seconds: number;
}

export const binStartFor = (positionSec: number) =>
  Math.floor(Math.max(0, positionSec) / BIN_SECONDS) * BIN_SECONDS;

export const emptyBin = (binStart: number): AttentionBin => ({
  bin_start_sec: binStart,
  on_tab_seconds: 0,
  gaze_aligned_seconds: 0,
  taking_notes_seconds: 0,
  look_away_seconds: 0,
  face_absent_seconds: 0,
  drowsy_seconds: 0,
  interaction_count: 0,
  focus_score: 100,
  state: "focused",
  camera_mode: "off",
  calibration_quality: "none",
  seconds: 0,
});

const GAZE_FIELD: Record<GazeClass, keyof AttentionBin> = {
  aligned: "gaze_aligned_seconds",
  taking_notes: "taking_notes_seconds",
  look_away: "look_away_seconds",
  face_absent: "face_absent_seconds",
  drowsy: "drowsy_seconds",
};

export function addTick(bin: AttentionBin, tick: AttentionTick): AttentionBin {
  const next = { ...bin, seconds: bin.seconds + tick.seconds };
  if (tick.onTab) next.on_tab_seconds += tick.seconds;
  next.interaction_count += tick.interactions;
  if (tick.gaze) {
    (next[GAZE_FIELD[tick.gaze]] as number) += tick.seconds;
    next.camera_mode = "on";
  }
  return next;
}

export const cameraSeconds = (b: AttentionBin) =>
  b.gaze_aligned_seconds +
  b.taking_notes_seconds +
  b.look_away_seconds +
  b.face_absent_seconds +
  b.drowsy_seconds;

/**
 * 0..100. Tab time is the base. With the camera on, look_away / face_absent / drowsy seconds pull the
 * score down (taking_notes never does). With the camera off nothing is penalised beyond tab time.
 * A few mouse/key interactions add up to +10.
 */
export function focusScore(bin: AttentionBin): number {
  if (bin.seconds <= 0) return 100;
  const tabRatio = Math.min(1, bin.on_tab_seconds / bin.seconds);
  const cam = cameraSeconds(bin);
  const bad = bin.look_away_seconds + bin.face_absent_seconds + bin.drowsy_seconds;
  const gazeRatio = cam > 0 ? 1 - bad / cam : 1;
  const bonus =
    tabRatio > 0
      ? Math.min(INTERACTION_BONUS_MAX, bin.interaction_count * INTERACTION_BONUS_PER_EVENT)
      : 0;
  const score = 100 * tabRatio * (1 - GAZE_WEIGHT + GAZE_WEIGHT * gazeRatio) + bonus;
  return Math.round(Math.max(0, Math.min(100, score)));
}

export function finalizeBin(
  bin: AttentionBin,
  quality: CalibrationQuality,
  state: AttentionState
): AttentionBin {
  return { ...bin, focus_score: focusScore(bin), calibration_quality: quality, state };
}

export interface MachineState {
  state: AttentionState;
  /** Continuous seconds without attention (off tab, looking away, absent or drowsy). */
  inattentiveRunSec: number;
  /** Scores of the most recent finished bins, newest last (max 2 kept). */
  recentScores: number[];
  reason: string | null;
}

export const newMachine = (): MachineState => ({
  state: "focused",
  inattentiveRunSec: 0,
  recentScores: [],
  reason: null,
});

export const isInattentive = (tick: AttentionTick) =>
  !tick.onTab || tick.gaze === "look_away" || tick.gaze === "face_absent" || tick.gaze === "drowsy";

function evaluate(m: MachineState, lastTick?: AttentionTick): MachineState {
  const [prev, last] = [m.recentScores.at(-2), m.recentScores.at(-1)];
  const twoLow = prev !== undefined && last !== undefined && prev < LOW_FOCUS_SCORE && last < LOW_FOCUS_SCORE;
  let state: AttentionState = "focused";
  let reason: string | null = null;
  if (m.inattentiveRunSec >= DISTRACTED_RUN_SEC) {
    state = "distracted";
    reason = lastTick && !lastTick.onTab ? "off_tab_30s" : "inattentive_30s";
  } else if (twoLow) {
    state = "distracted";
    reason = "low_focus_2_bins";
  } else if (m.inattentiveRunSec >= DRIFTING_RUN_SEC || (last !== undefined && last < LOW_FOCUS_SCORE)) {
    state = "drifting";
  }
  return { ...m, state, reason };
}

/** Called once per observed interval. */
export function machineOnTick(m: MachineState, tick: AttentionTick): MachineState {
  const run = isInattentive(tick) ? m.inattentiveRunSec + tick.seconds : 0;
  return evaluate({ ...m, inattentiveRunSec: run }, tick);
}

/** Called when a bin is finished with its final score. */
export function machineOnBin(m: MachineState, score: number): MachineState {
  return evaluate({ ...m, recentScores: [...m.recentScores, score].slice(-2) });
}
