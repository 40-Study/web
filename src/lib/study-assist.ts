import type { VttCue } from "@/lib/vtt-parser";

export type CameraSignal = "off" | "calibrating" | "present" | "away" | "eyes_closed" | "no_face";
export interface ReviewMoment {
  start: number;
  end: number;
  pauses: number;
  rewinds: number;
}

export const LIVE_QUIZ_TRIGGER_SCORE = 80;
export const LIVE_QUIZ_WARNING_SCORE = 40;
export const LIVE_QUIZ_WARNING_GRACE_MS = 10_000;
export const LIVE_NO_CAM_CHECKIN_MS = 12 * 60_000;

export function updateSuspicion(
  score: number,
  seconds: number,
  offTab: boolean,
  camera: CameraSignal,
  takingNotes: boolean
): number {
  const cameraAway = ["away", "eyes_closed", "no_face"].includes(camera);
  // Pausing and watching without mouse/keyboard input are valid ways to study.
  const rate = offTab ? 2 : cameraAway ? (takingNotes ? 0.25 : 2) : -1;
  return Math.min(100, Math.max(0, score + Math.max(0, seconds) * rate));
}

export function shouldTriggerLiveQuiz(params: {
  suspicion: number;
  warningElapsedMs: number;
  returnedFromLongAway: boolean;
  cameraEnabled: boolean;
  activeSinceCheckinMs: number;
}): boolean {
  if (params.returnedFromLongAway) return true;
  if (
    params.suspicion >= LIVE_QUIZ_TRIGGER_SCORE &&
    params.warningElapsedMs >= LIVE_QUIZ_WARNING_GRACE_MS
  ) {
    return true;
  }
  if (!params.cameraEnabled && params.activeSinceCheckinMs >= LIVE_NO_CAM_CHECKIN_MS) {
    return true;
  }
  return false;
}

export function addReviewMoment(
  moments: ReviewMoment[],
  position: number,
  kind: "pause" | "rewind"
): ReviewMoment[] {
  if (!Number.isFinite(position) || position < 0) return moments;
  const start = Math.floor(position / 30) * 30;
  const next = moments.map((m) => ({ ...m }));
  let moment = next.find((m) => m.start === start);
  if (!moment) {
    moment = { start, end: start + 30, pauses: 0, rewinds: 0 };
    next.push(moment);
  }
  if (kind === "pause") moment.pauses++;
  else moment.rewinds++;
  return next.sort((a, b) => a.start - b.start).slice(-500);
}

/** Keep source timestamps and prioritize the most revisited knowledge, within the API context budget. */
export function reviewContext(
  cues: VttCue[],
  moments: ReviewMoment[],
  position: number
): { start: number; end: number; text: string }[] {
  const watched = cues.filter((c) => c.start <= position);
  const ranked = [...moments]
    .sort((a, b) => b.pauses + b.rewinds * 2 - (a.pauses + a.rewinds * 2))
    .slice(0, 8);
  const preferred = watched.filter((c) =>
    ranked.some((m) => c.start < m.end + 30 && c.end > Math.max(0, m.start - 30))
  );
  const selected = preferred.length ? preferred : watched.slice(-100);
  let budget = 0;
  return selected
    .filter((c) => {
      budget += c.text.length;
      return budget <= 11000;
    })
    .map(({ start, end, text }) => ({ start, end, text }));
}

export function studyTimestamp(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)
    .toString()
    .padStart(2, "0")}:${(whole % 60).toString().padStart(2, "0")}`;
}
