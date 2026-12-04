"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea } from "@/components/ui";
import { quizKeys, useQuizQuestions } from "@/hooks/queries/use-quiz";
import { useAiGenerateQuiz } from "@/hooks/queries/use-ai";
import { getErrorMessage } from "@/lib/error-messages";
import { quizService } from "@/services/quiz.service";
import { AI_UNAVAILABLE_MESSAGE, isAiUnavailable, type AiQuizDifficulty, type AiQuizLanguage } from "@/services/ai.service";
import { mapAiQuestion, type MappedQuestion } from "./ai-quiz-mapping";
import { AiQuizPreview, type PreviewItem } from "./ai-quiz-preview";
import { Label } from "@/components/ui/label";

const CONTENT_MAX = 20000;
const fieldClass = "h-9 text-sm";

/**
 * "AI tạo câu hỏi" trong trình soạn quiz của giảng viên (G32): dán nội dung bài → AI sinh câu nháp → xem trước, chọn
 * câu → thêm vào quiz bằng API thêm câu hỏi hiện có (`POST /quizzes/:id/questions`). Backend không lưu câu nháp.
 */
export function AiQuizGenerator({ quizId }: { quizId: string }) {
  const qc = useQueryClient();
  const existing = useQuizQuestions(quizId);
  const generate = useAiGenerateQuiz();
  const [open, setOpen] = useState(false);
  const [content, setContent] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<AiQuizDifficulty>("medium");
  const [language, setLanguage] = useState<AiQuizLanguage>("vi");
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [adding, setAdding] = useState(false);
  const trimmed = content.trim();
  const invalid = !trimmed || content.length > CONTENT_MAX || count < 1 || count > 20;

  const run = () => {
    if (invalid || generate.isPending) return;
    generate.mutate(
      { content: trimmed, num_questions: count, difficulty, language },
      {
        onSuccess: (questions) =>
          setItems(
            questions.map((q, i) => {
              const mapped: MappedQuestion = mapAiQuestion(q);
              return { key: `${Date.now()}-${i}`, source: q, mapped, selected: mapped.ok };
            })
          ),
      }
    );
  };

  const addSelected = async () => {
    const chosen = items.filter((it) => it.selected && it.mapped.ok);
    if (chosen.length === 0 || adding) return;
    setAdding(true);
    const base = Array.isArray(existing.data) ? existing.data.length : 0;
    const added = new Set<string>();
    try {
      // Tuần tự để display_order liên tiếp và dừng ngay ở câu lỗi đầu tiên (không thêm nửa vời không rõ câu nào).
      for (const [i, it] of chosen.entries()) {
        if (!it.mapped.ok) continue;
        await quizService.createQuestion(quizId, { ...it.mapped.dto, display_order: base + i + 1 });
        added.add(it.key);
      }
      toast.success(`Đã thêm ${added.size} câu hỏi vào bài trắc nghiệm`);
    } catch (error) {
      toast.error(
        `${added.size > 0 ? `Đã thêm ${added.size} câu, ` : ""}${getErrorMessage(error, "không thêm được câu hỏi")}`
      );
    } finally {
      setItems((prev) => prev.filter((it) => !added.has(it.key)));
      setAdding(false);
      if (added.size > 0) void qc.invalidateQueries({ queryKey: quizKeys.questions(quizId) });
    }
  };

  if (!open) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Sparkles className="mr-1 h-4 w-4" />
        AI tạo câu hỏi
      </Button>
    );
  }

  const unavailable = generate.isError && isAiUnavailable(generate.error);
  return (
    <section aria-label="AI tạo câu hỏi" className="space-y-3 rounded-lg border border-violet-200 bg-violet-50/50 p-3 dark:border-violet-900 dark:bg-violet-950/20">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          AI tạo câu hỏi
        </h3>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Đóng
        </Button>
      </div>
      <Textarea
        aria-label="Nội dung để AI tạo câu hỏi"
        rows={5}
        placeholder="Dán nội dung bài học hoặc đoạn kiến thức cần ra câu hỏi…"
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      {content.length > CONTENT_MAX && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">Nội dung tối đa {CONTENT_MAX} ký tự.</p>
      )}
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <Label className="flex flex-col gap-1">
          Số câu
          <div className="w-20">
            <Input type="number" min={1} max={20} value={count} aria-label="Số câu hỏi" className={fieldClass}
              onChange={(e) => setCount(Math.trunc(Number(e.target.value)) || 0)} />
          </div>
        </Label>
        <div className="flex flex-col gap-1">
          <span>Độ khó</span>
          <Select value={difficulty} onValueChange={(v) => setDifficulty(v as AiQuizDifficulty)}>
            <SelectTrigger aria-label="Độ khó" className={`${fieldClass} w-36`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="easy">Dễ</SelectItem>
              <SelectItem value="medium">Trung bình</SelectItem>
              <SelectItem value="hard">Khó</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span>Ngôn ngữ câu hỏi</span>
          <Select value={language} onValueChange={(v) => setLanguage(v as AiQuizLanguage)}>
            <SelectTrigger aria-label="Ngôn ngữ câu hỏi" className={`${fieldClass} w-36`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="vi">Tiếng Việt</SelectItem>
              <SelectItem value="en">Tiếng Anh</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button type="button" size="sm" onClick={run} disabled={invalid || generate.isPending}>
          {generate.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
          {generate.isPending ? "AI đang tạo…" : "Tạo câu hỏi"}
        </Button>
      </div>
      {generate.isError && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-amber-900 dark:text-amber-200">
          <span>{unavailable ? `${AI_UNAVAILABLE_MESSAGE}. Bạn vẫn có thể tự soạn câu hỏi.` : getErrorMessage(generate.error)}</span>
          <Button type="button" size="sm" variant="outline" onClick={run} disabled={invalid}>
            Thử lại
          </Button>
        </div>
      )}
      {items.length > 0 && (
        <AiQuizPreview
          items={items}
          adding={adding}
          onToggle={(key) => setItems((prev) => prev.map((it) => (it.key === key ? { ...it, selected: !it.selected } : it)))}
          onAdd={() => void addSelected()}
        />
      )}
    </section>
  );
}
