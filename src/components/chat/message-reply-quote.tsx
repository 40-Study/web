"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ReplyPreview } from "@/lib/chat-message-actions";

/** Trích dẫn tin được trả lời, nằm phía trên nội dung bong bóng của tin đã gửi. Bấm để cuộn tới tin gốc. */
export function ReplyQuote({
  preview,
  isOwn,
  onJump,
}: {
  preview: ReplyPreview;
  isOwn: boolean;
  onJump?: (messageId: string) => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={() => onJump?.(preview.messageId)}
      aria-label={`Tin được trả lời của ${preview.senderName}: ${preview.snippet}`}
      className={cn(
        "mb-1 block h-auto w-full whitespace-normal rounded-none border-l-2 bg-transparent p-0 pl-2 text-left text-xs font-normal hover:bg-transparent",
        isOwn ? "border-primary-foreground/60 text-primary-foreground/90" : "border-primary/60 text-muted-foreground"
      )}
    >
      <span className="block font-medium">{preview.senderName}</span>
      <span className="block truncate">{preview.snippet}</span>
    </Button>
  );
}

/** Dải "Đang trả lời ..." phía trên ô soạn; bấm X để bỏ trả lời. */
export function ComposerReplyPreview({ preview, onCancel }: { preview: ReplyPreview; onCancel: () => void }) {
  return (
    <div
      data-testid="composer-reply-preview"
      className="flex items-center gap-2 border-t bg-muted/40 px-4 py-2 text-xs"
    >
      <div className="min-w-0 flex-1 border-l-2 border-primary/60 pl-2">
        <p className="font-medium">Đang trả lời {preview.senderName}</p>
        <p className="truncate text-muted-foreground">{preview.snippet}</p>
      </div>
      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={onCancel} aria-label="Bỏ trả lời">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
