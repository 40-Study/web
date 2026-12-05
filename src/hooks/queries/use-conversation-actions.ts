/**
 * Hook thao tác trên tin nhắn / hội thoại mà `use-conversations.ts` chưa có: gỡ cảm xúc, ghim tin, ghim và tắt
 * thông báo hội thoại, tìm tin. Sửa / xoá / thả cảm xúc dùng lại `useEditMessage`, `useDeleteMessage`,
 * `useAddReaction` ở file đó. Mọi thao tác làm mới cache ngay khi xong để giao diện đổi không cần tải lại trang.
 * Cảm xúc của người khác về qua WebSocket (`message_reaction`, xử lý ở khung chat); ghim tin chưa có sự kiện
 * realtime nên người khác thấy ở lượt tải lại sau.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { conversationService } from "@/services/conversation.service";
import { conversationKeys } from "./use-conversations";

export function useRemoveReaction(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, emoji }: { messageId: string; emoji: string }) =>
      conversationService.removeReaction(convId, messageId, emoji),
    onSuccess: () => qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) }),
    onError: (error) => toast.error(getErrorMessage(error, "Không thể gỡ cảm xúc")),
  });
}

/** `pinned` là trạng thái MUỐN đặt: true = ghim, false = bỏ ghim. */
export function usePinMessage(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, pinned }: { messageId: string; pinned: boolean }) =>
      pinned
        ? conversationService.pinMessage(convId, messageId)
        : conversationService.unpinMessage(convId, messageId),
    onSuccess: (_, { pinned }) => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(convId) });
      toast.success(pinned ? "Đã ghim tin nhắn" : "Đã bỏ ghim tin nhắn");
    },
    onError: (error, { pinned }) =>
      toast.error(getErrorMessage(error, pinned ? "Không thể ghim tin nhắn" : "Không thể bỏ ghim tin nhắn")),
  });
}

/** `pinned` là trạng thái MUỐN đặt cho hội thoại. Danh sách hội thoại cũng đổi (thứ tự, biểu tượng ghim). */
export function usePinConversation(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pinned: boolean) =>
      pinned ? conversationService.pin(convId) : conversationService.unpin(convId),
    onSuccess: (_, pinned) => {
      qc.invalidateQueries({ queryKey: conversationKeys.detail(convId) });
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
      toast.success(pinned ? "Đã ghim cuộc trò chuyện" : "Đã bỏ ghim cuộc trò chuyện");
    },
    onError: (error, pinned) =>
      toast.error(
        getErrorMessage(error, pinned ? "Không thể ghim cuộc trò chuyện" : "Không thể bỏ ghim cuộc trò chuyện")
      ),
  });
}

/** `muted` là trạng thái MUỐN đặt: true = tắt thông báo, false = bật lại. */
export function useMuteConversation(convId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (muted: boolean) =>
      muted ? conversationService.mute(convId) : conversationService.unmute(convId),
    onSuccess: (_, muted) => {
      qc.invalidateQueries({ queryKey: conversationKeys.detail(convId) });
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
      toast.success(muted ? "Đã tắt thông báo cuộc trò chuyện" : "Đã bật thông báo cuộc trò chuyện");
    },
    onError: (error, muted) =>
      toast.error(getErrorMessage(error, muted ? "Không thể tắt thông báo" : "Không thể bật thông báo")),
  });
}

/** Tìm tin trong MỘT hội thoại. `q` rỗng thì không gọi (backend trả 400 khi thiếu từ khoá). */
export function useSearchMessages(convId: string, q: string) {
  const keyword = q.trim();
  return useQuery({
    queryKey: [...conversationKeys.search(keyword), convId] as const,
    queryFn: () => conversationService.searchMessages({ q: keyword, conversation_id: convId, limit: 30 }),
    enabled: !!convId && keyword.length > 0,
    placeholderData: keepPreviousData,
  });
}
