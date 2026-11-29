"use client";

import { AlertTriangle, Bot, Loader2, RefreshCw, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AI_UNAVAILABLE_MESSAGE } from "@/services/ai.service";
import { AiMarkdown } from "./ai-markdown";
import type { ChatMessage } from "./chat-storage";

interface Props {
  message: ChatMessage;
  canRetry: boolean;
  onRetry: (id: string) => void;
}

function RetryRow({ text, id, canRetry, onRetry }: { text: string; id: string } & Omit<Props, "message">) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{text}</span>
      <Button type="button" size="sm" variant="outline" className="h-7 px-2" disabled={!canRetry} onClick={() => onRetry(id)}>
        <RefreshCw className="mr-1 h-3 w-3" />
        Thử lại
      </Button>
    </div>
  );
}

export function AiChatMessage({ message, canRetry, onRetry }: Props) {
  const isUser = message.role === "user";
  const Icon = isUser ? User : Bot;
  return (
    <li className={cn("flex gap-3", isUser && "flex-row-reverse")}>
      <span
        className={cn(
          "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          isUser
            ? "bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        )}
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </span>
      <div
        className={cn(
          "min-w-0 max-w-[85%] rounded-2xl px-4 py-3",
          isUser
            ? "bg-primary text-primary-foreground"
            : "border border-border bg-card text-card-foreground dark:bg-slate-900"
        )}
      >
        <span className="sr-only">{isUser ? "Bạn:" : "Trợ lý AI:"}</span>
        {isUser ? (
          <p className="whitespace-pre-wrap break-words text-sm">{message.content}</p>
        ) : message.content ? (
          <AiMarkdown text={message.content} />
        ) : message.status === "streaming" ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Trợ lý đang soạn câu trả lời…
          </p>
        ) : null}
        {message.status === "stopped" && (
          <p className="mt-2 text-xs text-muted-foreground">Đã dừng sinh câu trả lời.</p>
        )}
        {message.status === "unavailable" && (
          <RetryRow id={message.id} text={AI_UNAVAILABLE_MESSAGE} canRetry={canRetry} onRetry={onRetry} />
        )}
        {message.status === "error" && (
          <RetryRow id={message.id} text={message.error ?? "Có lỗi xảy ra, vui lòng thử lại"} canRetry={canRetry} onRetry={onRetry} />
        )}
      </div>
    </li>
  );
}
