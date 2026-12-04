"use client";

import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { Message } from "@/services/conversation.service";
import { MessageAttachments } from "./message-attachments";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

/**
 * Tên người gửi hiển thị: họ tên, rơi về user_name, cuối cùng "Học viên". Cùng thứ tự với danh sách thành viên
 * nhóm để một người không mang hai tên trong cùng một màn hình. Tin realtime qua WebSocket cũng đi qua đây.
 */
export function senderDisplayName(message: Pick<Message, "sender_full_name" | "sender_name">): string {
  return message.sender_full_name?.trim() || message.sender_name?.trim() || "Học viên";
}

/** Bong bóng một tin nhắn (trích nguyên từ trang Tin nhắn để chat nhóm dùng chung). */
export function MessageBubble({
  message,
  isOwn,
  onAttachmentExpired,
}: {
  message: Message;
  isOwn: boolean;
  /** Signed URL của tệp đính kèm đã hết hạn: tải lại tin để server ký URL mới. */
  onAttachmentExpired?: () => void;
}) {
  const senderName = senderDisplayName(message);
  const attachments = message.attachments ?? [];
  const hasText = !!message.content?.trim();
  return (
    <div className={cn("flex gap-2 mb-3", isOwn ? "flex-row-reverse" : "")}>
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
        {(hasText || attachments.length === 0) && (
          <div
            className={cn(
              "px-3 py-2 rounded-2xl text-sm break-words",
              isOwn ? "bg-primary text-primary-foreground rounded-br-md" : "bg-muted rounded-bl-md"
            )}
          >
            {message.content}
            {message.is_edited && <span className="text-[10px] opacity-70 ml-1">(đã sửa)</span>}
          </div>
        )}
        <MessageAttachments attachments={attachments} isOwn={isOwn} onExpired={onAttachmentExpired} />
        <p className={cn("text-[10px] text-muted-foreground", isOwn && "text-right")}>
          {new Date(message.created_at).toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </div>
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
