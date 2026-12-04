"use client";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Loader2, MessageSquare, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { DesignProject, TeachingArtifact, ThinkingStep } from "@/lib/open-design/project";
import { StudioChatMessage } from "./chat-message";
import { ThinkingTimeline } from "./thinking-timeline";

type SaveProps = NonNullable<ComponentProps<typeof StudioChatMessage>["save"]>;

/** Cột hội thoại: tiêu đề, danh sách tin nhắn cuộn riêng và ô nhập cố định ở đáy. */
export function StudioConversation({
  messages,
  draft,
  skillName,
  busy,
  liveSteps,
  runStartedAt,
  documentCount,
  lessonCount,
  notice,
  composer,
  save,
  onOpenResult,
}: {
  messages: DesignProject["messages"];
  draft: TeachingArtifact | null;
  skillName?: string;
  busy: boolean;
  liveSteps: ThinkingStep[];
  runStartedAt?: number;
  documentCount: number;
  lessonCount: number;
  notice: string;
  composer: ReactNode;
  save: SaveProps;
  onOpenResult: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, busy]);
  // Chỉ tin nhắn có bản nháp mới nhất mới mang thẻ kết quả và thẻ lưu vào bài giảng.
  const latestArtifact = messages.reduce(
    (last, m, i) => (m.role === "assistant" && m.hasArtifact !== false ? i : last),
    -1
  );
  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-card border bg-card shadow-card"
      aria-label="Hội thoại với AI"
    >
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <MessageSquare className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-base font-semibold">Hội thoại</h2>
        {skillName && (
          <Badge className="ml-auto min-w-0 gap-1 bg-muted font-normal text-muted-foreground">
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="truncate">{skillName}</span>
          </Badge>
        )}
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-4 py-5">
        {messages.map((message, index) => (
          <StudioChatMessage
            key={message.id}
            message={message}
            artifact={index === latestArtifact ? draft : undefined}
            onOpen={onOpenResult}
            save={index === latestArtifact ? save : undefined}
          />
        ))}
        {busy && (
          <article role="status" aria-live="polite" className="flex gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="mb-1 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-muted-foreground">
                ForteX AI
                <span className="inline-flex items-center gap-1 font-normal">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Đang xử lý yêu cầu
                  {documentCount ? ` · ${documentCount} tài liệu` : ""}
                  {lessonCount ? ` · ${lessonCount} bài giảng làm bối cảnh` : ""}
                </span>
              </p>
              <ThinkingTimeline steps={liveSteps} running startedAt={runStartedAt} />
            </div>
          </article>
        )}
        {notice && !busy && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        <div ref={end} />
      </div>
      <div className="border-t bg-muted/30 p-3">
        {composer}
        <p className="px-1 pt-2 text-center text-xs text-muted-foreground">
          AI có thể mắc lỗi. Hãy kiểm tra nội dung trước khi sử dụng.
        </p>
      </div>
    </section>
  );
}
