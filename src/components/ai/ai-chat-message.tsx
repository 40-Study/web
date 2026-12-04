"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { AI_UNAVAILABLE_MESSAGE } from "@/services/ai.service";
import { AiAssistantHeader } from "./ai-assistant-header";
import { AiMarkdown } from "./ai-markdown";
import { AiMessageActions } from "./ai-message-actions";
import { AiThinkingProcess } from "./ai-thinking-process";
import type { ChatActionStatus, ChatMessage } from "./chat-storage";
import { AiActionCards } from "./global/ai-action-cards";
import { AiContextChips } from "./global/ai-context-chips";

interface Props {
  message: ChatMessage;
  canRetry: boolean;
  onRetry: (id: string) => void;
  /** Ghi quyết định của người dùng trên thẻ hành động; không truyền thì không hiện thẻ. */
  onActionStatus?: (messageId: string, index: number, status: ChatActionStatus) => boolean | void;
}

function RetryRow({
  text,
  id,
  canRetry,
  onRetry,
}: { text: string; id: string } & Pick<Props, "canRetry" | "onRetry">) {
  return (
    // ui-primitives-ignore: banner cảnh báo có nút thử lại, không phải chip (ui chưa có Alert)
    <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-800">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
      <span>{text}</span>
      <Button
        type="button"
        variant="outline"
        disabled={!canRetry}
        onClick={() => onRetry(id)}
        className="h-7 gap-1 border-amber-200 px-2.5 text-xs text-amber-900 hover:bg-amber-50"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        Thử lại
      </Button>
    </div>
  );
}

/**
 * Một lượt tin nhắn:
 * - Người dùng: bong bóng sáng bo tròn, căn phải.
 * - Trợ lý AI: hàng đầu (avatar + tên), các pha suy luận thu gọn được, nội dung trả lời không khung, thẻ hành động và
 *   hàng thao tác lặng (sao chép, tạo lại).
 */
export function AiChatMessage({ message, canRetry, onRetry, onActionStatus }: Props) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <span className="sr-only">Bạn:</span>
          <div className="inline-block max-w-full rounded-2xl bg-muted px-3.5 py-2 text-[15px] leading-relaxed text-foreground">
            <p className="whitespace-pre-wrap break-words">{message.content}</p>
          </div>
          {message.attachments && message.attachments.length > 0 && (
            <div className="mt-1.5 flex justify-end">
              <AiContextChips pageTitle={null} attachments={message.attachments} />
            </div>
          )}
        </div>
      </li>
    );
  }

  const showThinking =
    message.status === "streaming" || (message.thinkingSteps && message.thinkingSteps.length > 0);
  const showActions = message.status === "done" && Boolean(message.content);

  return (
    <li className="flex justify-start">
      <div className="w-full min-w-0 max-w-full">
        <span className="sr-only">Trợ lý AI:</span>
        <AiAssistantHeader name="Trợ lý AI" />

        {showThinking && (
          <AiThinkingProcess
            steps={message.thinkingSteps ?? []}
            running={message.status === "streaming" && !message.content}
            status={message.status}
            startedAt={message.thinkingStartedAt}
            durationMs={message.thinkingDurationMs}
            hasAnswer={Boolean(message.content)}
          />
        )}

        {message.content ? <AiMarkdown text={message.content} /> : null}

        {message.status === "done" && message.actions && onActionStatus && (
          <AiActionCards
            actions={message.actions}
            statuses={message.actionStatuses}
            onStatus={(index, status) => onActionStatus(message.id, index, status)}
          />
        )}

        {showActions && (
          <AiMessageActions
            content={message.content}
            canRetry={canRetry}
            onRetry={() => onRetry(message.id)}
          />
        )}

        {message.status === "stopped" && (
          <p className="mt-2 text-xs text-muted-foreground">Đã dừng tạo câu trả lời.</p>
        )}
        {message.status === "unavailable" && (
          <RetryRow id={message.id} text={AI_UNAVAILABLE_MESSAGE} canRetry={canRetry} onRetry={onRetry} />
        )}
        {message.status === "error" && (
          <RetryRow
            id={message.id}
            text={message.error ?? "Có lỗi xảy ra, vui lòng thử lại"}
            canRetry={canRetry}
            onRetry={onRetry}
          />
        )}
      </div>
    </li>
  );
}
