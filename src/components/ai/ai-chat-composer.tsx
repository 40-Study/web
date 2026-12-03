"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ArrowUp, Paperclip, Sparkles, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { MESSAGE_MAX_LENGTH } from "./use-ai-chat";

interface ComposerProps {
  /** Chip ngữ cảnh và bảng đính kèm, hiện ngay trên khung nhập. */
  children?: ReactNode;
  /** Nút "Đính kèm"; không truyền khi vai trò hiện tại không có gì để đính kèm. */
  attach?: { open: boolean; count: number; onToggle: () => void; buttonRef: RefObject<HTMLButtonElement> };
  draft: string;
  setDraft: (v: string) => void;
  tooLong: boolean;
  isSending: boolean;
  onSubmit: (text?: string) => void;
  onStop: () => void;
}

/** Khung nhập liệu thẻ trắng nổi kiểu `ChatInput.vue` của AIZ. */
export function AiChatComposer({
  children,
  attach,
  draft,
  setDraft,
  tooLong,
  isSending,
  onSubmit,
  onStop,
}: ComposerProps) {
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
      {children}
      <div
        className={cn(
          "relative rounded-2xl border bg-card p-3 shadow-sm transition-all duration-150",
          tooLong
            ? "border-red-300 ring-1 ring-red-200"
            : "border-border focus-within:border-input focus-within:shadow-md"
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
          className="max-h-44 w-full resize-none border-0 bg-transparent px-1 py-0.5 text-[15px] leading-relaxed text-foreground !shadow-none outline-none placeholder:text-muted-foreground focus:!shadow-none focus:outline-none focus-visible:!shadow-none focus-visible:outline-none"
        />

        <div className="mt-2 flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {attach && (
              <button
                ref={attach.buttonRef}
                type="button"
                onClick={attach.onToggle}
                aria-expanded={attach.open}
                aria-label={attach.count > 0 ? `Đính kèm (đã chọn ${attach.count})` : "Đính kèm"}
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                  attach.open || attach.count > 0
                    ? "border-blue-200 bg-blue-50 text-blue-700"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Paperclip className="h-3 w-3" aria-hidden="true" />
                Đính kèm{attach.count > 0 ? ` (${attach.count})` : ""}
              </button>
            )}
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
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
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background shadow-xs transition-colors hover:bg-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                  : "cursor-not-allowed bg-muted text-muted-foreground"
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
