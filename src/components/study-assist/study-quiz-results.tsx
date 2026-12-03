import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { studyTimestamp } from "@/lib/study-assist";
import type { StudyQuizSet, StudyQuizSubmitResponse } from "@/types/study-session-analytics";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/** Liên kết `[MM:SS]` tới đoạn lời giảng gốc; không có `onSeek` thì chỉ hiện mốc thời gian. */
export function StudyTimestampLink({
  seconds,
  onSeek,
  className,
}: {
  seconds: number;
  onSeek?: (seconds: number) => void;
  className?: string;
}) {
  const label = `[${studyTimestamp(seconds)}]`;
  if (!onSeek) return <span className={cn("font-mono", className)}>{label}</span>;
  return (
    <button
      type="button"
      onClick={() => onSeek(seconds)}
      aria-label={`Xem lại đoạn giảng tại ${studyTimestamp(seconds)}`}
      className={cn(
        "rounded font-mono font-medium text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
        className
      )}
    >
      {label}
    </button>
  );
}

/** Kết quả sau khi nộp: điểm, đáp án đúng, giải thích và mốc `[MM:SS]` trích lời thầy. */
export function StudyQuizResults({
  quizSet,
  response,
  onSeek,
}: {
  quizSet: StudyQuizSet;
  response: StudyQuizSubmitResponse;
  onSeek?: (seconds: number) => void;
}) {
  const byId = new Map(response.results.map((r) => [r.question_id, r]));
  return (
    <div className="space-y-4">
      <p className="text-base font-semibold" data-testid="study-quiz-score">
        Đúng {response.correct}/{response.total} câu
      </p>
      {response.timed_out && (
        <p className="text-sm text-muted-foreground">
          Đã hết 2 phút, các câu chưa chọn được tính là chưa đúng.
        </p>
      )}
      <ol className="space-y-4">
        {quizSet.questions.map((q, index) => {
          const result = byId.get(q.id);
          return (
            <li key={q.id} className="rounded-xl border bg-muted/30 p-4">
              <p className="text-sm font-medium">
                Câu {index + 1}. {q.question}
              </p>
              <ul className="mt-3 space-y-1.5">
                {q.options.map((option, optionIndex) => {
                  const isCorrect = result?.correct_answer === optionIndex;
                  const isChosen = result?.choice === optionIndex;
                  return (
                    <li
                      key={optionIndex}
                      data-correct={isCorrect || undefined}
                      className={cn(
                        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                        isCorrect
                          ? "border-emerald-500/50 bg-emerald-500/10"
                          : isChosen
                            ? "border-red-500/40 bg-red-500/10"
                            : "border-transparent"
                      )}
                    >
                      {isCorrect ? (
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : isChosen ? (
                        <XCircle size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                      ) : (
                        <span className="w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {LETTERS[optionIndex]}. {option}
                        {isCorrect && <span className="ml-2 font-medium text-emerald-700 dark:text-emerald-400">Đáp án đúng</span>}
                        {isChosen && !isCorrect && <span className="ml-2 font-medium text-red-700 dark:text-red-400">Bạn đã chọn</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {result && result.choice === null && (
                <p className="mt-2 text-sm text-muted-foreground">Bạn chưa chọn đáp án cho câu này.</p>
              )}
              {result?.explanation && <p className="mt-3 text-sm text-muted-foreground">{result.explanation}</p>}
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {(result?.concept_tag ?? q.concept_tag) && (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                    {result?.concept_tag ?? q.concept_tag}
                  </span>
                )}
                <span>
                  Lời giảng gốc:{" "}
                  <StudyTimestampLink seconds={result?.source_start ?? q.source_start} onSeek={onSeek} />
                </span>
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
