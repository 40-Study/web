"use client";

import { CornerUpLeft, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { CHAT_REACTION_EMOJIS, type MessageActionFlags } from "@/lib/chat-message-actions";

/**
 * Menu thao tác của một tin: nút "..." hiện khi rê chuột (luôn hiện trên màn hình cảm ứng) và mở bằng chuột phải.
 * Mục nào hiện do `flags` (xem `messageActionFlags`): sửa/xoá chỉ cho tin của mình.
 */
export function MessageActionsMenu({
  flags,
  isPinned,
  isOwn,
  open,
  onOpenChange,
  reactedEmojis,
  onReact,
  onReply,
  onEdit,
  onDelete,
  onTogglePin,
}: {
  flags: MessageActionFlags;
  isPinned: boolean;
  isOwn: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Emoji người dùng đã thả trên tin này: bấm lại sẽ gỡ. */
  reactedEmojis: ReadonlySet<string>;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label="Tuỳ chọn tin nhắn"
          className={cn(
            "h-7 w-7 shrink-0 self-center",
            "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100"
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={isOwn ? "end" : "start"} className="w-56">
        {flags.canReact && (
          <>
            <DropdownMenuGroup className="flex justify-between px-1 py-0.5">
              {CHAT_REACTION_EMOJIS.map((emoji) => {
                const reacted = reactedEmojis.has(emoji);
                return (
                  <DropdownMenuItem
                    key={emoji}
                    aria-label={`${reacted ? "Gỡ cảm xúc" : "Thả cảm xúc"} ${emoji}`}
                    onSelect={() => onReact(emoji)}
                    className={cn("h-8 w-8 justify-center rounded-full p-0 text-base", reacted && "bg-primary/10")}
                  >
                    {emoji}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {flags.canReply && (
          <DropdownMenuItem onSelect={onReply}>
            <CornerUpLeft /> Trả lời
          </DropdownMenuItem>
        )}
        {flags.canPin && (
          <DropdownMenuItem onSelect={onTogglePin}>
            {isPinned ? <PinOff /> : <Pin />} {isPinned ? "Bỏ ghim tin" : "Ghim tin"}
          </DropdownMenuItem>
        )}
        {flags.canEdit && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Sửa
          </DropdownMenuItem>
        )}
        {flags.canDelete && (
          <DropdownMenuItem onSelect={onDelete} className="text-red-600 focus:text-red-700">
            <Trash2 /> Xoá
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
