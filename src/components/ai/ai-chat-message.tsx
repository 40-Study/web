"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AI_UNAVAILABLE_MESSAGE } from "@/services/ai.service";
import { AiMarkdown } from "./ai-markdown";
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
    <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-800">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
      <span>{text}</span>
      <button
        type="button"
        disabled={!canRetry}
        onClick={() => onRetry(id)}
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-card px-2.5 text-xs font-medium text-amber-900 shadow-xs transition-colors hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        Thử lại
      </button>
    </div>
  );
}

/** Thanh thao tác dưới câu trả lời AI (giống AgentMessageActionBar của AIZ): sao chép, tạo lại, thích/không thích. */
function AgentActionBar({
  content,
  canRetry,
  onRetry,
}: {
  content: string;
  canRetry: boolean;
  onRetry: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState<"like" | "dislike" | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard không khả dụng trong ngữ cảnh hiện tại */
    }
  };

  return (
    <div className="mt-2 flex items-center gap-0.5">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={copied ? "Đã sao chép" : "Sao chép"}
        title={copied ? "Đã sao chép" : "Sao chép"}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
          copied
            ? "bg-emerald-50 text-emerald-600"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>

      <button
        type="button"
        disabled={!canRetry}
        onClick={onRetry}
        aria-label="Tạo lại câu trả lời"
        title="Tạo lại câu trả lời"
        className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <RefreshCw className="h-4 w-4" />
      </button>

      <button
        type="button"
        aria-label="Hữu ích"
        title="Hữu ích"
        aria-pressed={reaction === "like"}
        onClick={() => setReaction((prev) => (prev === "like" ? null : "like"))}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-muted",
          reaction === "like" ? "text-blue-600" : "text-muted-foreground hover:text-foreground"
        )}
      >
        <ThumbsUp className="h-4 w-4" />
      </button>

      <button
        type="button"
        aria-label="Chưa tốt"
        title="Chưa tốt"
        aria-pressed={reaction === "dislike"}
        onClick={() => setReaction((prev) => (prev === "dislike" ? null : "dislike"))}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-muted",
          reaction === "dislike" ? "text-red-600" : "text-muted-foreground hover:text-foreground"
        )}
      >
        <ThumbsDown className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Hiển thị một lượt tin nhắn theo bố cục AIZ (`UserChatMessage` + `AgentChatMessage`):
 * - Người dùng: bong bóng xanh nhạt bo tròn mềm (`bg-blue-50 text-foreground rounded-3xl`), căn phải, không avatar cồng kềnh.
 * - Trợ lý AI: chữ biên tập không khung nặng trực tiếp trên nền sáng `bg-muted/50`, kèm `AiThinkingProcess` phía trên
 *   và thanh thao tác tinh gọn phía dưới.
 */
export function AiChatMessage({ message, canRetry, onRetry, onActionStatus }: Props) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <span className="sr-only">Bạn:</span>
          <div className="inline-block max-w-full rounded-3xl bg-blue-50 px-4 py-2.5 text-[15px] leading-relaxed text-foreground">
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
          <AgentActionBar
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
