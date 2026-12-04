"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ArrowUp, Paperclip, Sparkles, Square } from "lucide-react";
import { Badge, Button, Textarea } from "@/components/ui";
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
  /** Ngăn kéo hẹp: bỏ dòng gợi ý phím tắt để hàng chân khung không bị cắt chữ. */
  compact?: boolean;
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
  compact = false,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  // Khung chat trong ngăn kéo vẫn được dựng khi ngăn kéo đóng (không gắn vào cây DOM hiển thị) nên lần đo trên
  // chỉ ra scrollHeight 0; đo lại mỗi khi ô nhập hiện ra để ô không bị co còn vài pixel.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
        <Textarea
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
          className="max-h-44 min-h-0 border-0 bg-transparent px-1 py-0.5 text-[15px] leading-relaxed text-foreground !shadow-none hover:border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
        />

        <div className="mt-2 flex items-center justify-between gap-2 pt-1">
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {attach && (
              <Button
                ref={attach.buttonRef}
                type="button"
                variant="outline"
                onClick={attach.onToggle}
                aria-expanded={attach.open}
                aria-label={attach.count > 0 ? `Đính kèm (đã chọn ${attach.count})` : "Đính kèm"}
                className={cn(
                  "h-7 shrink-0 gap-1 rounded-full px-2.5 text-[11px] shadow-none",
                  attach.open || attach.count > 0
                    ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Paperclip className="h-3 w-3" aria-hidden="true" />
                Đính kèm{attach.count > 0 ? ` (${attach.count})` : ""}
              </Button>
            )}
            <Badge variant="outline" className="shrink-0 gap-1 whitespace-nowrap bg-muted/50 px-2.5 text-[11px] text-muted-foreground">
              <Sparkles className="h-3 w-3 text-blue-600" aria-hidden="true" />
              Trợ lý học tập AI
            </Badge>
          </div>

          {isSending ? (
            <Button
              type="button"
              size="icon"
              onClick={onStop}
              aria-label="Dừng"
              title="Dừng tạo câu trả lời"
              className="h-9 w-9 shrink-0 rounded-full bg-foreground text-background hover:bg-foreground/85 dark:hover:bg-foreground/85"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!canSend}
              aria-label="Gửi"
              title="Gửi câu hỏi"
              className={cn(
                "h-9 w-9 shrink-0 rounded-full",
                !canSend && "bg-muted text-muted-foreground opacity-100"
              )}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {!compact && (
        <p className="mt-1.5 hidden px-1 text-center text-xs text-muted-foreground sm:block">
          Enter để gửi · Shift+Enter để xuống dòng
        </p>
      )}

      {tooLong && (
        <p role="alert" className="mt-1.5 px-1 text-xs text-red-600">
          Câu hỏi tối đa {MESSAGE_MAX_LENGTH} ký tự ({draft.length}/{MESSAGE_MAX_LENGTH}).
        </p>
      )}
    </form>
  );
}
