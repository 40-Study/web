import { AiMarkdown } from "@/components/ai/ai-markdown";

/** Câu hỏi do AI Studio soạn có thể chứa khối mã ```ngôn ngữ ... ```; câu hỏi thường không có nên giữ cách hiển thị cũ. */
export function hasCodeFence(text: string): boolean {
  return text.includes("```");
}

export function FencedQuestionText({ text }: { text: string }) {
  return <AiMarkdown text={text} className="space-y-2 break-words" />;
}
