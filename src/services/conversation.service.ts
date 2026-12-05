import { api } from "@/lib/api-client";
import { businessRequest } from "./business-request";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface Conversation {
  id: string;
  type: "DIRECT" | "GROUP";
  name?: string;
  group_id?: string;
  last_message?: Message;
  last_message_at?: string;
  message_count: number;
  unread_count: number;
  is_muted: boolean;
  is_pinned: boolean;
  /**
   * Chỉ có ở chi tiết hội thoại DM 1-1 (GET /conversations/:id, POST /conversations/direct): true khi giữa hai
   * người có chặn ở bất kỳ chiều nào. Vắng mặt (danh sách, chat nhóm) = chưa biết, KHÔNG phải "không chặn".
   * Chỉ là cờ: backend cố ý không nói ai chặn ai.
   */
  is_blocked?: boolean;
  participants: Participant[];
  created_at: string;
  updated_at: string;
}

export interface Participant {
  user_id: string;
  user_name: string;
  /** Họ tên hiển thị; vắng mặt khi chưa có (khi đó dùng `user_name`). */
  full_name?: string;
  email: string;
  avatar_url?: string;
  is_online: boolean;
  joined_at: string;
  last_read_at?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id?: string;
  sender_name: string;
  /** Họ tên hiển thị; vắng mặt khi người gửi chưa có họ tên (khi đó dùng `sender_name`). */
  sender_full_name?: string;
  sender_avatar?: string;
  type: string;
  content?: string;
  metadata?: unknown;
  reply_to?: {
    id: string;
    sender_id?: string;
    sender_name: string;
    /** Họ tên người gửi tin được trả lời; vắng mặt thì dùng `sender_name`. */
    sender_full_name?: string;
    content?: string;
    type: string;
  };
  status: string;
  is_edited: boolean;
  edited_at?: string;
  is_pinned: boolean;
  reactions?: MessageReaction[];
  attachments?: MessageAttachment[];
  created_at: string;
}

export interface MessageReaction {
  emoji: string;
  count: number;
  users: string[];
}

export interface MessageAttachment {
  id: string;
  file_name: string;
  /** Presigned GET hạn 15 phút (`url_expires_at`); rỗng khi server chưa ký được (thử lại sau bằng cách tải lại tin). */
  file_url: string;
  url_expires_at?: string;
  file_size?: number;
  mime_type?: string;
  thumbnail_url?: string;
}

/** Kết quả POST /attachments/upload: `upload_id` gửi kèm tin trong `attachments` (tối đa 10, hết hạn sau 24 giờ). */
export interface MessageUpload {
  upload_id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface SendMessageData {
  content?: string;
  type?: string;
  reply_to_id?: string;
  /** `upload_id` của các tệp đã tải lên; có tệp thì `content` có thể bỏ trống. */
  attachments?: string[];
}

export interface UnreadCount {
  total_unread: number;
  conversations: { conversation_id: string; unread_count: number }[];
}

type R<T> = { message: string; data: T };

// ─── Service ────────────────────────────────────────────────────────────────

export const conversationService = {
  // Conversations
  list: (params?: { page?: number; limit?: number }) =>
    api
      .get<R<{ conversations: Conversation[]; total_count: number }>>("/conversations", { params })
      .then((r) => r.data.data),

  createDirect: (userId: string) =>
    api
      .post<R<Conversation>>("/conversations/direct", { user_id: userId })
      .then((r) => r.data.data),

  getById: (id: string) =>
    api.get<R<Conversation>>(`/conversations/${id}`).then((r) => r.data.data),

  markAsRead: (id: string) =>
    api.post(`/conversations/${id}/read`).then((r) => r.data),

  mute: (id: string) =>
    api.post(`/conversations/${id}/mute`).then((r) => r.data),

  unmute: (id: string) =>
    api.post(`/conversations/${id}/unmute`).then((r) => r.data),

  pin: (id: string) =>
    api.post(`/conversations/${id}/pin`).then((r) => r.data),

  unpin: (id: string) =>
    api.post(`/conversations/${id}/unpin`).then((r) => r.data),

  // Messages
  getMessages: (convId: string, params?: { page?: number; limit?: number }) =>
    api
      .get<R<{ messages: Message[]; total_count: number }>>(`/conversations/${convId}/messages`, {
        params,
      })
      .then((r) => r.data.data),

  // Gửi / sửa / xoá đi qua businessRequest để giữ `code` của 403 ERR_CONVERSATION_BLOCKED (DM bị chặn):
  // interceptor chung đổi mọi 403 thành ForbiddenError và làm rơi mất mã này.
  sendMessage: (convId: string, data: SendMessageData) =>
    businessRequest<Message>({ method: "POST", url: `/conversations/${convId}/messages`, data }),

  // Tải tệp đính kèm trước khi gửi tin. Qua businessRequest để giữ `code` của 429 (ATTACHMENT_RATE_LIMITED /
  // ATTACHMENT_QUOTA_EXCEEDED kèm `reason`) mà chat-attachment.ts đổi thành câu tiếng Việt.
  uploadAttachment: (file: File, onProgress?: (percent: number) => void, signal?: AbortSignal) => {
    const form = new FormData();
    form.append("file", file);
    return businessRequest<MessageUpload>({
      method: "POST",
      url: "/attachments/upload",
      data: form,
      signal,
      // Tệp 4 MB qua mạng chậm vượt timeout mặc định 15s của client.
      timeout: 60_000,
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      },
    });
  },

  /** Gỡ tệp đã tải lên mà chưa gửi: trả lại một chỗ trong hạn mức tệp chờ gửi (404 nếu đã gửi/đã gỡ). */
  deleteUpload: (uploadId: string) =>
    businessRequest<unknown>({ method: "DELETE", url: `/attachments/${uploadId}` }),

  editMessage: (convId: string, messageId: string, content: string) =>
    businessRequest<Message>({ method: "PUT", url: `/conversations/${convId}/messages/${messageId}`, data: { content } }),

  deleteMessage: (convId: string, messageId: string) =>
    businessRequest<unknown>({ method: "DELETE", url: `/conversations/${convId}/messages/${messageId}` }),

  pinMessage: (convId: string, messageId: string) =>
    businessRequest<unknown>({ method: "POST", url: `/conversations/${convId}/messages/${messageId}/pin` }),

  unpinMessage: (convId: string, messageId: string) =>
    businessRequest<unknown>({ method: "POST", url: `/conversations/${convId}/messages/${messageId}/unpin` }),

  // Reactions
  addReaction: (convId: string, messageId: string, emoji: string) =>
    businessRequest<unknown>({ method: "POST", url: `/conversations/${convId}/messages/${messageId}/reactions`, data: { emoji } }),

  removeReaction: (convId: string, messageId: string, emoji: string) =>
    businessRequest<unknown>({ method: "DELETE", url: `/conversations/${convId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}` }),

  // Search & unread
  searchMessages: (params: { q: string; conversation_id?: string; page?: number; limit?: number }) =>
    api
      .get<R<{ messages: Message[]; total_count: number }>>("/messages/search", { params })
      .then((r) => r.data.data),

  getUnreadCount: () =>
    api.get<R<UnreadCount>>("/messages/unread").then((r) => r.data.data),
};
