"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addTick,
  binStartFor,
  emptyBin,
  finalizeBin,
  focusScore,
  machineOnBin,
  machineOnTick,
  newMachine,
  type AttentionBin,
  type AttentionState,
  type AttentionTick,
} from "@/lib/attention-bins";
import type { CalibrationQuality } from "@/lib/attention-calibration";
import type { StudyScope } from "@/services/study-assist.service";
import { studyAssistService, type StudyQuizSet } from "@/services/study-assist.service";
import { postAttentionBin } from "@/services/study-attention.service";

export interface AttentionReporterOptions {
  scope?: StudyScope;
  /** Current calibration quality, stamped on every finished bin. */
  getQuality?: () => CalibrationQuality;
  /** Receives the quiz set when the student becomes distracted and the backend issues one. */
  onQuizSet?: (set: StudyQuizSet) => void;
  /** Return false to suppress the trigger (for example while a quiz is already open). */
  canTrigger?: () => boolean;
  /** Called with every finished bin right after it is posted (realtime class pulse for the teacher). */
  onBinClosed?: (bin: AttentionBin) => void;
}

/** Collects 30 s attention bins, runs focused -> drifting -> distracted, posts bins and triggers the quiz. */
export function useAttentionReporter(options: AttentionReporterOptions) {
  const opts = useRef(options);
  opts.current = options;
  const bin = useRef<AttentionBin | null>(null);
  const machine = useRef(newMachine());
  const [attention, setAttention] = useState<{ state: AttentionState; focusScore: number }>({
    state: "focused",
    focusScore: 100,
  });

  const post = useCallback((finished: AttentionBin) => {
    const scope = opts.current.scope;
    if (!scope) return;
    const id = crypto.randomUUID();
    // Same id on the retry keeps the batch idempotent on the server.
    postAttentionBin(scope, finished, id).catch(() => {
      setTimeout(() => void postAttentionBin(scope, finished, id).catch(() => {}), 5000);
    });
  }, []);

  const flush = useCallback(() => {
    const current = bin.current;
    bin.current = null;
    if (!current || current.seconds < 1) return;
    machine.current = machineOnBin(machine.current, focusScore(current));
    const finished = finalizeBin(current, opts.current.getQuality?.() ?? "none", machine.current.state);
    post(finished);
    opts.current.onBinClosed?.(finished);
  }, [post]);

  const onTick = useCallback(
    (tick: AttentionTick, positionSec: number) => {
      const before = machine.current.state;
      const key = binStartFor(positionSec);
      if (bin.current && bin.current.bin_start_sec !== key) flush();
      bin.current = addTick(bin.current ?? emptyBin(key), tick);
      machine.current = machineOnTick(machine.current, tick);
      const { state, reason } = machine.current;
      const score = focusScore(bin.current);
      setAttention((a) => (a.state === state && a.focusScore === score ? a : { state, focusScore: score }));
      const scope = opts.current.scope;
      if (state === "distracted" && before !== "distracted" && scope && opts.current.canTrigger?.() !== false) {
        void studyAssistService
          .triggerIntervention(scope, positionSec, reason ?? "inattentive")
          .then((set) => set && opts.current.onQuizSet?.(set))
          .catch(() => {});
      }
    },
    [flush]
  );

  useEffect(() => flush, [flush]);

  return { attention, onTick, flush };
}
