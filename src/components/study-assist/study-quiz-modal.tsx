"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Loader2 } from "lucide-react";
import { studyTimestamp } from "@/lib/study-assist";
import { studyAssistService } from "@/services/study-assist.service";
import type { StudyQuizSet, StudyQuizSubmitResponse } from "@/types/study-session-analytics";
import { StudyQuizResults } from "./study-quiz-results";

/** Thời gian làm bài tối đa của một gói quiz can thiệp. */
export const STUDY_QUIZ_SECONDS = 120;
const LETTERS = ["A", "B", "C", "D", "E", "F"];
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export interface StudyQuizModalProps {
  quizSet: StudyQuizSet;
  /** Gọi đúng một lần sau khi server chấm xong (nộp tay hoặc tự nộp khi hết giờ). */
  onSubmitted: (response: StudyQuizSubmitResponse) => void;
  onClose: () => void;
  /** Chuột/phím/chạm bên trong modal: tín hiệu học viên đang đọc và chọn đáp án (dùng hiệu chuẩn ánh nhìn). */
  onActiveInteraction: () => void;
  /** Chỉ VOD: bấm `[MM:SS]` ở màn kết quả để tua video tới đoạn lời giảng gốc. */
  onSeek?: (seconds: number) => void;
}

/** Mousemove bắn rất dày; chỉ báo tối đa một lần mỗi khoảng này (chuột bấm, phím, chạm vẫn báo ngay). */
export const MOUSE_INTERACTION_THROTTLE_MS = 500;

/**
 * Thời gian làm bài tính từ lúc modal nhận gói quiz (đồng hồ máy học viên) cộng khoảng `deadline - issued_at`
 * của server. Không dùng mốc deadline tuyệt đối nên lệch đồng hồ và độ trễ sinh câu hỏi không ăn vào 2 phút.
 */
function quizDurationMs(quizSet: StudyQuizSet) {
  const span = Date.parse(quizSet.deadline) - Date.parse(quizSet.issued_at);
  const seconds = Number.isFinite(span) && span > 0 ? Math.min(STUDY_QUIZ_SECONDS, span / 1000) : STUDY_QUIZ_SECONDS;
  return seconds * 1000;
}

function remainingSeconds(endsAt: number) {
  return Math.max(0, Math.min(STUDY_QUIZ_SECONDS, Math.ceil((endsAt - Date.now()) / 1000)));
}

/** Quiz can thiệp 2 phút, căn giữa vùng học; đếm ngược 02:00 → 00:00 và tự nộp khi hết giờ. */
export function StudyQuizModal({
  quizSet,
  onSubmitted,
  onClose,
  onActiveInteraction,
  onSeek,
}: StudyQuizModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [endsAt] = useState(() => Date.now() + quizDurationMs(quizSet));
  const [secondsLeft, setSecondsLeft] = useState(() => remainingSeconds(endsAt));
  const [choices, setChoices] = useState<Record<string, number>>({});
  const [phase, setPhase] = useState<"answering" | "submitting" | "done">("answering");
  const [response, setResponse] = useState<StudyQuizSubmitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const choicesRef = useRef(choices);
  choicesRef.current = choices;
  const callbacks = useRef({ onSubmitted, onClose, onActiveInteraction });
  callbacks.current = { onSubmitted, onClose, onActiveInteraction };
  const submitting = useRef(false);
  const autoSubmitted = useRef(false);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setPhase("submitting");
    setError(null);
    try {
      const result = await studyAssistService.submitIntervention(
        quizSet.id,
        quizSet.questions.map((q) => ({ question_id: q.id, choice: choicesRef.current[q.id] ?? null }))
      );
      setResponse(result);
      setPhase("done");
      callbacks.current.onSubmitted(result);
    } catch {
      submitting.current = false;
      setPhase("answering");
      setError("Chưa nộp được bài. Vui lòng kiểm tra kết nối rồi thử lại.");
    }
  }, [quizSet]);

  useEffect(() => {
    if (phase !== "answering") return;
    const timer = setInterval(() => setSecondsLeft(remainingSeconds(endsAt)), 250);
    return () => clearInterval(timer);
  }, [phase, endsAt]);

  useEffect(() => {
    if (secondsLeft > 0 || phase !== "answering" || autoSubmitted.current) return;
    autoSubmitted.current = true;
    void submit();
  }, [secondsLeft, phase, submit]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Phím gõ trong quiz không được lọt tới phím tắt toàn trang (Space/K phát video, mũi tên tua, B/N/T...).
    event.stopPropagation();
    callbacks.current.onActiveInteraction();
    if (event.key === "Escape" && phase === "done") {
      event.stopPropagation();
      callbacks.current.onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!nodes?.length) {
      event.preventDefault();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const urgent = secondsLeft <= 30;
  const announce = [60, 30, 10].includes(secondsLeft) ? `Còn ${secondsLeft} giây` : "";
  const interact = () => callbacks.current.onActiveInteraction();
  const lastMove = useRef(0);
  const interactOnMove = () => {
    const now = Date.now();
    if (now - lastMove.current < MOUSE_INTERACTION_THROTTLE_MS) return;
    lastMove.current = now;
    interact();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => event.stopPropagation()}
        onMouseMove={interactOnMove}
        onMouseDown={interact}
        onTouchStart={interact}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border bg-card p-5 text-foreground shadow-2xl outline-none sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              {phase === "done" ? "Kết quả câu hỏi kiểm tra" : "Kiểm tra nhanh 2 phút"}
            </h2>
            <p id={descId} className="mt-1 text-sm text-muted-foreground">
              {phase === "done"
                ? "Xem đáp án và quay lại đoạn giảng tương ứng nếu cần."
                : `${quizSet.questions.length} câu về đoạn giảng vừa rồi. Chọn đáp án rồi nộp bài; hết giờ hệ thống tự nộp.`}
            </p>
          </div>
          {phase !== "done" && (
            <span
              role="timer"
              aria-label={`Thời gian còn lại ${studyTimestamp(secondsLeft)}`}
              className={`shrink-0 rounded-lg px-3 py-1 font-mono text-lg font-semibold tabular-nums ${urgent ? "bg-red-500/10 text-red-600" : "bg-muted"}`}
            >
              {studyTimestamp(secondsLeft)}
            </span>
          )}
        </div>
        <p role="status" aria-live="polite" className="sr-only">
          {announce}
        </p>

        {phase === "done" && response ? (
          <div className="mt-4">
            <StudyQuizResults quizSet={quizSet} response={response} onSeek={onSeek} />
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form
            className="mt-4 space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {quizSet.questions.map((q, index) => (
              <fieldset key={q.id} className="space-y-2" disabled={phase === "submitting"}>
                <legend className="text-sm font-medium">
                  Câu {index + 1}. {q.question}
                </legend>
                {q.options.map((option, optionIndex) => (
                  <label
                    key={optionIndex}
                    className="flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted/50 has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                  >
                    <input
                      type="radio"
                      name={`quiz-${quizSet.id}-${q.id}`}
                      checked={choices[q.id] === optionIndex}
                      onChange={() => setChoices((c) => ({ ...c, [q.id]: optionIndex }))}
                      className="mt-0.5"
                    />
                    <span>
                      {LETTERS[optionIndex]}. {option}
                    </span>
                  </label>
                ))}
              </fieldset>
            ))}
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                Đã chọn {Object.keys(choices).length}/{quizSet.questions.length} câu
              </span>
              <button
                type="submit"
                disabled={phase === "submitting"}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                {phase === "submitting" && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                {phase === "submitting" ? "Đang nộp…" : error ? "Thử nộp lại" : "Nộp bài"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
