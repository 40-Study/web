import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { interventionReasonLabel } from "@/lib/session-evaluation-display";
import { studyTimestamp } from "@/lib/study-assist";
import { StudyTimestampLink } from "@/components/study-assist/study-quiz-results";
import type { QuizIntervention } from "@/types/study-session-analytics";
import { weakConcepts } from "./session-analytics-math";

/** Chi tiết từng lần quiz can thiệp và các khái niệm yếu kèm mốc `[MM:SS]`. */
export function SessionQuizDetails({
  interventions,
  selectedQuizId,
  onSelectQuiz,
  onSeek,
}: {
  interventions: QuizIntervention[];
  selectedQuizId?: string | null;
  onSelectQuiz?: (id: string) => void;
  onSeek?: (seconds: number) => void;
}) {
  const sorted = [...interventions].sort((a, b) => a.trigger_sec - b.trigger_sec);
  const concepts = weakConcepts(sorted);
  return (
    <section aria-label="Chi tiết quiz và khái niệm yếu" className="rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
      <h3 className="font-semibold">Chi tiết quiz và khái niệm cần ôn</h3>
      {sorted.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Buổi này chưa có câu hỏi kiểm tra nào được phát.</p>
      ) : (
        <>
          <div className="mt-3">
            <p className="text-sm font-medium">Khái niệm yếu</p>
            {concepts.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">Chưa phát hiện khái niệm yếu.</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {concepts.map(({ concept, start }) => (
                  <li key={concept} className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-sm text-amber-800 dark:text-amber-300">
                    {concept}
                    {start !== null && <StudyTimestampLink seconds={start} onSeek={onSeek} className="text-xs" />}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <ul className="mt-4 space-y-3">
            {sorted.map((qi) => {
              const open = selectedQuizId === qi.id;
              return (
                <li
                  key={qi.id}
                  data-testid={`quiz-detail-${qi.id}`}
                  className={cn("rounded-xl border p-4", open && "border-primary bg-primary/5")}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    aria-expanded={open}
                    onClick={() => onSelectQuiz?.(qi.id)}
                    className="h-auto w-full flex-wrap justify-between gap-2 whitespace-normal rounded-none p-0 text-left font-normal hover:bg-transparent"
                  >
                    <span className="text-sm font-medium">
                      <span className="font-mono">[{studyTimestamp(qi.trigger_sec)}]</span> {interventionReasonLabel(qi.reason)}
                    </span>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      Đúng {qi.correct}/{qi.total}
                      {qi.timed_out ? " · hết giờ" : ` · ${Math.round(qi.response_seconds)} giây`}
                      {qi.post_quiz_recovery_score !== null && ` · tập trung lại ${Math.round(qi.post_quiz_recovery_score)}/100`}
                    </span>
                  </Button>
                  {open && (
                    <ol className="mt-3 space-y-3 border-t pt-3">
                      {(qi.questions ?? []).map((q, i) => (
                        <li key={q.question_id} className="text-sm">
                          <p className="flex items-center gap-2 font-medium">
                            <span className={q.is_correct ? "text-emerald-600" : "text-red-600"}>
                              {q.is_correct ? "Đúng" : q.choice === null ? "Chưa chọn" : "Sai"}
                            </span>
                            <span className="text-muted-foreground">Câu {i + 1}</span>
                            {q.concept_tag && <Badge>{q.concept_tag}</Badge>}
                          </p>
                          {q.explanation && <p className="mt-1 text-muted-foreground">{q.explanation}</p>}
                          <p className="mt-1 text-xs text-muted-foreground">
                            Lời giảng gốc: <StudyTimestampLink seconds={q.source_start} onSeek={onSeek} />
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
