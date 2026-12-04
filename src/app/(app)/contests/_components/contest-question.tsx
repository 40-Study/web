"use client";

/**
 * Một câu hỏi trong bài thi. Chỉ đọc `AttemptQuestionDTO` (không có đáp án đúng) và cố ý CHỈ
 * render các field đã khai báo — kể cả khi backend lỡ trả thêm field đáp án, màn hình cũng không
 * hiện (có test kiểm).
 */
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { InlineCodeText } from "@/components/player/inline-code-text";
import { formatContestScore } from "@/lib/contest/contest-format";
import { toggleAnswer, type ContestAnswerDraft } from "@/lib/contest/contest-answers";
import type { ContestAttemptQuestion } from "@/types/contest";
import { Label } from "@/components/ui/label";

const TYPE_HINT: Record<ContestAttemptQuestion["question_type"], string> = {
  single_choice: "Chọn một đáp án",
  multiple_choice: "Chọn tất cả đáp án đúng",
  true_false: "Đúng hay sai",
  fill_blank: "Điền câu trả lời",
};

interface ContestQuestionProps {
  index: number;
  question: ContestAttemptQuestion;
  draft: ContestAnswerDraft | undefined;
  disabled?: boolean;
  onChange: (draft: ContestAnswerDraft) => void;
}

/** Một đáp án (radio) chọn qua RadioGroup, nhiều đáp án (checkbox) chỉ cần khung bọc. */
function OptionList({
  isMulti,
  name,
  label,
  selectedId,
  onPick,
  children,
}: {
  isMulti: boolean;
  name: string;
  label: string;
  selectedId: string;
  onPick: (id: string) => void;
  children: React.ReactNode;
}) {
  if (isMulti) return <div className="space-y-2">{children}</div>;
  return (
    <RadioGroup name={name} aria-label={label} value={selectedId} onValueChange={onPick}>
      {children}
    </RadioGroup>
  );
}

export function ContestQuestion({ index, question, draft, disabled, onChange }: ContestQuestionProps) {
  const isMulti = question.question_type === "multiple_choice";
  const options = [...question.answers].sort((a, b) => a.display_order - b.display_order);
  const inputName = `q-${question.id}`;

  return (
    <fieldset className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4" disabled={disabled}>
      <legend className="sr-only">Câu {index + 1}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-primary-700 dark:text-primary-300">
          Câu {index + 1} <span className="font-normal text-muted-foreground">· {TYPE_HINT[question.question_type]}</span>
        </p>
        <span className="text-xs text-muted-foreground">{formatContestScore(question.points)} điểm</span>
      </div>
      {/* `mã inline` trong đề hiện thành <code>, không in nguyên dấu backtick (QA4 S11). */}
      <p className="whitespace-pre-line break-words text-foreground">
        <InlineCodeText text={question.question_text} />
      </p>
      {question.image_url && (
        // eslint-disable-next-line @next/next/no-img-element -- ảnh câu hỏi từ MinIO/URL tuỳ ý
        <img src={question.image_url} alt={`Hình minh hoạ câu ${index + 1}`} className="max-h-72 max-w-full rounded-lg" />
      )}

      {question.question_type === "fill_blank" ? (
        <Label className="block">
          <span className="sr-only">Câu trả lời câu {index + 1}</span>
          <Input
            type="text"
            value={draft?.text ?? ""}
            onChange={(e) => onChange({ selected: [], text: e.target.value })}
            maxLength={500}
            placeholder="Nhập câu trả lời…"
          />
        </Label>
      ) : (
        <OptionList isMulti={isMulti} name={inputName} label={`Câu ${index + 1}`} selectedId={draft?.selected[0] ?? ""} onPick={(id) => onChange(toggleAnswer(question, draft, id))}>
          {options.map((opt) => {
            const checked = draft?.selected.includes(opt.id) ?? false;
            return (
              <Label
                key={opt.id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm font-normal leading-normal transition",
                  checked ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10" : "border-border hover:bg-muted/50"
                )}
              >
                {isMulti ? (
                  <Checkbox checked={checked} onCheckedChange={() => onChange(toggleAnswer(question, draft, opt.id))} className="mt-0.5" />
                ) : (
                  <RadioGroupItem value={opt.id} className="mt-0.5" />
                )}
                <span className="min-w-0 break-words text-foreground">
                  <InlineCodeText text={opt.answer_text} />
                </span>
              </Label>
            );
          })}
        </OptionList>
      )}
    </fieldset>
  );
}
