/**
 * Quy tắc thuần cho menu thao tác trên tin nhắn chat (không React, test được trực tiếp).
 */
import type { Message, MessageReaction } from "@/services/conversation.service";

/** Bộ cảm xúc cố định của menu: nhỏ gọn, đủ dùng, khớp giới hạn `emoji` (1-20 ký tự) của backend. */
export const CHAT_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export interface MessageActionFlags {
  /** Chỉ tin của chính mình và là tin chữ (sửa nội dung chữ; tin chỉ có tệp không có gì để sửa). */
  canEdit: boolean;
  /** Chỉ tin của chính mình. */
  canDelete: boolean;
  canReply: boolean;
  canReact: boolean;
  canPin: boolean;
}

/**
 * Menu nào hiện cho tin nào. Sửa/xoá thuộc người gửi; trả lời, cảm xúc, ghim dành cho mọi người trong hội thoại.
 * `readOnly` (DM đang bị chặn): server từ chối (403) gửi, cảm xúc, sửa, xoá và ghim/bỏ ghim tin trong DM bị chặn nên
 * ẩn hết; khung chat chỉ còn đọc lịch sử.
 */
export function messageActionFlags(
  message: Pick<Message, "type" | "content">,
  isOwn: boolean,
  readOnly = false
): MessageActionFlags {
  return {
    canEdit: isOwn && message.type === "TEXT" && !!message.content?.trim() && !readOnly,
    canDelete: isOwn && !readOnly,
    canReply: !readOnly,
    canReact: !readOnly,
    canPin: !readOnly,
  };
}

export function hasAnyMessageAction(flags: MessageActionFlags): boolean {
  return Object.values(flags).some(Boolean);
}

/** Người dùng hiện tại đã thả cảm xúc này chưa (`users` là danh sách user id). */
export function hasReacted(reaction: Pick<MessageReaction, "users">, userId: string): boolean {
  return !!userId && (reaction.users ?? []).includes(userId);
}

export interface ReplyPreview {
  messageId: string;
  senderName: string;
  snippet: string;
}

const SNIPPET_MAX = 80;

function snippetOf(content: string | undefined, type: string, hasAttachments = false): string {
  const text = content?.trim();
  if (text) return text.length > SNIPPET_MAX ? `${text.slice(0, SNIPPET_MAX)}…` : text;
  return hasAttachments || type !== "TEXT" ? "[Tệp đính kèm]" : "";
}

/** Đoạn trích của tin đang được trả lời, hiện trong ô soạn. */
export function replyPreviewOf(message: Message): ReplyPreview {
  return {
    messageId: message.id,
    senderName: message.sender_full_name?.trim() || message.sender_name?.trim() || "Học viên",
    snippet: snippetOf(message.content, message.type, (message.attachments?.length ?? 0) > 0),
  };
}

/** Đoạn trích `reply_to` do server trả kèm tin đã gửi, hiện phía trên bong bóng. */
export function replyQuoteOf(replyTo: NonNullable<Message["reply_to"]>): ReplyPreview {
  return {
    messageId: replyTo.id,
    senderName: replyTo.sender_full_name?.trim() || replyTo.sender_name?.trim() || "Học viên",
    snippet: snippetOf(replyTo.content, replyTo.type),
  };
}
