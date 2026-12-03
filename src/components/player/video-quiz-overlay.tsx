"use client";

import { useState, useEffect, useCallback } from "react";
import { Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VideoQuiz } from "@/types/course-player";

interface VideoQuizOverlayProps {
  quiz: VideoQuiz;
  onSubmit: (quizId: string, answerId: string) => void;
  onSkip: (quizId: string) => void;
  timeLimit?: number; // seconds, default 15
}

export function VideoQuizOverlay({
  quiz,
  onSubmit,
  onSkip,
  timeLimit = 15,
}: VideoQuizOverlayProps) {
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(timeLimit);

  // Countdown timer
  useEffect(() => {
    if (timeLeft <= 0) {
      onSkip(quiz.id);
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, quiz.id, onSkip]);

  const handleSubmit = useCallback(() => {
    if (selectedAnswer) {
      onSubmit(quiz.id, selectedAnswer);
    }
  }, [quiz.id, selectedAnswer, onSubmit]);

  const handleSkip = useCallback(() => {
    onSkip(quiz.id);
  }, [quiz.id, onSkip]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}:00`;
  };

  return (
    <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-20">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 flex items-center justify-between">
          <Badge className="rounded px-2.5 py-1 font-semibold text-primary-600 dark:text-primary-400 dark:bg-primary-500/10">
            QUESTION
          </Badge>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="w-4 h-4" />
            <span className="text-sm font-medium font-mono">{formatTime(timeLeft)}</span>
          </div>
        </div>

        {/* Question */}
        <div className="px-6 pb-4">
          <p className="text-foreground font-medium leading-relaxed">{quiz.question}</p>
        </div>

        {/* Options */}
        <div className="px-6 space-y-3">
          {quiz.options.map((option) => (
            <Button
              key={option.key}
              type="button"
              variant="ghost"
              onClick={() => setSelectedAnswer(option.key)}
              className={cn(
                "h-auto w-full justify-start gap-3 whitespace-normal px-4 py-3 rounded-xl border-2 text-left font-normal",
                selectedAnswer === option.key
                  ? "border-primary-500 bg-primary-50 hover:bg-primary-50 dark:bg-primary-500/10 dark:hover:bg-primary-500/10"
                  : "border-border hover:border-input hover:bg-muted/50"
              )}
            >
              <div
                className={cn(
                  "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0",
                  selectedAnswer === option.key
                    ? "border-primary-500"
                    : "border-input"
                )}
              >
                {selectedAnswer === option.key && (
                  <div className="w-2.5 h-2.5 rounded-full bg-primary-500" />
                )}
              </div>
              <span
                className={cn(
                  "text-sm",
                  selectedAnswer === option.key
                    ? "text-primary-700 font-medium dark:text-primary-300"
                    : "text-foreground"
                )}
              >
                {option.text}
              </span>
            </Button>
          ))}
        </div>

        {/* Actions */}
        <div className="px-6 py-5 flex gap-3">
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!selectedAnswer}
            className="h-auto flex-1 rounded-xl py-3 text-sm"
          >
            Xác nhận
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleSkip}
            className="h-auto rounded-xl bg-muted px-6 py-3 text-sm text-muted-foreground hover:bg-muted-foreground/20 dark:bg-muted dark:text-muted-foreground dark:hover:bg-muted-foreground/20"
          >
            Bỏ qua
          </Button>
        </div>
      </div>
    </div>
  );
}
