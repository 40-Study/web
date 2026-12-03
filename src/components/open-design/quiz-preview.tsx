"use client";
import { useState } from "react";
import { Check, KeyRound, Lightbulb, PlayCircle, RotateCcw, X } from "lucide-react";
import { AiMarkdown } from "@/components/ai/ai-markdown";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { gradeQuiz, type TeachingQuestion } from "@/lib/open-design/project";

const LEVEL: Record<string, { label: string; className: string }> = {
  easy: { label: "Dễ", className: "od-quiz-level--easy" },
  medium: { label: "Trung bình", className: "od-quiz-level--medium" },
  hard: { label: "Khó", className: "od-quiz-level--hard" },
};

export function QuizPreview({
  title,
  questions,
}: {
  title: string;
  questions: TeachingQuestion[];
}) {
  const [mode, setMode] = useState<"practice" | "key">("practice");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const answered = Object.keys(answers).length;
  const score = gradeQuiz(questions, answers);
  const reveal = submitted || mode === "key";
  const levels = questions.reduce<Record<string, number>>((acc, q) => {
    if (q.difficulty) acc[q.difficulty] = (acc[q.difficulty] ?? 0) + 1;
    return acc;
  }, {});
  const answerSpread = [0, 1, 2, 3].map(
    (i) => questions.filter((q) => q.correct_answer === i).length
  );
  return (
    <form
      className="od-quiz mx-auto max-w-3xl space-y-4 p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (answered !== questions.length) {
          setError("Hãy trả lời đủ các câu hỏi trước khi nộp.");
          return;
        }
        setError("");
        setSubmitted(true);
      }}
    >
      <div className="od-quiz-hero">
        <div className="flex flex-wrap items-center gap-2">
          <p className="od-quiz-eyebrow">Trắc nghiệm · {questions.length} câu</p>
          <div className="od-quiz-mode ml-auto" role="group" aria-label="Chế độ xem">
            <button
              type="button"
              aria-pressed={mode === "practice"}
              onClick={() => setMode("practice")}
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Làm thử
            </button>
            <button type="button" aria-pressed={mode === "key"} onClick={() => setMode("key")}>
              <KeyRound className="h-3.5 w-3.5" />
              Đáp án
            </button>
          </div>
        </div>
        <h2 className="mt-2 text-2xl font-bold leading-tight">{title}</h2>
        <div className="od-quiz-stats">
          <span>{questions.length} câu hỏi · mỗi câu có một đáp án đúng</span>
          {Object.entries(LEVEL).map(([key, level]) =>
            levels[key] ? (
              <span key={key} className={cn("od-quiz-level", level.className)}>
                {level.label} {levels[key]}
              </span>
            ) : null
          )}
          {mode === "key" && (
            <span className="od-quiz-spread" title="Phân bố vị trí đáp án đúng">
              {answerSpread.map((n, i) => `${String.fromCharCode(65 + i)}:${n}`).join(" · ")}
            </span>
          )}
        </div>
        {mode === "practice" && !submitted && (
          <div
            className="od-quiz-progress"
            aria-label={`Đã trả lời ${answered}/${questions.length}`}
          >
            <span style={{ width: `${(answered / Math.max(1, questions.length)) * 100}%` }} />
          </div>
        )}
        {submitted && (
          <div role="status" className="od-quiz-score">
            <strong>
              {score}/{questions.length}
            </strong>
            <span>
              câu đúng · {Math.round((score / questions.length) * 100)}%
              <small>
                Kết quả: {score}/{questions.length} câu đúng
              </small>
            </span>
          </div>
        )}
      </div>

      {questions.map((q, i) => {
        const picked = answers[i];
        const right = submitted && picked === q.correct_answer;
        return (
          <fieldset
            key={i}
            className={cn(
              "od-quiz-card",
              submitted && (right ? "od-quiz-card--right" : "od-quiz-card--wrong")
            )}
          >
            <legend className="sr-only">Câu {i + 1}</legend>
            <div className="od-quiz-qhead">
              <span className="od-quiz-num">{i + 1}</span>
              <div className="flex flex-wrap gap-1.5">
                {q.difficulty && LEVEL[q.difficulty] && (
                  <span className={cn("od-quiz-level", LEVEL[q.difficulty].className)}>
                    {LEVEL[q.difficulty].label}
                  </span>
                )}
                {q.topic && <span className="od-quiz-topic">{q.topic}</span>}
              </div>
            </div>
            {/* Câu hỏi do AI soạn dùng Markdown (khối code, `mã`, in đậm); hiện đã định dạng như học viên sẽ đọc. */}
            <AiMarkdown text={q.question} className="od-quiz-question space-y-2 break-words" />
            <div className="space-y-2">
              {q.options.map((option, j) => {
                const correct = reveal && j === q.correct_answer;
                const wrong = submitted && picked === j && j !== q.correct_answer;
                return (
                  <label
                    key={j}
                    className={cn(
                      "od-quiz-option",
                      correct && "od-quiz-option--correct",
                      wrong && "od-quiz-option--wrong",
                      !reveal && picked === j && "od-quiz-option--picked",
                      mode === "key" && "cursor-default"
                    )}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={`preview-question-${i}`}
                      aria-label={`Câu ${i + 1}, ${String.fromCharCode(65 + j)}: ${option}`}
                      checked={picked === j}
                      disabled={submitted || mode === "key"}
                      onChange={() => setAnswers({ ...answers, [i]: j })}
                    />
                    <span className="od-quiz-letter">{String.fromCharCode(65 + j)}</span>
                    <span className="flex-1">{option}</span>
                    {correct && <Check className="h-4 w-4 shrink-0" />}
                    {wrong && <X className="h-4 w-4 shrink-0" />}
                  </label>
                );
              })}
            </div>
            {reveal && (
              <div className="od-quiz-explain">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <strong>Giải thích:</strong>
                  <AiMarkdown text={q.explanation} className="mt-1 space-y-2 break-words" />
                </div>
              </div>
            )}
          </fieldset>
        );
      })}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {mode === "practice" && (
        <div className="flex gap-3">
          {submitted ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setAnswers({});
                setSubmitted(false);
                setError("");
              }}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Làm lại
            </Button>
          ) : (
            <Button type="submit">Nộp bài thử</Button>
          )}
          <p className="self-center text-xs text-muted-foreground">
            Kết quả làm thử chỉ ở trình duyệt.
          </p>
        </div>
      )}
    </form>
  );
}
