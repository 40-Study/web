"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { hasReacted } from "@/lib/chat-message-actions";
import type { MessageReaction } from "@/services/conversation.service";

/** Cảm xúc dưới bong bóng: mỗi emoji một nút kèm số lượt; bấm để thả hoặc gỡ cảm xúc của mình. */
export function MessageReactions({
  reactions,
  currentUserId,
  isOwn,
  onToggle,
}: {
  reactions: MessageReaction[];
  currentUserId: string;
  isOwn: boolean;
  /** `reacted`: người dùng đang có cảm xúc này (bấm sẽ gỡ). */
  onToggle?: (emoji: string, reacted: boolean) => void;
}) {
  const visible = reactions.filter((r) => r.count > 0);
  if (visible.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-1", isOwn && "justify-end")}>
      {visible.map((r) => {
        const mine = hasReacted(r, currentUserId);
        return (
          <Button
            key={r.emoji}
            type="button"
            variant="outline"
            disabled={!onToggle}
            aria-pressed={mine}
            aria-label={`${r.emoji} ${r.count}`}
            onClick={() => onToggle?.(r.emoji, mine)}
            className={cn("h-6 gap-1 rounded-full px-2 text-xs", mine && "border-primary bg-primary/10")}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span aria-hidden="true">{r.count}</span>
          </Button>
        );
      })}
    </div>
  );
}
