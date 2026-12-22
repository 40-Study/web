/**
 * 30-second attention bins (what is stored), the 0..100 focus score and the focused -> drifting -> distracted machine.
 * The machine scores a sliding 30 s window of ticks rather than the current fixed bin: a fixed bin restarts at every
 * boundary, so its score could read 100 one second after a long absence while the state still said "distracted".
 * Pure: the hook feeds one tick per elapsed interval and posts finished bins.
 */
import type { CalibrationQuality, GazeClass } from "./attention-calibration";

export const BIN_SECONDS = 30;
const DRIFTING_RUN_SEC = 10;
const DISTRACTED_RUN_SEC = 30;
/** Live score window: the shown score and the state both read the last 30 s, so they always agree. */
export const SCORE_WINDOW_SEC = 30;
/** Flicker check window: repeated short absences that never reach 30 s in a row. */
export const FLICKER_WINDOW_SEC = 60;
const FLICKER_MIN_EPISODES = 3;
const FLICKER_MAX_SCORE = 55;
/** Hysteresis: a state is entered below `enter` and left only at or above `exit`, so a score near a bound does not flap. */
const DISTRACTED_ENTER = 40;
const DISTRACTED_EXIT = 55;
const DRIFTING_ENTER = 70;
const DRIFTING_EXIT = 80;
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
  /**
   * The learner still shares their status ("Chia sẻ trạng thái", live room). false: the backend never uses this bin for
   * a mid-session parent alert. VOD has no such switch and always sends true.
   */
  shared: boolean;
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
  shared: true,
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

/** One observed interval kept by the machine for its sliding windows. */
interface WindowTick extends AttentionTick {
  inattentive: boolean;
}

export interface MachineState {
  state: AttentionState;
  /** Continuous seconds without attention (off tab, looking away, absent or drowsy). */
  inattentiveRunSec: number;
  /** Ticks covering at most the last FLICKER_WINDOW_SEC seconds, newest last. */
  ticks: WindowTick[];
  /** Focus score of the last SCORE_WINDOW_SEC seconds: the number shown next to the state. */
  score: number;
  /**
   * Strict "the learner is really gone" signal that may interrupt with a quiz: 30 s of continuous inattention or
   * repeated absences. A low window score alone only changes the label.
   */
  alert: boolean;
  /** Why `alert` is set; null while it is not. */
  reason: string | null;
}

export const newMachine = (): MachineState => ({
  state: "focused",
  inattentiveRunSec: 0,
  ticks: [],
  score: 100,
  alert: false,
  reason: null,
});

export const isInattentive = (tick: AttentionTick) =>
  !tick.onTab || tick.gaze === "look_away" || tick.gaze === "face_absent" || tick.gaze === "drowsy";

/**
 * Aggregates the newest `span` seconds of ticks into a bin and scores it with `focusScore`. A tick straddling the
 * window edge counts pro rata. Seconds not observed yet (just joined) count as attentive, so the first second off tab
 * does not read as 0.
 */
function windowScore(ticks: readonly WindowTick[], span: number): number {
  let bin = emptyBin(0);
  let left = span;
  for (let i = ticks.length - 1; i >= 0 && left > 0; i--) {
    const t = ticks[i];
    const take = Math.min(t.seconds, left);
    if (take <= 0) continue;
    const share = take / t.seconds;
    bin = addTick(bin, { ...t, seconds: take, interactions: t.interactions * share });
    left -= take;
  }
  if (left > 0) bin = addTick(bin, { seconds: left, onTab: true, gaze: null, interactions: 0 });
  return focusScore(bin);
}

/**
 * Inattentive stretches that overlap the newest `span` seconds, including one that began before the window. Counting
 * stretch starts instead would drop to 2 as the oldest start slides out, so steady flickering would toggle the alert.
 */
function episodesWithin(ticks: readonly WindowTick[], span: number): number {
  let count = 0;
  let covered = 0;
  for (let i = ticks.length - 1; i >= 0 && covered < span; i--) {
    const t = ticks[i];
    covered += t.seconds;
    const olderAttentive = i === 0 || !ticks[i - 1].inattentive;
    if (t.inattentive && (olderAttentive || covered >= span)) count++;
  }
  return count;
}

function keepWindow(ticks: WindowTick[]): WindowTick[] {
  let total = ticks.reduce((sum, t) => sum + t.seconds, 0);
  let from = 0;
  while (from < ticks.length - 1 && total - ticks[from].seconds >= FLICKER_WINDOW_SEC) {
    total -= ticks[from].seconds;
    from++;
  }
  return from ? ticks.slice(from) : ticks;
}

function nextState(
  prev: AttentionState,
  score: number,
  runSec: number,
  alert: boolean
): AttentionState {
  if (alert || score < DISTRACTED_ENTER) return "distracted";
  if (prev === "distracted" && score < DISTRACTED_EXIT) return "distracted";
  if (score < DRIFTING_ENTER || runSec >= DRIFTING_RUN_SEC) return "drifting";
  if (prev !== "focused" && score < DRIFTING_EXIT) return "drifting";
  return "focused";
}

/** Called once per observed interval. */
export function machineOnTick(m: MachineState, tick: AttentionTick): MachineState {
  const inattentive = isInattentive(tick);
  const run = inattentive ? m.inattentiveRunSec + tick.seconds : 0;
  const ticks = keepWindow([...m.ticks, { ...tick, inattentive }]);
  const score = windowScore(ticks, SCORE_WINDOW_SEC);
  let reason: string | null = null;
  if (run >= DISTRACTED_RUN_SEC) reason = tick.onTab ? "inattentive_30s" : "off_tab_30s";
  else if (
    episodesWithin(ticks, FLICKER_WINDOW_SEC) >= FLICKER_MIN_EPISODES &&
    windowScore(ticks, FLICKER_WINDOW_SEC) < FLICKER_MAX_SCORE
  )
    reason = "repeated_absence_60s";
  // The state reads only this tick's signals. The alert is then latched while the state stays "distracted", so one
  // absence episode fires at most one quiz even when the repeated-absence check flips around its bounds.
  const state = nextState(m.state, score, run, reason !== null);
  if (state !== "distracted") reason = null;
  else if (reason === null && m.alert) reason = m.reason;
  const alert = reason !== null;
  return { state, inattentiveRunSec: run, ticks, score, alert, reason };
}
