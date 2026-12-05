import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { conversationKeys, useAddReaction, useDeleteMessage, useEditMessage } from "@/hooks/queries/use-conversations";
import { usePinMessage, useRemoveReaction } from "@/hooks/queries/use-conversation-actions";
import { removeMessage, replaceMessage, type MessageListData } from "./message-cache";
import { scrollToMessage } from "./scroll-to-message";
import type { MessageBubbleActions } from "./message-bubble";
import type { Message } from "@/services/conversation.service";

/**
 * Gom các mutation sửa / xoá / cảm xúc / ghim thành bộ callback cho `MessageBubble`. Sửa và xoá cập nhật cache
 * ngay bằng bản server trả về (mọi trang tin của hội thoại) để giao diện đổi tức thì, không chờ lượt tải lại.
 */
export function useMessageBubbleActions({
  conversationId,
  currentUserId,
  readOnly,
  onReply,
}: {
  conversationId: string;
  currentUserId: string;
  readOnly: boolean;
  onReply: (message: Message) => void;
}): MessageBubbleActions {
  const qc = useQueryClient();
  const editMessage = useEditMessage(conversationId);
  const deleteMessage = useDeleteMessage(conversationId);
  const addReaction = useAddReaction(conversationId);
  const removeReaction = useRemoveReaction(conversationId);
  const pinMessage = usePinMessage(conversationId);
  const { mutate: edit, isPending: isSavingEdit } = editMessage;
  const { mutate: del } = deleteMessage;
  const { mutate: react } = addReaction;
  const { mutate: unreact } = removeReaction;
  const { mutate: pin } = pinMessage;

  return useMemo<MessageBubbleActions>(
    () => ({
      currentUserId,
      readOnly,
      isSavingEdit,
      onReply,
      onEdit: (message, content, done) =>
        edit(
          { messageId: message.id, content },
          {
            onSuccess: (updated) => {
              if (updated?.id) {
                qc.setQueriesData<MessageListData>({ queryKey: conversationKeys.messagesOf(conversationId) }, (data) =>
                  replaceMessage(data, updated)
                );
              }
              done();
            },
          }
        ),
      onDelete: (message) =>
        del(message.id, {
          onSuccess: () =>
            qc.setQueriesData<MessageListData>({ queryKey: conversationKeys.messagesOf(conversationId) }, (data) =>
              removeMessage(data, message.id)
            ),
        }),
      onTogglePin: (message) => pin({ messageId: message.id, pinned: !message.is_pinned }),
      onToggleReaction: (message, emoji, reacted) =>
        (reacted ? unreact : react)({ messageId: message.id, emoji }),
      onJumpToMessage: (messageId) => {
        if (!scrollToMessage(messageId)) toast.info("Tin nhắn gốc cũ hơn các tin đang hiển thị.");
      },
    }),
    [conversationId, currentUserId, readOnly, isSavingEdit, onReply, edit, del, react, unreact, pin, qc]
  );
}
