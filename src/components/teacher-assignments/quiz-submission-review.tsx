"use client";

/** Bài nộp trắc nghiệm ở màn Chấm nhanh: từng câu với đáp án đã chọn và đúng / sai, thay cho JSON thô. */

import { useAssignment } from "@/hooks/queries/use-assignments";
import { buildQuizReview, parseQuizAnswers, type QuizReviewRow } from "@/lib/quiz-submission-review";

function Option({ option }: { option: NonNullable<QuizReviewRow["chosen"]> }) {
  return (
    <>
      <span className="font-medium">{option.letter}.</span> {option.text}
    </>
  );
}

export function QuizSubmissionReview({ assignmentId, code }: { assignmentId: string; code: string }) {
  const assignment = useAssignment(assignmentId);
  const answers = parseQuizAnswers(code);
  if (!answers) return <p className="text-sm text-muted-foreground">(không đọc được bài làm trắc nghiệm)</p>;
  if (assignment.isLoading) return <p className="text-sm text-muted-foreground">Đang tải đề trắc nghiệm…</p>;

  const rows = buildQuizReview(assignment.data?.starter_code, answers);
  const hasKey = rows.some((r) => r.correct);
  return (
    <div className="space-y-2" data-testid="quiz-submission-review">
      {!hasKey && <p className="text-sm text-muted-foreground">Không tải được đề nên chưa biết câu nào đúng, sai.</p>}
      <ol className="divide-y rounded-lg border">
        {rows.map((r) => (
          <li key={r.number} className="space-y-1 p-3 text-sm">
            <p className="font-medium">
              Câu {r.number}
              {r.question && `: ${r.question}`}
              {hasKey && (
                <span className={`ml-2 text-xs ${r.isCorrect ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                  {r.isCorrect ? "Đúng" : "Sai"}
                </span>
              )}
            </p>
            <p>
              <span className="text-muted-foreground">Học viên chọn: </span>
              {r.chosen ? <Option option={r.chosen} /> : <span className="italic">Chưa trả lời</span>}
            </p>
            {hasKey && !r.isCorrect && r.correct && (
              <p>
                <span className="text-muted-foreground">Đáp án đúng: </span>
                <Option option={r.correct} />
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
