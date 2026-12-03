"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStudySignals } from "@/hooks/use-study-signals";
import { ApiError, AuthError } from "@/lib/errors";
import { LIVE_QUIZ_TRIGGER_SCORE } from "@/lib/study-assist";
import { studyAssistService } from "@/services/study-assist.service";
import type { StudyQuizSet } from "@/types/study-session-analytics";
import { StudyQuizModal } from "@/components/study-assist/study-quiz-modal";

/** Backend cũng giữ cooldown 5 phút; phía client chặn trước để không gọi lại liên tục. */
const CLIENT_COOLDOWN_MS = 5 * 60_000;
const UNAVAILABLE_STATUSES = [403, 404, 405, 501, 503];
const noop = () => {};

/**
 * Quiz can thiệp 2 phút cho video bài học (VOD). Dùng tín hiệu tập trung có sẵn của học viên
 * (`useStudySignals`: rời tab/mất focus trong lúc video chạy làm tăng điểm nghi ngờ); khi vượt ngưỡng thì xin quiz
 * qua `studyAssistService.triggerIntervention`. Tính năng không có hoặc không dành cho tài khoản này (403/404/…)
 * thì tắt im lặng tới khi đổi bài; không bao giờ làm hỏng player.
 */
export function VodAttentionQuiz({
  lessonId,
  media,
  onSeek,
}: {
  lessonId: string;
  media: HTMLVideoElement | null;
  /** Bấm `[MM:SS]` ở kết quả: tua video tới mốc đó (đóng quiz trước để thấy video). */
  onSeek: (seconds: number) => void;
}) {
  const signals = useStudySignals(media, false, !!media);
  const { suspicion, position, resetSuspicion } = signals;
  const [quizSet, setQuizSet] = useState<StudyQuizSet | null>(null);
  const busy = useRef(false);
  const unavailable = useRef(false);
  const nextAllowedAt = useRef(0);
  const positionRef = useRef(position);
  positionRef.current = position;

  useEffect(() => {
    if (!media || quizSet || busy.current || unavailable.current) return;
    if (suspicion < LIVE_QUIZ_TRIGGER_SCORE || Date.now() < nextAllowedAt.current) return;
    busy.current = true;
    nextAllowedAt.current = Date.now() + CLIENT_COOLDOWN_MS;
    resetSuspicion();
    studyAssistService
      .triggerIntervention({ lesson_id: lessonId }, positionRef.current, "Rời khỏi màn hình học khi video đang chạy")
      .then((set) => {
        if (!set) return;
        media.pause();
        setQuizSet(set);
      })
      .catch((error) => {
        if (error instanceof AuthError || (error instanceof ApiError && UNAVAILABLE_STATUSES.includes(error.status))) {
          unavailable.current = true;
        }
      })
      .finally(() => {
        busy.current = false;
      });
  }, [suspicion, media, quizSet, lessonId, resetSuspicion]);

  const afterSubmit = useCallback(() => {
    nextAllowedAt.current = Date.now() + CLIENT_COOLDOWN_MS;
    resetSuspicion();
  }, [resetSuspicion]);

  if (!quizSet) return null;
  return (
    <StudyQuizModal
      quizSet={quizSet}
      onSubmitted={afterSubmit}
      onClose={() => setQuizSet(null)}
      onActiveInteraction={noop}
      onSeek={(seconds) => {
        setQuizSet(null);
        onSeek(seconds);
      }}
    />
  );
}
