"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LIVE_QUIZ_TRIGGER_SCORE,
  addReviewMoment,
  updateSuspicion,
  type CameraSignal,
  type ReviewMoment,
} from "@/lib/study-assist";
import type { GazeSnapshot } from "@/lib/attention-pipeline";
import { subscribeInteractions } from "@/lib/interaction-tracker";
import { useAttentionReporter, type AttentionReporterOptions } from "./use-attention-reporter";

export interface StudySignalOptions extends Omit<AttentionReporterOptions, "getQuality"> {
  /** Latest gaze classification from `useAttentionCamera`; absent or null gaze means camera off (no penalty). */
  gazeRef?: { current: GazeSnapshot };
}

function cameraSignalFor(gaze: GazeSnapshot["gaze"], active: boolean): CameraSignal {
  if (!active) return "off";
  if (gaze === null) return "calibrating";
  if (gaze === "look_away") return "away";
  if (gaze === "face_absent") return "no_face";
  if (gaze === "drowsy") return "eyes_closed";
  return "present";
}

export function useStudySignals(
  media: HTMLVideoElement | null,
  live: boolean,
  enabled = true,
  startedAt?: string | null,
  options: StudySignalOptions = {}
) {
  const [moments, setMoments] = useState<ReviewMoment[]>([]);
  const [suspicion, setSuspicion] = useState(0);
  const [returnedFromLongAway, setReturnedFromLongAway] = useState(false);
  const [takingNotes, setTakingNotes] = useState(false);
  const [camera, setCamera] = useState<CameraSignal>("off");
  const [observation, setObservation] = useState({ seconds: 0, onTabSeconds: 0 });
  const [position, setPosition] = useState(0);
  const latest = useRef({ takingNotes, camera });
  latest.current = { takingNotes, camera };
  const suspicionRef = useRef(0);
  const positionRef = useRef(0);
  const interactionsRef = useRef(0);
  /** Same off-tab flag the score uses; the class pulse reads it so "Rời tab" never disagrees with the score. */
  const offTabRef = useRef(false);
  const gazeRef = useRef(options.gazeRef);
  gazeRef.current = options.gazeRef;
  const reporter = useAttentionReporter({
    ...options,
    getQuality: () => gazeRef.current?.current.quality ?? "none",
  });
  const onTick = useRef(reporter.onTick);
  onTick.current = reporter.onTick;

  useEffect(() => {
    if (!enabled) return;
    let previous = performance.now();
    const start = performance.now();
    let notesUntil = 0;
    let blurred = typeof document.hasFocus === "function" ? !document.hasFocus() : false;
    let wasOffTab = document.visibilityState === "hidden" || blurred;
    offTabRef.current = wasOffTab;

    const stopInteractions = subscribeInteractions((kind) => {
      if (kind === "press") interactionsRef.current += 1;
    });

    const applyElapsed = (now: number, offTabDuringInterval: boolean, returnedNow: boolean) => {
      const seconds = Math.min(60, Math.max(0, (now - previous) / 1000));
      previous = now;
      if (latest.current.takingNotes) {
        if (!notesUntil) notesUntil = now + 120000;
        if (now > notesUntil) setTakingNotes(false);
      } else notesUntil = 0;
      if (!live && (!media || media.paused || media.ended || media.readyState < 2 || media.seeking))
        return;
      const snapshot = gazeRef.current?.current;
      const cameraSignal = snapshot ? cameraSignalFor(snapshot.gaze, true) : latest.current.camera;
      if (snapshot) setCamera(cameraSignal);
      const nextSuspicion = updateSuspicion(
        suspicionRef.current,
        seconds,
        offTabDuringInterval,
        cameraSignal,
        latest.current.takingNotes
      );
      suspicionRef.current = nextSuspicion;
      setSuspicion(nextSuspicion);
      if (live && returnedNow && nextSuspicion >= LIVE_QUIZ_TRIGGER_SCORE) {
        setReturnedFromLongAway(true);
      }
      setObservation((o) => ({
        seconds: o.seconds + seconds,
        onTabSeconds: o.onTabSeconds + (offTabDuringInterval ? 0 : seconds),
      }));
      if (live) {
        const epoch = startedAt ? Date.parse(startedAt) : NaN;
        positionRef.current = Number.isFinite(epoch)
          ? Math.max(0, (Date.now() - epoch) / 1000)
          : (now - start) / 1000;
        setPosition(positionRef.current);
      }
      const tick = {
        seconds,
        onTab: !offTabDuringInterval,
        gaze: snapshot?.gaze ?? null,
        interactions: interactionsRef.current,
      };
      interactionsRef.current = 0;
      onTick.current(tick, positionRef.current);
    };

    const syncFocusState = (nextBlurred: boolean) => {
      const now = performance.now();
      const prevOffTab = wasOffTab;
      blurred = nextBlurred;
      const nextOffTab = document.visibilityState === "hidden" || blurred;
      wasOffTab = nextOffTab;
      offTabRef.current = nextOffTab;
      applyElapsed(now, prevOffTab, prevOffTab && !nextOffTab);
    };

    const onVisibility = () => syncFocusState(blurred);
    const onBlur = () => syncFocusState(true);
    const onFocus = () => syncFocusState(false);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);

    const interval = setInterval(() => {
      const now = performance.now();
      const offTab = document.visibilityState === "hidden" || blurred;
      wasOffTab = offTab;
      offTabRef.current = offTab;
      applyElapsed(now, offTab, false);
    }, 1000);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      stopInteractions();
    };
  }, [media, live, enabled, startedAt]);

  useEffect(() => {
    if (!media || live || !enabled) return;
    let last = media.currentTime;
    let played = !media.paused;
    const play = () => {
      played = true;
    };
    const clock = () => {
      if (!media.seeking) last = media.currentTime;
      positionRef.current = media.currentTime;
      setPosition(media.currentTime);
    };
    const pause = () => {
      if (played && !media.ended && !media.seeking)
        setMoments((m) => addReviewMoment(m, media.currentTime, "pause"));
    };
    const seek = () => {
      if (played && last - media.currentTime >= 2)
        setMoments((m) => addReviewMoment(m, media.currentTime, "rewind"));
      last = media.currentTime;
    };
    media.addEventListener("play", play);
    media.addEventListener("timeupdate", clock);
    media.addEventListener("pause", pause);
    media.addEventListener("seeking", seek);
    return () => {
      media.removeEventListener("play", play);
      media.removeEventListener("timeupdate", clock);
      media.removeEventListener("pause", pause);
      media.removeEventListener("seeking", seek);
    };
  }, [media, live, enabled]);

  const isOffTab = useCallback(() => offTabRef.current, []);
  const resetSuspicion = useCallback(() => {
    suspicionRef.current = 0;
    setSuspicion(0);
    setReturnedFromLongAway(false);
  }, []);

  const clearLongAwayTrigger = useCallback(() => {
    setReturnedFromLongAway(false);
  }, []);

  return {
    moments,
    suspicion,
    returnedFromLongAway,
    clearLongAwayTrigger,
    takingNotes,
    setTakingNotes,
    camera,
    setCamera,
    observation,
    position,
    resetSuspicion,
    /** Whether the learner is off the tab right now, by the same rule as the score (visibility + window focus). */
    isOffTab,
    /** 30 s bin state machine and the running focus score of the current bin. */
    attention: reporter.attention,
  };
}
