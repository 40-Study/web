"use client";

import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AiQuizQuestion } from "@/services/ai.service";
import { AI_QUESTION_TYPE_LABELS, type MappedQuestion } from "./ai-quiz-mapping";

export interface PreviewItem {
  key: string;
  source: AiQuizQuestion;
  mapped: MappedQuestion;
  selected: boolean;
}

/** Xem trước câu AI tạo; giảng viên tick câu muốn thêm. Câu không đổi được sang dạng quiz thì không chọn được. */
export function AiQuizPreview({
  items,
  adding,
  onToggle,
  onAdd,
}: {
  items: PreviewItem[];
  adding: boolean;
  onToggle: (key: string) => void;
  onAdd: () => void;
}) {
  const selected = items.filter((it) => it.selected && it.mapped.ok).length;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Câu hỏi do AI tạo có thể sai. Kiểm tra kỹ trước khi thêm; sau khi thêm vẫn sửa được ở danh sách câu hỏi.
      </p>
      <ol className="space-y-2">
        {items.map((it, i) => {
          const answers = it.mapped.ok ? it.mapped.dto.answers : [];
          return (
            <li
              key={it.key}
              className={cn(
                "rounded-lg border border-border bg-card p-3 text-sm",
                !it.mapped.ok && "opacity-70"
              )}
            >
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={it.selected && it.mapped.ok}
                  disabled={!it.mapped.ok || adding}
                  onChange={() => onToggle(it.key)}
                  aria-label={`Chọn câu AI ${i + 1}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {AI_QUESTION_TYPE_LABELS[it.source.type] ?? it.source.type}
                  </span>
                  <span className="whitespace-pre-wrap font-medium text-foreground">{it.source.question}</span>
                </span>
              </label>
              {answers.length > 0 && (
                <ul className="mt-2 space-y-1 pl-6">
                  {answers.map((a) => (
                    <li
                      key={a.display_order}
                      className={cn(
                        "flex items-center gap-1.5",
                        a.is_correct ? "font-medium text-green-700 dark:text-green-400" : "text-muted-foreground"
                      )}
                    >
                      {a.is_correct && <Check className="h-3.5 w-3.5" aria-label="Đáp án đúng" />}
                      {a.answer_text}
                    </li>
                  ))}
                </ul>
              )}
              {it.source.explanation && (
                <p className="mt-2 pl-6 text-xs text-muted-foreground">Giải thích: {it.source.explanation}</p>
              )}
              {!it.mapped.ok && (
                <p className="mt-2 pl-6 text-xs text-amber-800 dark:text-amber-300">Không thêm được: {it.mapped.reason}</p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={onAdd} disabled={selected === 0 || adding}>
          {adding && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          Thêm {selected} câu đã chọn vào quiz
        </Button>
      </div>
    </div>
  );
}
