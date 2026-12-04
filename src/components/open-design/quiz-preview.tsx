"use client";
import { useState } from "react";
import { Check, KeyRound, Lightbulb, PlayCircle, RotateCcw, X } from "lucide-react";
import { AiMarkdown } from "@/components/ai/ai-markdown";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { gradeQuiz, type TeachingQuestion } from "@/lib/open-design/project";
import {
  ACCENT_FILL,
  ACCENT_TEXT,
  LEVEL_KEYS,
  LevelBadge,
  MetaChip,
  NumberBadge,
  PREVIEW_CARD,
  PreviewHero,
} from "./preview-primitives";
import { Label } from "@/components/ui/label";

const OPTION_BASE =
  "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm leading-relaxed transition-colors";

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
      className="teaching-tools mx-auto max-w-3xl space-y-4 p-4 sm:p-6"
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
      <PreviewHero
        eyebrow={`Trắc nghiệm · ${questions.length} câu`}
        title={title}
        aside={
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(value) => value && setMode(value as "practice" | "key")}
            className="inline-flex gap-0 rounded-full bg-muted p-1"
            aria-label="Chế độ xem"
          >
            {(
              [
                ["practice", "Làm thử", PlayCircle],
                ["key", "Đáp án", KeyRound],
              ] as const
            ).map(([value, label, Icon]) => (
              <ToggleGroupItem
                key={value}
                value={value}
                className="h-auto gap-1.5 rounded-full px-3 py-1 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
              >
                <Icon className="h-4 w-4" />
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="mr-1">{questions.length} câu hỏi · mỗi câu có một đáp án đúng</span>
          {LEVEL_KEYS.map((key) =>
            levels[key] ? <LevelBadge key={key} level={key} count={levels[key]} /> : null
          )}
          {mode === "key" && (
            <MetaChip className="tabular-nums" title="Phân bố vị trí đáp án đúng">
              {answerSpread.map((n, i) => `${String.fromCharCode(65 + i)}:${n}`).join(" · ")}
            </MetaChip>
          )}
        </div>
        {mode === "practice" && !submitted && (
          <div
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"
            aria-label={`Đã trả lời ${answered}/${questions.length}`}
          >
            <span
              className={cn("block h-full transition-[width] duration-200", ACCENT_FILL)}
              style={{ width: `${(answered / Math.max(1, questions.length)) * 100}%` }}
            />
          </div>
        )}
        {submitted && (
          <div
            role="status"
            className={cn(
              "mt-4 flex items-center gap-3 rounded-xl bg-[hsl(var(--tool-accent)/0.1)] px-4 py-3",
              ACCENT_TEXT
            )}
          >
            <strong className="text-3xl leading-none">
              {score}/{questions.length}
            </strong>
            <span className="text-sm font-semibold">
              câu đúng · {Math.round((score / questions.length) * 100)}%
              <small className="sr-only">
                Kết quả: {score}/{questions.length} câu đúng
              </small>
            </span>
          </div>
        )}
      </PreviewHero>

      {questions.map((q, i) => {
        const picked = answers[i];
        const right = submitted && picked === q.correct_answer;
        return (
          <fieldset
            key={i}
            className={cn(
              PREVIEW_CARD,
              "min-w-0 transition-colors",
              submitted && (right ? "border-green-500/50" : "border-red-500/40")
            )}
          >
            <legend className="sr-only">Câu {i + 1}</legend>
            <div className="mb-3 flex items-center gap-2.5">
              <NumberBadge n={i + 1} />
              <div className="flex flex-wrap gap-1.5">
                {q.difficulty && <LevelBadge level={q.difficulty} />}
                {q.topic && <MetaChip>{q.topic}</MetaChip>}
              </div>
            </div>
            {/* Câu hỏi do AI soạn dùng Markdown (khối code, `mã`, in đậm); hiện đã định dạng như học viên sẽ đọc. */}
            <div data-part="question" className="mb-4 text-base font-semibold leading-relaxed">
              <AiMarkdown text={q.question} className="space-y-2 break-words" />
            </div>
            <RadioGroup
              className="gap-0 space-y-2"
              name={`preview-question-${i}`}
              value={picked === undefined ? "" : String(picked)}
              disabled={submitted || mode === "key"}
              onValueChange={(value) => setAnswers({ ...answers, [i]: Number(value) })}
            >
              {q.options.map((option, j) => {
                const correct = reveal && j === q.correct_answer;
                const wrong = submitted && picked === j && j !== q.correct_answer;
                const chosen = !reveal && picked === j;
                return (
                  <Label
                    key={j}
                    className={cn(
                      OPTION_BASE,
                      "cursor-pointer border-border hover:border-primary/40",
                      "focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30",
                      chosen && "border-primary bg-primary/5",
                      correct && "border-green-500/60 bg-green-50 dark:bg-green-500/10",
                      wrong && "border-red-500/55 bg-red-50 dark:bg-red-500/10",
                      mode === "key" && "cursor-default"
                    )}
                  >
                    <RadioGroupItem
                      value={String(j)}
                      className="sr-only"
                      aria-label={`Câu ${i + 1}, ${String.fromCharCode(65 + j)}: ${option}`}
                    />
                    <span
                      className={cn(
                        "grid h-7 w-7 shrink-0 place-items-center rounded-lg border text-xs font-bold text-muted-foreground",
                        chosen && "border-primary bg-primary text-primary-foreground",
                        correct && "border-green-600 bg-green-600 text-white",
                        wrong && "border-red-600 bg-red-600 text-white"
                      )}
                    >
                      {String.fromCharCode(65 + j)}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{option}</span>
                    {correct && <Check className="h-4 w-4 shrink-0 text-green-600" />}
                    {wrong && <X className="h-4 w-4 shrink-0 text-red-600" />}
                  </Label>
                );
              })}
            </RadioGroup>
            {reveal && (
              <div
                data-part="explanation"
                className="mt-3 flex gap-2.5 rounded-xl bg-muted px-3.5 py-3 text-sm leading-relaxed text-foreground/85"
              >
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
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
        <div className="flex flex-wrap items-center gap-3">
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
          <p className="text-sm text-muted-foreground">Kết quả làm thử chỉ ở trình duyệt.</p>
        </div>
      )}
    </form>
  );
}
