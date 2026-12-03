"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAttentionCamera } from "@/hooks/use-attention-camera";
import { useStudySignals } from "@/hooks/use-study-signals";
import type { InterventionQuizSet } from "@/services/study-attention.service";
import { AttentionCameraConsent } from "./attention-camera-consent";
import { StudyQuizModal } from "./study-quiz-modal";

/**
 * Student side of the live room: opt-in camera consent, attention bins posted to the backend and the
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
  const [cameraOn, setCameraOn] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [quizSet, setQuizSet] = useState<InterventionQuizSet | null>(null);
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
          onEnable={() => setCameraOn(true)}
          onDisable={() => setCameraOn(false)}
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
