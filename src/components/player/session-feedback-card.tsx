"use client";

/**
 * Thẻ phản hồi cuối phiên học (G3, contract C1 `POST /learning-sessions/:id/end`).
 *
 * Điểm tập trung do backend tính theo quy tắc (`source: "rule_based"`) — web chỉ hiển thị.
 * `focus_score`/`label` null (phiên < 60s) thì KHÔNG hiện điểm, chỉ nói phiên quá ngắn.
 * Gợi ý `rewatch` có đoạn [from, to] → nút tua thẳng tới đầu đoạn.
 */

import { Coffee, RotateCcw, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionFeedback, SessionLabel } from "@/services/learning-session.service";

export const SESSION_LABEL_VI: Record<SessionLabel, string> = {
  effective: "Học hiệu quả",
  distracted: "Hay bị xao nhãng",
  superficial: "Xem lướt",
  abandoned: "Bỏ dở giữa chừng",
};

const LABEL_TONE: Record<SessionLabel, string> = {
  effective: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  distracted: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  superficial: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  abandoned: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
};

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function formatActiveTime(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  return minutes >= 1 ? `${minutes} phút` : `${Math.max(0, Math.round(seconds))} giây`;
}

interface SessionFeedbackCardProps {
  feedback: SessionFeedback;
  onSeek: (seconds: number) => void;
  onDismiss: () => void;
}

export function SessionFeedbackCard({ feedback, onSeek, onDismiss }: SessionFeedbackCardProps) {
  const hasScore = feedback.focus_score !== null && feedback.focus_score !== undefined;
  const label = feedback.label ?? null;

  return (
    <section
      aria-labelledby="session-feedback-title"
      className="relative rounded-2xl border border-primary-100 bg-card p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-5"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onDismiss}
        aria-label="Đóng phản hồi phiên học"
        className="absolute right-3 top-3 h-6 w-6 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
      >
        <X className="h-4 w-4" />
      </Button>

      <div className="flex items-center gap-2 pr-8">
        <Sparkles className="h-5 w-5 text-primary-500" aria-hidden="true" />
        <h2 id="session-feedback-title" className="font-semibold text-foreground dark:text-gray-100">
          Phản hồi phiên học
        </h2>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        {hasScore ? (
          <div className="flex items-baseline gap-1" data-testid="focus-score">
            <span className="text-3xl font-bold tabular-nums text-foreground dark:text-gray-50">
              {Math.round(feedback.focus_score as number)}
            </span>
            <span className="text-sm text-muted-foreground dark:text-gray-400">/100 điểm tập trung</span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground dark:text-gray-300">
            Phiên học quá ngắn để chấm điểm tập trung.
          </p>
        )}
        {label && (
          <Badge className={cn("px-3 py-1", LABEL_TONE[label])}>
            {SESSION_LABEL_VI[label]}
          </Badge>
        )}
        <span className="text-sm text-muted-foreground dark:text-gray-400">
          Học tích cực: {formatActiveTime(feedback.active_seconds)}
        </span>
      </div>

      {feedback.suggestions.length > 0 && (
        <ul className="mt-4 space-y-2">
          {feedback.suggestions.map((s, i) => (
            <li
              key={`${s.type}-${i}`}
              className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-sm text-foreground/85 dark:bg-gray-800/60 dark:text-gray-200 sm:flex-row sm:items-center"
            >
              {s.type === "take_break" ? (
                <Coffee className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
              ) : (
                <RotateCcw className="h-4 w-4 shrink-0 text-primary-500" aria-hidden="true" />
              )}
              <span className="flex-1">{s.text}</span>
              {s.type === "rewatch" && typeof s.from_seconds === "number" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onSeek(s.from_seconds as number)}
                  className="h-auto self-start rounded-full border-primary-200 px-3 py-1 text-xs text-primary-700 hover:bg-primary-50 dark:border-primary-800 dark:text-primary-300 dark:hover:bg-primary-950/40 sm:self-auto"
                >
                  Xem lại {formatClock(s.from_seconds)}
                  {typeof s.to_seconds === "number" ? `–${formatClock(s.to_seconds)}` : ""}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
        Tính theo quy tắc từ hành vi xem: dừng, tua, chuyển tab, ngồi im. Không ghi nội dung bạn gõ.
      </p>
    </section>
  );
}
