"use client";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { AiAssistantHeader } from "@/components/ai/ai-assistant-header";
import type { DesignProject, TeachingArtifact, ThinkingStep } from "@/lib/open-design/project";
import { StudioChatMessage } from "./chat-message";
import { ThinkingTimeline } from "./thinking-timeline";

type SaveProps = NonNullable<ComponentProps<typeof StudioChatMessage>["save"]>;

/** Cột hội thoại chính, căn giữa với bề rộng đọc thoải mái; ô nhập dính ở đáy. */
export const STUDIO_COLUMN = "mx-auto w-full max-w-[720px] px-4";

export function StudioConversation({
  messages,
  draft,
  busy,
  liveSteps,
  runStartedAt,
  documentCount,
  lessonCount,
  notice,
  composer,
  save,
  panelOpen,
  onOpenResult,
}: {
  messages: DesignProject["messages"];
  draft: TeachingArtifact | null;
  busy: boolean;
  liveSteps: ThinkingStep[];
  runStartedAt?: number;
  documentCount: number;
  lessonCount: number;
  notice: string;
  composer: ReactNode;
  save: SaveProps;
  panelOpen: boolean;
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
  const context = [
    documentCount ? `${documentCount} tài liệu` : "",
    lessonCount ? `${lessonCount} bài giảng làm bối cảnh` : "",
  ].filter(Boolean);
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col" aria-label="Hội thoại với AI">
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className={`${STUDIO_COLUMN} space-y-6 py-5`}>
          {messages.map((message, index) => (
            <StudioChatMessage
              key={message.id}
              message={message}
              artifact={index === latestArtifact ? draft : undefined}
              panelOpen={panelOpen}
              onOpen={onOpenResult}
              save={index === latestArtifact ? save : undefined}
            />
          ))}
          {busy && (
            <article role="status" aria-live="polite" className="min-w-0">
              <AiAssistantHeader name="ForteX AI" />
              {context.length > 0 && (
                <p className="mb-1 text-xs text-muted-foreground">Bối cảnh: {context.join(" · ")}</p>
              )}
              <ThinkingTimeline steps={liveSteps} running startedAt={runStartedAt} />
            </article>
          )}
          {notice && !busy && (
            <p role="status" className="text-sm text-muted-foreground">
              {notice}
            </p>
          )}
          <div ref={end} />
        </div>
      </div>
      <div className="shrink-0 pb-3">
        <div className={STUDIO_COLUMN}>
          {composer}
          <p className="px-1 pt-1.5 text-center text-xs text-muted-foreground">
            <span className="max-sm:hidden">Enter để gửi · Shift+Enter xuống dòng · </span>
            AI có thể mắc lỗi, hãy kiểm tra nội dung.
          </p>
        </div>
      </div>
    </section>
  );
}
