"use client";

import { useState } from "react";
import { Pin } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { Message } from "@/services/conversation.service";
import { MessageAttachments } from "./message-attachments";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  hasAnyMessageAction,
  hasReacted,
  messageActionFlags,
  replyQuoteOf,
} from "@/lib/chat-message-actions";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { MessageActionsMenu } from "./message-actions-menu";
import { MessageInlineEdit } from "./message-inline-edit";
import { MessageReactions } from "./message-reactions";
import { ReplyQuote } from "./message-reply-quote";
import { messageDomId } from "./scroll-to-message";

/**
 * Tên người gửi hiển thị: họ tên, rơi về user_name, cuối cùng "Học viên". Cùng thứ tự với danh sách thành viên
 * nhóm để một người không mang hai tên trong cùng một màn hình. Tin realtime qua WebSocket cũng đi qua đây.
 */
export function senderDisplayName(message: Pick<Message, "sender_full_name" | "sender_name">): string {
  return message.sender_full_name?.trim() || message.sender_name?.trim() || "Học viên";
}

/** Thao tác trên tin: truyền vào thì bong bóng có menu (rê chuột / chuột phải); không truyền thì chỉ đọc. */
export interface MessageBubbleActions {
  currentUserId: string;
  /** DM đang bị chặn: ẩn trả lời + cảm xúc (server từ chối). */
  readOnly?: boolean;
  isSavingEdit?: boolean;
  onReply: (message: Message) => void;
  /** Lưu nội dung đã sửa; gọi `done` khi server nhận để đóng ô sửa (lỗi thì ô sửa giữ nguyên để sửa lại). */
  onEdit: (message: Message, content: string, done: () => void) => void;
  onDelete: (message: Message) => void;
  onTogglePin: (message: Message) => void;
  onToggleReaction: (message: Message, emoji: string, reacted: boolean) => void;
  onJumpToMessage?: (messageId: string) => void;
}

/** Bong bóng một tin nhắn (trích nguyên từ trang Tin nhắn để chat nhóm dùng chung). */
export function MessageBubble({
  message,
  isOwn,
  onAttachmentExpired,
  actions,
}: {
  message: Message;
  isOwn: boolean;
  /** Signed URL của tệp đính kèm đã hết hạn: tải lại tin để server ký URL mới. */
  onAttachmentExpired?: () => void;
  actions?: MessageBubbleActions;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const senderName = senderDisplayName(message);
  const attachments = message.attachments ?? [];
  const hasText = !!message.content?.trim();
  const flags = messageActionFlags(message, isOwn, actions?.readOnly);
  const reactions = message.reactions ?? [];
  const reactedEmojis = new Set(
    reactions.filter((r) => hasReacted(r, actions?.currentUserId ?? "")).map((r) => r.emoji)
  );
  return (
    <div
      id={messageDomId(message.id)}
      className={cn("group flex gap-2 mb-3 rounded-lg transition-colors duration-500", isOwn ? "flex-row-reverse" : "")}
      onContextMenu={(e) => {
        if (!actions || editing) return;
        e.preventDefault();
        setMenuOpen(true);
      }}
    >
      {!isOwn && (
        <Avatar
          src={message.sender_avatar ?? undefined}
          fallback={senderName}
          size="xs"
          className="mt-1 shrink-0"
        />
      )}

      <div className={cn("max-w-[70%] space-y-1", isOwn ? "items-end" : "")}>
        {!isOwn && <p className="text-xs text-muted-foreground">{senderName}</p>}
        {editing && actions ? (
          <MessageInlineEdit
            initial={message.content ?? ""}
            isSaving={!!actions.isSavingEdit}
            onSave={(content) => actions.onEdit(message, content, () => setEditing(false))}
            onCancel={() => setEditing(false)}
          />
        ) : (
          (hasText || attachments.length === 0 || !!message.reply_to) && (
            <div
              className={cn(
                "px-3 py-2 rounded-2xl text-sm break-words",
                isOwn ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted rounded-bl-md"
              )}
            >
              {message.reply_to && (
                <ReplyQuote
                  preview={replyQuoteOf(message.reply_to)}
                  isOwn={isOwn}
                  onJump={actions?.onJumpToMessage}
                />
              )}
              {message.content}
              {message.is_edited && <span className="text-[10px] opacity-70 ml-1">(đã sửa)</span>}
            </div>
          )
        )}
        <MessageAttachments attachments={attachments} isOwn={isOwn} onExpired={onAttachmentExpired} />
        <MessageReactions
          reactions={reactions}
          currentUserId={actions?.currentUserId ?? ""}
          isOwn={isOwn}
          onToggle={actions && flags.canReact ? (emoji, reacted) => actions.onToggleReaction(message, emoji, reacted) : undefined}
        />
        <p className={cn("flex items-center gap-1 text-[10px] text-muted-foreground", isOwn && "justify-end")}>
          {message.is_pinned && (
            <span className="inline-flex items-center gap-0.5">
              <Pin className="h-3 w-3" aria-hidden="true" /> Đã ghim
            </span>
          )}
          {new Date(message.created_at).toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>

      {actions && hasAnyMessageAction(flags) && !editing && (
        <>
          <MessageActionsMenu
            flags={flags}
            isPinned={message.is_pinned}
            isOwn={isOwn}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            reactedEmojis={reactedEmojis}
            onReact={(emoji) => actions.onToggleReaction(message, emoji, reactedEmojis.has(emoji))}
            onReply={() => actions.onReply(message)}
            onEdit={() => setEditing(true)}
            onDelete={() => setConfirmDelete(true)}
            onTogglePin={() => actions.onTogglePin(message)}
          />
          <DeleteMessageDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            onConfirm={() => actions.onDelete(message)}
          />
        </>
      )}
    </div>
  );
}

/** Vạch ngăn ngày giữa các nhóm tin (nhãn từ `dayDividerLabels`). */
export function MessageDayDivider({ label }: { label: string }) {
  return (
    <Separator
      decorative={false}
      aria-label={label}
      className="my-3 flex h-auto items-center gap-3 bg-transparent text-xs text-muted-foreground"
    >
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      <Badge variant="secondary" className="shrink-0 bg-muted px-2.5 py-0.5 font-normal text-muted-foreground dark:bg-muted">{label}</Badge>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </Separator>
  );
}
