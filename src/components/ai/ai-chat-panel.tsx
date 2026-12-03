"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageSquare, Sparkles, Square, SquarePen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { AiChatMessage } from "./ai-chat-message";
import { AiStatusBanner } from "./ai-status-banner";
import { replyAnnouncement } from "./reply-announcement";
import { MESSAGE_MAX_LENGTH, useAiChat } from "./use-ai-chat";

const SUGGESTIONS = [
  "Giải thích vòng lặp for trong Python bằng ví dụ ngắn",
  "Cách ôn tập hiệu quả trước kỳ kiểm tra?",
  "Đệ quy là gì và khi nào nên dùng?",
];

interface ComposerProps {
  draft: string;
  setDraft: (v: string) => void;
  tooLong: boolean;
  isSending: boolean;
  onSubmit: (text?: string) => void;
  onStop: () => void;
}

/** Khung nhập liệu thẻ trắng nổi kiểu `ChatInput.vue` của AIZ. */
function ChatComposer({ draft, setDraft, tooLong, isSending, onSubmit, onStop }: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  const canSend = Boolean(draft.trim()) && !tooLong;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="w-full"
    >
      <div
        className={cn(
          "relative rounded-2xl border bg-card p-3 shadow-sm transition-all duration-150",
          tooLong
            ? "border-red-300 ring-1 ring-red-200"
            : "border-border focus-within:border-gray-300 focus-within:shadow-md"
        )}
      >
        <textarea
          ref={textareaRef}
          aria-label="Câu hỏi cho trợ lý AI"
          rows={2}
          value={draft}
          placeholder="Hỏi bất cứ điều gì về bài học, lập trình hay ôn tập…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
          className="max-h-44 w-full resize-none border-0 bg-transparent px-1 py-0.5 text-[15px] leading-relaxed text-foreground !shadow-none outline-none placeholder:text-gray-400 focus:!shadow-none focus:outline-none focus-visible:!shadow-none focus-visible:outline-none"
        />

        <div className="mt-2 flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-2 text-xs text-gray-400">
            <span className="inline-flex items-center gap-1 rounded-full border border-gray-200/80 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <Sparkles className="h-3 w-3 text-blue-600" aria-hidden="true" />
              Trợ lý học tập AI
            </span>
            <span className="hidden truncate sm:inline">Enter để gửi · Shift+Enter xuống dòng</span>
          </div>

          {isSending ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Dừng"
              title="Dừng tạo câu trả lời"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white shadow-xs transition-colors hover:bg-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Gửi"
              title="Gửi câu hỏi"
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                canSend
                  ? "bg-blue-600 text-white shadow-xs hover:bg-blue-700"
                  : "cursor-not-allowed bg-muted text-gray-400"
              )}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {tooLong && (
        <p role="alert" className="mt-1.5 px-1 text-xs text-red-600">
          Câu hỏi tối đa {MESSAGE_MAX_LENGTH} ký tự ({draft.length}/{MESSAGE_MAX_LENGTH}).
        </p>
      )}
    </form>
  );
}

/**
 * Màn hình chat với trợ lý AI theo phong cách sáng tối giản của AIZ:
 * nền sáng `bg-muted/50`, cột hội thoại căn giữa không khung nặng, khung nhập thẻ trắng nổi,
 * tiến trình suy nghĩ realtime thu gọn được phía trên mỗi câu trả lời.
 */
export function AiChatPanel() {
  const userId = useAuthStore((s) => s.user?.id ?? "");
  const { messages, isSending, send, retry, stop, reset } = useAiChat(userId);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const tooLong = draft.length > MESSAGE_MAX_LENGTH;
  const last = messages[messages.length - 1];
  const isEmpty = messages.length === 0;

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, last?.content, last?.thinkingSteps?.length]);

  const submit = (text = draft) => {
    if (send(text)) setDraft("");
  };

  return (
    <section
      aria-label="Trợ lý AI"
      className="flex h-[calc(100dvh-8.5rem)] min-h-0 flex-col bg-muted/50 text-foreground lg:h-[calc(100dvh-4rem)]"
    >
      {/* Thanh tiêu đề tối giản kiểu ChatHeader của AIZ */}
      <header className="flex shrink-0 items-center justify-between border-b border-gray-200/70 bg-gray-50/90 px-4 py-2.5 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-blue-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h1 className="truncate text-sm font-semibold text-foreground">Trợ lý AI</h1>
          <AiStatusBanner />
        </div>

        <button
          type="button"
          onClick={reset}
          disabled={isEmpty}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
        >
          <SquarePen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          Cuộc trò chuyện mới
        </button>
      </header>

      {isEmpty ? (
        /* Trạng thái trống căn giữa giống EmptyChatState.vue của AIZ */
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
          <div className="flex w-full max-w-2xl flex-col items-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card text-blue-600 shadow-xs">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-center text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Tôi có thể giúp gì cho bạn hôm nay?
            </h2>
            <p className="mt-1.5 mb-6 text-center text-sm text-muted-foreground">
              Hỏi về bài học, gỡ lỗi lập trình hoặc lập kế hoạch ôn tập hiệu quả.
            </p>

            <ChatComposer
              draft={draft}
              setDraft={setDraft}
              tooLong={tooLong}
              isSending={isSending}
              onSubmit={submit}
              onStop={stop}
            />

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:border-gray-300 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-6 pb-8">
            <ol
              aria-label="Cuộc trò chuyện"
              aria-busy={isSending}
              className="mx-auto w-full max-w-2xl space-y-6 xl:max-w-3xl"
            >
              {messages.map((m) => (
                <AiChatMessage key={m.id} message={m} canRetry={!isSending} onRetry={retry} />
              ))}
            </ol>
            <p role="status" className="sr-only">
              {replyAnnouncement(messages, isSending)}
            </p>
            <div ref={endRef} />
          </div>

          <div className="shrink-0 bg-gray-50/95 px-4 pt-2 pb-4 backdrop-blur-sm">
            <div className="mx-auto w-full max-w-2xl xl:max-w-3xl">
              <ChatComposer
                draft={draft}
                setDraft={setDraft}
                tooLong={tooLong}
                isSending={isSending}
                onSubmit={submit}
                onStop={stop}
              />
              <p className="mt-2 text-center text-[11px] text-gray-400">
                AI có thể sai, hãy kiểm tra lại thông tin quan trọng.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
