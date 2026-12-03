"use client";

import { useRef } from "react";
import { Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDuplicateQuizContent } from "@/hooks/queries/use-duplicate-quiz-content";

interface QuizDuplicateButtonProps {
  lessonId: string;
  quizId: string;
  /** `is_mandatory` của nội dung gốc; bản sao giữ nguyên. Vắng (dữ liệu cũ) = bắt buộc, mặc định của backend. */
  isMandatory?: boolean;
}

/** Nút nhân bản trên hàng nội dung `quiz` của bài học (QA2 Q2-03). */
export function QuizDuplicateButton({ lessonId, quizId, isMandatory = true }: QuizDuplicateButtonProps) {
  const duplicate = useDuplicateQuizContent(lessonId);
  // `isPending` của react-query cập nhật bất đồng bộ nên hai cú bấm sát nhau vẫn lọt qua `disabled`;
  // cờ ref chặn ngay lập tức để không tạo hai bản sao.
  const inFlight = useRef(false);
  const handleClick = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    duplicate.mutate({ quizId, isMandatory }, { onSettled: () => (inFlight.current = false) });
  };
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={handleClick}
      disabled={duplicate.isPending}
      className="h-auto w-auto rounded p-0.5 text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400"
      title="Nhân bản bài trắc nghiệm"
      aria-label="Nhân bản bài trắc nghiệm"
    >
      {duplicate.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Copy className="w-3 h-3" />}
    </Button>
  );
}
