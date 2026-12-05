import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { chatAttachmentErrorMessage, isChatAttachmentError } from "@/lib/chat-attachment";
import { ForbiddenError } from "@/lib/errors";
import { conversationService, type SendMessageData } from "@/services/conversation.service";

export const conversationKeys = {
  all: ["conversations"] as const,
  list: () => [...conversationKeys.all, "list"] as const,
  detail: (id: string) => [...conversationKeys.all, "detail", id] as const,
  messages: (convId: string, page?: number) =>
    [...conversationKeys.all, "messages", convId, page] as const,
  /**
   * Tiền tố của MỌI trang tin của hội thoại, dùng cho invalidate / setQueriesData. KHÔNG dùng `messages(convId)`
   * cho việc đó: phần tử cuối `undefined` được so khớp như một giá trị thật nên không khớp key đã có `page`.
   */
  messagesOf: (convId: string) => [...conversationKeys.all, "messages", convId] as const,
  unread: () => [...conversationKeys.all, "unread"] as const,
  search: (q: string) => [...conversationKeys.all, "search", q] as const,
};

export function useConversations(params?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: conversationKeys.list(),
    queryFn: () => conversationService.list(params),
  });
}

/**
 * Chi tiết một hội thoại. `staleTime: 0` vì chi tiết DM mang cờ `is_blocked`: bỏ chặn rồi mở lại DM trong vòng
 * 30 giây (staleTime mặc định) không được thấy cờ cũ mà khoá ô nhập oan.
 */
export function useConversation(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: conversationKeys.detail(id),
    queryFn: () => conversationService.getById(id),
    enabled: !!id && (options?.enabled ?? true),
    staleTime: 0,
  });
}

/**
 * `options.refetchInterval`: chat realtime tắt polling khi WebSocket đang mở và bật lại khi rớt
 * (xem `components/chat/conversation-chat.tsx`). Không truyền = không polling như trước.
 */
export function useMessages(
  convId: string,
  params?: { page?: number; limit?: number },
  options?: { refetchInterval?: number | false }
) {
  return useQuery({
    queryKey: conversationKeys.messages(convId, params?.page),
    queryFn: () => conversationService.getMessages(convId, params),
    enabled: !!convId,
    refetchInterval: options?.refetchInterval,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: conversationKeys.unread(),
    queryFn: () => conversationService.getUnreadCount(),
    refetchInterval: 30000,
  });
}

/**
 * `forbiddenMessage`: câu hiện khi backend từ chối 403 (chưa đủ quan hệ). Nơi gọi biết ngữ cảnh (vd. phụ huynh
 * nhắn giảng viên của con) nên nói đúng điều kiện thay vì danh sách quan hệ chung của backend.
 */
export function useCreateDirectConversation(options?: { forbiddenMessage?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => conversationService.createDirect(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.all });
    },
    onError: (error) => toast.error(createDirectErrorMessage(error, options?.forbiddenMessage)),
  });
}

/**
 * Backend chặn tạo hội thoại trực tiếp giữa 2 người chưa có quan hệ (học viên-giảng viên,
 * phụ huynh-con, admin): 403 + code CONVERSATION_NOT_ALLOWED + message tiếng Việt.
 * api-client biến mọi 403 thành ForbiddenError (giữ nguyên message backend; `code` chỉ có khi backend gửi kèm), nên
 * nhận diện theo lớp lỗi. Chỉ dùng message backend cho 403; lỗi khác giữ câu chung để không lộ
 * message tiếng Anh của tầng khác.
 */
export function createDirectErrorMessage(error: unknown, forbiddenMessage?: string): string {
  if (error instanceof ForbiddenError) {
    if (forbiddenMessage) return forbiddenMessage;
    if (error.message.trim()) return error.message;
  }
  return "Không thể tạo cuộc trò chuyện";
}

export function useSendMessage(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: SendMessageData) => conversationService.sendMessage(convId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) });
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
    },
    // 403 ERR_CONVERSATION_BLOCKED (DM bị chặn) có câu riêng từ getErrorMessage; lỗi khác giữ câu chung.
    // Lỗi do tệp đính kèm (hết hạn, đã gửi, quá 10 tệp...) có câu riêng ở chat-attachment.ts.
    onError: (error) =>
      toast.error(
        isChatAttachmentError(error) ? chatAttachmentErrorMessage(error) : getErrorMessage(error, "Không thể gửi tin nhắn")
      ),
  });
}

export function useEditMessage(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
      conversationService.editMessage(convId, messageId, content),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) });
    },
    onError: (error) => toast.error(getErrorMessage(error, "Không thể sửa tin nhắn")),
  });
}

export function useDeleteMessage(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => conversationService.deleteMessage(convId, messageId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) });
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
    },
    onError: (error) => toast.error(getErrorMessage(error, "Không thể xoá tin nhắn")),
  });
}

export function useMarkAsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (convId: string) => conversationService.markAsRead(convId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.unread() });
      // unread_count của từng hội thoại nằm trong danh sách: không làm mới thì quay lại danh sách vẫn thấy badge cũ.
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
    },
  });
}

export function useAddReaction(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      conversationService.addReaction(convId, messageId, emoji),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) });
    },
    // DM bị chặn: 403 ERR_CONVERSATION_BLOCKED -> câu cố định (contract §4).
    onError: (error) => toast.error(getErrorMessage(error, "Không thể thả cảm xúc")),
  });
}
