import type { ReactNode } from "react";
import { AiMarkdown } from "@/components/ai/ai-markdown";

const FENCED_BLOCK = /(```[^\n`]*\n[\s\S]*?```)/g;

/** Câu hỏi do AI Studio soạn có thể chứa khối mã ```ngôn ngữ ... ```; câu hỏi thường không có nên giữ cách hiển thị cũ. */
export function hasCodeFence(text: string | null | undefined): boolean {
  return (text ?? "").includes("```");
}

/**
 * Câu hỏi trắc nghiệm: khối mã đóng khung ``` hiện thành khối mã giữ nguyên thụt dòng, phần chữ còn lại do `renderProse`
 * của từng màn hình dựng (vd. làm nổi mã nội tuyến) và giữ xuống dòng. Câu không có khối mã đi đúng đường cũ.
 */
export function QuestionText({
  text,
  renderProse = (prose) => prose,
}: {
  text: string | null | undefined;
  renderProse?: (prose: string) => ReactNode;
}) {
  if (!text || !hasCodeFence(text)) return <>{renderProse(text ?? "")}</>;
  return (
    <div className="space-y-2 break-words">
      {text.split(FENCED_BLOCK).map((part, i) =>
        part.startsWith("```") ? (
          <AiMarkdown key={i} text={part} className="space-y-2" />
        ) : part.trim() ? (
          <div key={i} className="whitespace-pre-line">
            {renderProse(part.trim())}
          </div>
        ) : null
      )}
    </div>
  );
}
