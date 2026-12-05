/**
 * Glue between raw face samples and the gaze class the study signals consume:
 * initial 3 s calibration -> hysteresis classifier, with quiz-anchored online recalibration.
 */
import {
  canRecalibrate,
  classifyStep,
  feedInitialCalibration,
  isFaceStable,
  newCalibration,
  newClassifier,
  recalibrate,
  type CalibrationQuality,
  type GazeClass,
} from "./attention-calibration";
import type { FaceSample } from "./attention-face-metrics";

export interface GazeSnapshot {
  /** null until the initial calibration finished (nothing is claimed about gaze before that). */
  gaze: GazeClass | null;
  quality: CalibrationQuality;
}

export interface PipelineContext {
  quizActive: boolean;
  tabForeground: boolean;
  lastInteractionAt: number | null;
  now: number;
}

const RECENT_SAMPLES = 8;

export function createAttentionPipeline() {
  let calibration = newCalibration();
  let classifier = newClassifier();
  let recent: FaceSample[] = [];

  return {
    push(sample: FaceSample, ctx: PipelineContext): GazeSnapshot {
      recent = [...recent, sample].slice(-RECENT_SAMPLES);
      if (!calibration.baseline) {
        calibration = feedInitialCalibration(calibration, sample);
        return { gaze: null, quality: calibration.quality };
      }
      classifier = classifyStep(classifier, sample, calibration.baseline);
      if (canRecalibrate({ ...ctx, faceStable: isFaceStable(recent) }))
        calibration = recalibrate(calibration, sample);
      return { gaze: classifier.current, quality: calibration.quality };
    },
    reset() {
      calibration = newCalibration();
      classifier = newClassifier();
      recent = [];
    },
  };
}
