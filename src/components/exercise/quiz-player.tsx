"use client";

import { QuestionText } from "@/components/quiz/question-text";
import { useState, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, Flag, Clock, Send, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// ─── Types ────────────────────────────────────────────────────────────────────

interface QuizQuestion {
  id: string;
  question: string;
  options: Array<{ label: string; text: string }>;
  correctAnswer: string;
  explanation: string;
}

export interface QuizPlayerProps {
  quiz: {
    id: string;
    title: string;
    totalQuestions: number;
    timeLimit: number; // seconds
    questions: QuizQuestion[];
  };
  onSubmit: (answers: Record<string, string>) => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Render text with `code` backtick spans highlighted */
function InlineText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("`") && part.endsWith("`") ? (
          <span key={i} className="bg-muted rounded px-1 font-mono text-sm">
            {part.slice(1, -1)}
          </span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function QuizPlayer({ quiz, onSubmit }: QuizPlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState(quiz.timeLimit);

  const total = quiz.questions.length;
  const question = quiz.questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  // Countdown timer
  useEffect(() => {
    if (timeLeft <= 0) {
      onSubmit(answers);
      return;
    }
    const timer = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft, answers, onSubmit]);

  const selectAnswer = useCallback(
    (label: string) => setAnswers((prev) => ({ ...prev, [question.id]: label })),
    [question.id]
  );

  const toggleFlag = useCallback(
    () =>
      setFlagged((prev) => {
        const next = new Set(prev);
        next.has(question.id) ? next.delete(question.id) : next.add(question.id);
        return next;
      }),
    [question.id]
  );

  const isFlagged = flagged.has(question.id);
  const selectedLabel = answers[question.id];

  return (
    <div className="flex gap-4 p-4 bg-muted/50 min-h-screen">
      {/* ── Left: Question Panel ─────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col gap-4">
        {/* Header card */}
        <div className="bg-card rounded-xl border border-border p-5">
          <h2 className="font-semibold text-foreground mb-1">Kiểm tra: {quiz.title}</h2>
          <div className="flex items-center justify-between text-sm text-muted-foreground mb-3">
            <span>Câu {currentIndex + 1} của {total}</span>
            <span>Đã trả lời: {answeredCount}/{total}</span>
          </div>
          {/* Progress bar */}
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-300"
              style={{ width: `${((currentIndex + 1) / total) * 100}%` }}
            />
          </div>
        </div>

        {/* Question card */}
        <div className="bg-card rounded-xl border border-border p-5 flex-1">
          <div className="text-foreground font-medium mb-5 leading-relaxed">
            <QuestionText text={question.question} renderProse={(prose) => <InlineText text={prose} />} />
          </div>

          {/* Answer options */}
          <div className="space-y-3">
            {question.options.map((opt) => {
              const isSelected = selectedLabel === opt.label;
              return (
                <Button
                  key={opt.label}
                  type="button"
                  variant="ghost"
                  aria-pressed={isSelected}
                  onClick={() => selectAnswer(opt.label)}
                  className={cn(
                    "h-auto w-full justify-start gap-3 whitespace-normal border-2 p-4 text-left",
                    isSelected
                      ? "border-blue-500 bg-blue-50 hover:bg-blue-50 dark:bg-blue-500/10 dark:hover:bg-blue-500/10"
                      : "border-border bg-card hover:border-input hover:bg-card"
                  )}
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold shrink-0",
                      isSelected ? "bg-blue-500 text-white" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {opt.label}
                  </span>
                  <span className="flex-1 text-foreground text-sm">
                    <InlineText text={opt.text} />
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-blue-500 shrink-0" />}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Navigation bar */}
        <div className="bg-card rounded-xl border border-border p-4 flex items-center justify-between">
          <Button
            variant="outline"
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={currentIndex === 0}
            className="h-auto gap-1 py-2 text-sm"
          >
            <ChevronLeft className="w-4 h-4" /> Câu trước
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={toggleFlag}
            aria-label="Đánh dấu câu hỏi"
            aria-pressed={isFlagged}
            className={cn(
              "h-auto w-auto p-2",
              isFlagged
                ? "border-yellow-400 bg-yellow-50 text-yellow-500 hover:bg-yellow-50 dark:bg-yellow-500/10"
                : "text-muted-foreground hover:text-yellow-500"
            )}
            title="Đánh dấu câu hỏi"
          >
            <Flag className="w-4 h-4" />
          </Button>

          <Button
            onClick={() => setCurrentIndex((i) => Math.min(total - 1, i + 1))}
            disabled={currentIndex === total - 1}
            className="h-auto gap-1 bg-blue-500 py-2 text-sm hover:bg-blue-600 dark:hover:bg-blue-600"
          >
            Tiếp theo <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* ── Right: Sidebar ───────────────────────────────────────────────── */}
      <div className="w-56 flex flex-col gap-4 shrink-0">
        {/* Timer */}
        <div className="bg-card rounded-xl border border-border p-4 text-center">
          <div className="flex items-center justify-center gap-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
            <Clock className="w-3 h-3" /> Thời gian
          </div>
          <span
            className={cn(
              "text-3xl font-mono font-bold",
              timeLeft <= 60 ? "text-red-500" : "text-foreground"
            )}
          >
            {formatTime(timeLeft)}
          </span>
        </div>

        {/* Question map */}
        <div className="bg-card rounded-xl border border-border p-4 flex-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Bản đồ câu hỏi
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {quiz.questions.map((q, idx) => {
              const isAnswered = !!answers[q.id];
              const isCurrent = idx === currentIndex;
              return (
                <Button
                  key={q.id}
                  variant="ghost"
                  onClick={() => setCurrentIndex(idx)}
                  className={cn(
                    "h-8 w-full rounded px-0 py-0 text-xs font-semibold",
                    isCurrent
                      ? "bg-gray-800 text-white hover:bg-gray-800 hover:text-white"
                      : isAnswered
                      ? "bg-blue-500 text-white hover:bg-blue-500 hover:text-white"
                      : "border border-input text-muted-foreground hover:border-blue-400 hover:bg-transparent"
                  )}
                >
                  {idx + 1}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Submit */}
        <Button
          onClick={() => onSubmit(answers)}
          className="h-auto w-full gap-2 rounded-xl bg-gray-900 py-3 text-sm font-semibold hover:bg-gray-700 dark:hover:bg-gray-700"
        >
          Nộp bài <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
