"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lightbulb, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAiCodeHint } from "@/hooks/queries/use-ai";
import { getErrorMessage } from "@/lib/error-messages";
import {
  AI_UNAVAILABLE_MESSAGE,
  type AiCodeHintResult,
  type CodeErrorCategory,
  type HintLevel,
} from "@/services/ai.service";
import { AiMarkdown } from "./ai-markdown";
import { ERROR_CATEGORY_LABELS, HINT_LEVEL_LABELS, nextHintLevel } from "./code-hint-levels";

export interface CodeHintPanelProps {
  /** Đúng MỘT trong hai (backend PR #166): bài tập trong bài học hoặc assignment. */
  lessonContentId?: string;
  assignmentId?: string;
  language: string;
  sourceCode: string;
  lastSubmissionId?: string;
  disabled?: boolean;
}

interface ReceivedHint {
  level: HintLevel;
  text: string;
}

/**
 * Gợi ý từng bước của AI cho bài code (G5): 3 mức tăng dần, gửi mã hiện tại + bài nộp gần nhất. AI KHÔNG đưa lời
 * giải hoàn chỉnh (prompt ở backend cấm). Loại lỗi của bài nộp gần nhất (rule-based) vẫn hiện khi AI tắt (503).
 */
export function CodeHintPanel({ lessonContentId, assignmentId, language, sourceCode, lastSubmissionId, disabled }: CodeHintPanelProps) {
  const hint = useAiCodeHint();
  const [received, setReceived] = useState<ReceivedHint[]>([]);
  const [category, setCategory] = useState<CodeErrorCategory | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState("");
  const level = nextHintLevel(received.map((h) => h.level));
  const canAsk = !disabled && !hint.isPending && !!sourceCode.trim() && !!(assignmentId || lessonContentId);

  // Gợi ý thuộc về bài nộp cũ: có bài nộp mới thì loại lỗi có thể đã khác.
  useEffect(() => {
    setCategory(null);
  }, [lastSubmissionId]);

  const ask = (hintLevel: HintLevel) => {
    if (!canAsk) return;
    setError("");
    hint.mutate(
      {
        ...(assignmentId ? { assignment_id: assignmentId } : { lesson_content_id: lessonContentId }),
        language,
        source_code: sourceCode,
        ...(lastSubmissionId ? { last_submission_id: lastSubmissionId } : {}),
        hint_level: hintLevel,
      },
      {
        onSuccess: (out: AiCodeHintResult) => {
          setCategory(out.error_category);
          setUnavailable(!out.available);
          if (out.available && out.hint) {
            setReceived((prev) => [...prev.filter((h) => h.level !== hintLevel), { level: hintLevel, text: out.hint! }]);
          }
        },
        onError: (e) => setError(getErrorMessage(e)),
      }
    );
  };

  const pendingLevel = hint.isPending ? hint.variables?.hint_level : undefined;

  return (
    <section aria-label="Gợi ý từ AI" className="space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden="true" />
          Gợi ý từ AI
        </h2>
        {level ? (
          <Button type="button" size="sm" variant="secondary" disabled={!canAsk} onClick={() => ask(level)}>
            {hint.isPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Lightbulb className="mr-1 h-3.5 w-3.5" />}
            Gợi ý mức {level}/3
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Đã dùng hết 3 mức gợi ý.</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        AI chỉ gợi ý hướng làm, không giải hộ. Mỗi mức chi tiết hơn mức trước; hãy tự thử trước khi xin mức tiếp theo.
      </p>
      {category && (
        <p className="text-sm">
          Bài nộp gần nhất: <strong className="text-red-700 dark:text-red-400">{ERROR_CATEGORY_LABELS[category]}</strong>
        </p>
      )}
      {pendingLevel && (
        <p role="status" className="text-xs text-muted-foreground">
          Đang xin gợi ý mức {pendingLevel}: {HINT_LEVEL_LABELS[pendingLevel]}…
        </p>
      )}
      {unavailable && !hint.isPending && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="flex-1">{AI_UNAVAILABLE_MESSAGE}. Loại lỗi ở trên vẫn dựa trên kết quả chấm.</span>
          {level && (
            <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => ask(level)}>
              <RefreshCw className="mr-1 h-3 w-3" />
              Thử lại
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {received.length > 0 && (
        <ol className="space-y-2">
          {[...received].sort((a, b) => a.level - b.level).map((h) => (
            <li key={h.level} className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
              <p className="mb-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                Mức {h.level}: {HINT_LEVEL_LABELS[h.level]}
              </p>
              <AiMarkdown text={h.text} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
