"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, MessageSquarePlus, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth.store";
import { AiChatMessage } from "./ai-chat-message";
import { AiStatusBanner } from "./ai-status-banner";
import { MESSAGE_MAX_LENGTH, useAiChat } from "./use-ai-chat";

const SUGGESTIONS = [
  "Giải thích vòng lặp for trong Python bằng ví dụ ngắn",
  "Cách ôn tập hiệu quả trước kỳ kiểm tra?",
  "Đệ quy là gì và khi nào nên dùng?",
];

/** Màn hình chat với trợ lý AI (G1): stream câu trả lời, dừng sinh, thử lại khi AI tạm không khả dụng. */
export function AiChatPanel() {
  const userId = useAuthStore((s) => s.user?.id ?? "");
  const { messages, isSending, send, retry, stop, reset } = useAiChat(userId);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const tooLong = draft.length > MESSAGE_MAX_LENGTH;
  const last = messages[messages.length - 1];

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, last?.content]);

  const submit = (text = draft) => {
    if (send(text)) setDraft("");
  };

  return (
    <section aria-label="Trợ lý AI" className="mx-auto flex h-[calc(100dvh-10rem)] max-w-3xl flex-col gap-3 p-4 sm:p-6 lg:h-[calc(100dvh-6rem)]">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Bot className="h-5 w-5 text-primary-600 dark:text-primary-400" aria-hidden="true" />
            Trợ lý AI
          </h1>
          <p className="text-xs text-muted-foreground">
            Hỏi về bài học, lập trình hay cách học. AI có thể sai, hãy kiểm tra lại thông tin quan trọng.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={reset} disabled={messages.length === 0}>
          <MessageSquarePlus className="mr-1 h-4 w-4" />
          Cuộc trò chuyện mới
        </Button>
      </header>
      <AiStatusBanner />

      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border bg-muted/30 p-3 sm:p-4 dark:bg-slate-950/40">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-muted-foreground">Bắt đầu bằng một câu hỏi, ví dụ:</p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol aria-label="Cuộc trò chuyện" aria-live="polite" className="space-y-4">
            {messages.map((m) => (
              <AiChatMessage key={m.id} message={m} canRetry={!isSending} onRetry={retry} />
            ))}
          </ol>
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex-1">
          <textarea
            aria-label="Câu hỏi cho trợ lý AI"
            rows={2}
            value={draft}
            placeholder="Nhập câu hỏi… (Enter để gửi, Shift+Enter xuống dòng)"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          {tooLong && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              Câu hỏi tối đa {MESSAGE_MAX_LENGTH} ký tự ({draft.length}/{MESSAGE_MAX_LENGTH}).
            </p>
          )}
        </div>
        {isSending ? (
          <Button type="button" variant="outline" onClick={stop}>
            <Square className="mr-1 h-4 w-4" />
            Dừng
          </Button>
        ) : (
          <Button type="submit" disabled={!draft.trim() || tooLong}>
            <Send className="mr-1 h-4 w-4" />
            Gửi
          </Button>
        )}
      </form>
    </section>
  );
}
