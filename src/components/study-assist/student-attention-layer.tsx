"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAttentionCamera } from "@/hooks/use-attention-camera";
import { useStudySignals } from "@/hooks/use-study-signals";
import type { StudyQuizSet } from "@/services/study-assist.service";
import { AttentionCameraConsent } from "./attention-camera-consent";
import { StudyQuizModal } from "./study-quiz-modal";

const CAMERA_OPT_OUT_KEY = "study-attention-camera-opt-out";

function readOptOut(): boolean {
  try {
    return window.localStorage.getItem(CAMERA_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function writeOptOut(optOut: boolean) {
  try {
    if (optOut) window.localStorage.setItem(CAMERA_OPT_OUT_KEY, "1");
    else window.localStorage.removeItem(CAMERA_OPT_OUT_KEY);
  } catch {
    /* private mode: the choice just does not persist */
  }
}

/**
 * Student side of the live room: camera tracking that asks the browser for permission as soon as the student joins
 * (unless they switched it off before, which is remembered), attention bins posted to the backend and the
 * 2-minute intervention quiz. Mounted inside the (relatively positioned) video area so the quiz modal
 * is centred on it. With the camera off only tab time and interactions count, with no penalty.
 */
export function StudentAttentionLayer({
  sessionId,
  startedAt,
}: {
  sessionId: string;
  startedAt?: string | null;
}) {
  const [cameraOn, setCameraOn] = useState(() => !readOptOut());
  const [dismissed, setDismissed] = useState(false);
  const [quizSet, setQuizSet] = useState<StudyQuizSet | null>(null);
  const camera = useAttentionCamera(cameraOn);
  const quizOpen = useRef(false);
  quizOpen.current = quizSet !== null;
  const scope = useMemo(() => ({ session_id: sessionId }), [sessionId]);

  useStudySignals(null, true, true, startedAt, {
    scope,
    gazeRef: camera.gazeRef,
    onQuizSet: setQuizSet,
    canTrigger: () => !quizOpen.current,
  });

  const { setQuizActive } = camera;
  useEffect(() => setQuizActive(quizSet !== null), [quizSet, setQuizActive]);

  return (
    <>
      <div className="absolute bottom-3 left-3 z-30">
        <AttentionCameraConsent
          enabled={cameraOn}
          status={camera.status}
          error={camera.error}
          dismissed={dismissed}
          onEnable={() => {
            writeOptOut(false);
            setCameraOn(true);
          }}
          onDisable={() => {
            writeOptOut(true);
            setCameraOn(false);
          }}
          onDismiss={() => setDismissed(true)}
        />
      </div>
      {quizSet && (
        <StudyQuizModal
          quizSet={quizSet}
          onSubmitted={() => undefined}
          onClose={() => setQuizSet(null)}
          onActiveInteraction={camera.noteInteraction}
        />
      )}
    </>
  );
}
