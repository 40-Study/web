"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { studyTimestamp } from "@/lib/study-assist";
import { studyAssistService } from "@/services/study-assist.service";
import type { StudyQuizSet, StudyQuizSubmitResponse } from "@/types/study-session-analytics";
import { StudyQuizResults } from "./study-quiz-results";

/** Thời gian làm bài tối đa của một gói quiz can thiệp. */
export const STUDY_QUIZ_SECONDS = 120;
const LETTERS = ["A", "B", "C", "D", "E", "F"];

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

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Phím gõ trong quiz không được lọt tới phím tắt toàn trang (Space/K phát video, mũi tên tua, B/N/T...).
    event.stopPropagation();
    callbacks.current.onActiveInteraction();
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
    <Dialog
      open
      onOpenChange={(open) => {
        // Chỉ đóng được sau khi có kết quả; đang làm bài thì Escape/bấm ra ngoài không có tác dụng.
        if (!open && phase === "done") callbacks.current.onClose();
      }}
    >
      <DialogContent
        ref={dialogRef}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          dialogRef.current?.focus();
        }}
        onEscapeKeyDown={(event) => {
          if (phase !== "done") event.preventDefault();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => event.stopPropagation()}
        onMouseMove={interactOnMove}
        onMouseDown={interact}
        onTouchStart={interact}
        className="max-w-xl p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="leading-normal">
              {phase === "done" ? "Kết quả câu hỏi kiểm tra" : "Kiểm tra nhanh 2 phút"}
            </DialogTitle>
            <DialogDescription className="mt-1">
              {phase === "done"
                ? "Xem đáp án và quay lại đoạn giảng tương ứng nếu cần."
                : `${quizSet.questions.length} câu về đoạn giảng vừa rồi. Chọn đáp án rồi nộp bài; hết giờ hệ thống tự nộp.`}
            </DialogDescription>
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
          <div>
            <StudyQuizResults quizSet={quizSet} response={response} onSeek={onSeek} />
            <div className="mt-5 flex justify-end">
              <Button type="button" onClick={onClose}>
                Đóng
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-5"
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
                <RadioGroup
                  name={`quiz-${quizSet.id}-${q.id}`}
                  aria-label={`Câu ${index + 1}`}
                  disabled={phase === "submitting"}
                  value={choices[q.id] === undefined ? "" : String(choices[q.id])}
                  onValueChange={(value) => setChoices((c) => ({ ...c, [q.id]: Number(value) }))}
                >
                  {q.options.map((option, optionIndex) => {
                    const id = `quiz-${quizSet.id}-${q.id}-${optionIndex}`;
                    return (
                      <Label
                        key={optionIndex}
                        htmlFor={id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm font-normal hover:bg-muted/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                      >
                        <RadioGroupItem id={id} value={String(optionIndex)} className="mt-0.5" />
                        <span>
                          {LETTERS[optionIndex]}. {option}
                        </span>
                      </Label>
                    );
                  })}
                </RadioGroup>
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
              <Button type="submit" isLoading={phase === "submitting"} loadingText="Đang nộp…">
                {error ? "Thử nộp lại" : "Nộp bài"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
