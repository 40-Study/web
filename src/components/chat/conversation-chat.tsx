"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Paperclip, Send, WifiOff } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/common/query-state";
import { CONVERSATION_BLOCKED_MESSAGE, isConversationBlockedError } from "@/lib/error-messages";
import { AuthError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  conversationKeys,
  useConversation,
  useMarkAsRead,
  useMessages,
  useSendMessage,
} from "@/hooks/queries/use-conversations";
import { useConversationSocket } from "@/hooks/use-conversation-socket";
import type { Conversation, Message } from "@/services/conversation.service";
import { useMarkConversationRead } from "@/app/(app)/messages/use-mark-conversation-read";
import { readDraft, writeDraft } from "@/lib/chat-draft";
import { MessageBubble, MessageDayDivider } from "./message-bubble";
import { ConversationChatMenu } from "./conversation-chat-menu";
import { MessageSearchPanel } from "./message-search-panel";
import { ComposerReplyPreview } from "./message-reply-quote";
import { useMessageBubbleActions } from "./use-message-bubble-actions";
import { useBufferedRealtimeMessages } from "./use-buffered-realtime-messages";
import { scrollToMessage } from "./scroll-to-message";
import { replyPreviewOf, type ReplyPreview } from "@/lib/chat-message-actions";
import { CHAT_ATTACHMENT_ACCEPT } from "@/lib/chat-attachment";
import { ComposerAttachments } from "./composer-attachments";
import { useChatAttachmentUploads } from "./use-chat-attachment-uploads";
import { dayDividerLabels } from "@/lib/message-day-divider";
import { Badge } from "@/components/ui/badge";
import {
  prependMessage,
  removeMessage,
  replaceMessage,
  type MessageListData,
} from "./message-cache";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

/** Số tin nạp mỗi lần (giữ nguyên như trang Tin nhắn cũ). */
const PAGE_PARAMS = { page: 1, limit: 100 } as const;
/** Chu kỳ tải lại khi WebSocket không mở — lưới an toàn để không lỡ tin. */
export const CHAT_FALLBACK_POLL_MS = 8_000;

interface ConversationChatProps {
  conversationId: string;
  currentUserId: string;
  className?: string;
  /**
   * DM 1-1: hỏi chi tiết hội thoại để biết ngay khi mở có đang bị chặn không (`is_blocked`) và khoá ô nhập,
   * thay vì chờ lần gửi đầu bị 403. Chat nhóm không truyền (chi tiết nhóm nặng và không có cờ này).
   */
  isDirect?: boolean;
}

/**
 * Khung chat của một hội thoại: danh sách tin + ô soạn. Dùng chung cho trang Tin nhắn và tab
 * "Trò chuyện" của nhóm. Tin mới về qua WebSocket; rớt kết nối thì tự tải lại định kỳ và hiện
 * trạng thái "Đang kết nối lại".
 */
export function ConversationChat(props: ConversationChatProps) {
  // `key` theo (user, hội thoại): đổi hội thoại hoặc tài khoản thì khung chat được dựng lại với state sạch, nên
  // nháp chỉ cần đọc từ storage MỘT LẦN lúc khởi tạo (không đọc storage / ghi ref trong lúc render).
  return <ConversationChatInner key={`${props.currentUserId}:${props.conversationId}`} {...props} />;
}

function ConversationChatInner({ conversationId, currentUserId, className, isDirect = false }: ConversationChatProps) {
  const qc = useQueryClient();
  // Bản nháp lưu theo (user, conversation_id) ở sessionStorage (lib/chat-draft.ts) để quay lại danh sách rồi mở lại
  // không mất chữ. State là bản hiển thị; ref phản chiếu giá trị mới nhất cho callback onError (chỉ ghi trong handler).
  const [messageInput, setMessageInputState] = useState(() => readDraft(currentUserId, conversationId));
  const messageInputRef = useRef(messageInput);
  const setMessageInput = (text: string) => {
    messageInputRef.current = text;
    setMessageInputState(text);
    writeDraft(currentUserId, conversationId, text);
  };
  // DM bị chặn: khoá ô nhập. Lịch sử vẫn đọc được. Hai nguồn, khoá khi MỘT trong hai đúng:
  //  - `sentBlockedId`: hội thoại có lần gửi vừa bị 403 ERR_CONVERSATION_BLOCKED (chặn xảy ra sau khi mở khung
  //    chat). Lưu ID thay vì boolean vì trang Tin nhắn dùng lại cùng một component khi chọn DM khác: khoá của DM
  //    này không được dính sang DM kia;
  //  - `is_blocked` của server khi mở (chi tiết DM): khoá ngay từ đầu, không cần gửi thử.
  // Không có nút "Thử lại" (A-13): bấm không làm hết chặn nên chỉ gây hiểu nhầm. Khoá tự mở khi hết chặn, qua hai đường:
  // sự kiện `conversation_blocked_changed` của WebSocket, hoặc (WebSocket rớt) tải lại cờ `is_blocked` định kỳ bên dưới.
  const [sentBlockedId, setSentBlockedId] = useState<string | null>(null);
  const { data: conversation, refetch: refetchConversation } = useConversation(conversationId, { enabled: isDirect });
  const blocked = sentBlockedId === conversationId || conversation?.is_blocked === true;
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { mutate: markAsRead } = useMarkAsRead();
  const sendMessage = useSendMessage(conversationId);
  const uploads = useChatAttachmentUploads();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  // Tin đang được trả lời (hiện ở ô soạn, gửi kèm `reply_to_id`) và ô tìm tin của khung chat.
  const [replyTo, setReplyTo] = useState<ReplyPreview | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const handleReply = useCallback((message: Message) => {
    setReplyTo(replyPreviewOf(message));
    composerRef.current?.focus();
  }, []);

  const messagesKey = conversationKeys.messages(conversationId, PAGE_PARAMS.page);

  const messageActions = useMessageBubbleActions({
    conversationId,
    currentUserId,
    readOnly: blocked,
    onReply: handleReply,
  });

  const { apply: applyRealtimeMessage, flush: flushRealtimeMessages, hasPending } = useBufferedRealtimeMessages(messagesKey);

  const { status } = useConversationSocket(conversationId, {
    onMessage: (message) => {
      // Tin về lúc lịch sử còn đang tải được giữ lại và gộp theo id khi lịch sử về (useBufferedRealtimeMessages).
      applyRealtimeMessage(message);
      qc.invalidateQueries({ queryKey: conversationKeys.list() });
      // Đang mở khung chat thì tin của người khác coi như đã đọc.
      if (message.sender_id !== currentUserId) markAsRead(conversationId);
    },
    // Người khác thả/gỡ cảm xúc: payload không đủ để dựng lại danh sách cảm xúc nên tải lại các trang tin.
    onReaction: () => {
      void qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(conversationId) });
    },
    onEdited: (message) => qc.setQueryData<MessageListData>(messagesKey, (data) => replaceMessage(data, message)),
    onDeleted: ({ message_id }) =>
      qc.setQueryData<MessageListData>(messagesKey, (data) => removeMessage(data, message_id)),
    // Chặn/bỏ chặn realtime: khoá hoặc mở ô nhập NGAY, không cần gửi thử. Sự kiện đi theo kênh người dùng nên có
    // thể thuộc DM khác DM đang mở: bỏ qua. Payload không nói ai chặn ai nên UI cũng không suy ra.
    onBlockedChanged: ({ conversation_id, is_blocked }) => {
      if (conversation_id !== conversationId) return;
      // Cờ của server đi vào cache (nguồn thứ hai của `blocked`) và khoá cục bộ theo đúng giá trị mới: bỏ chặn
      // phải xoá cả khoá do lần gửi 403 trước đó, nếu không ô nhập vẫn khoá sau khi hết chặn.
      qc.setQueryData<Conversation>(conversationKeys.detail(conversationId), (c) => (c ? { ...c, is_blocked } : c));
      setSentBlockedId(is_blocked ? conversationId : null);
    },
    // Nạp bù tin đã lỡ trong lúc mất kết nối.
    onReconnected: () => {
      qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(conversationId) });
      // Event chặn/bỏ chặn xảy ra lúc rớt kết nối đã mất (server không phát lại): nạp lại cờ is_blocked (contract).
      qc.invalidateQueries({ queryKey: conversationKeys.detail(conversationId) });
    },
  });

  const isLive = status === "open";

  // WebSocket không mở thì sự kiện bỏ chặn không tới được: tự hỏi lại server định kỳ để ô nhập không kẹt khoá.
  useEffect(() => {
    if (!blocked || !isDirect || isLive) return;
    const timer = setInterval(() => {
      void refetchConversation().then((result) => {
        if (result.data && result.data.is_blocked !== true) setSentBlockedId(null);
      });
    }, CHAT_FALLBACK_POLL_MS);
    return () => clearInterval(timer);
  }, [blocked, isDirect, isLive, refetchConversation]);
  const {
    data: msgData,
    isLoading,
    isError,
    error,
    refetch,
  } = useMessages(conversationId, PAGE_PARAMS, { refetchInterval: isLive ? false : CHAT_FALLBACK_POLL_MS });

  const messages = useMemo(() => msgData?.messages ?? [], [msgData?.messages]);

  // Lịch sử vừa về: gộp các tin WebSocket đã tới trước đó.
  useEffect(() => {
    if (msgData && hasPending) flushRealtimeMessages();
  }, [msgData, hasPending, flushRealtimeMessages]);

  // React Query v5 vẫn bật `isError` khi refetch nền lỗi trong lúc `data` cũ còn cache: chỉ hiện màn
  // lỗi khi không còn gì để hiển thị (Phase 0 review #5). 401 là nhịp đăng xuất — bỏ qua (MEDIUM #10),
  // giữ spinner để RoleGuard điều hướng thay vì nháy "khung chat trống" (L-2).
  const isAuth = error instanceof AuthError;
  const showError = isError && messages.length === 0 && !isAuth;
  const showBanner = isError && messages.length > 0 && !isAuth;
  const awaitingAuth = isError && messages.length === 0 && isAuth;

  useEffect(() => {
    // `block: "nearest"`: mặc định ("start") còn kéo cả trang xuống khi khung chat chiếm gần hết màn
    // hình điện thoại, làm tiêu đề hội thoại và nút quay lại trôi dưới header cố định.
    messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  useMarkConversationRead(conversationId, markAsRead);

  // Gửi được khi có chữ hoặc ít nhất một tệp đã tải xong, không còn tệp đang tải dở (tránh gửi thiếu tệp) và không có
  // lần gửi nào đang chờ (Enter hai lần nhanh không gửi trùng cùng upload_id).
  const canSend =
    !blocked &&
    !sendMessage.isPending &&
    !uploads.isUploading &&
    (!!messageInput.trim() || uploads.uploadIds.length > 0);

  const handleSend = () => {
    if (!canSend) return;
    const content = messageInput.trim();
    const attachments = uploads.uploadIds;
    const replying = replyTo;
    sendMessage.mutate(
      {
        content: content || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        reply_to_id: replying?.messageId,
      },
      {
        // Chèn ngay tin vừa gửi (server trả về nguyên tin) vào cache thay vì chờ lượt tải lại: hội thoại MỚI chưa có
        // tin nào, trong lúc chờ khung chat nháy "Chưa có tin nhắn nào" ~2 giây dù tin đã gửi xong. Tin về lại qua
        // WebSocket hay lượt tải lại sau đó được `prependMessage` khử trùng theo id.
        onSuccess: (sent) => {
          // Chỉ gỡ các tệp đã gắn vào tin; tệp chọn thêm trong lúc chờ gửi vẫn ở lại. Gửi lỗi thì giữ nguyên để gửi lại.
          uploads.removeSent(attachments);
          if (!sent?.id) return;
          qc.setQueryData<MessageListData>(messagesKey, (data) => prependMessage(data, sent));
        },
        onError: (error) => {
          if (isConversationBlockedError(error)) setSentBlockedId(conversationId);
          // Trả lại bản nháp để người dùng không mất chữ vừa gõ — trừ khi họ đã gõ chữ mới trong lúc chờ.
          // (Callback của mutate không chạy sau khi unmount nên không cần xử lý trường hợp đã đổi hội thoại.)
          if (!messageInputRef.current) setMessageInput(content);
          // Cùng lý do với bản nháp: gửi lỗi thì giữ lại tin đang trả lời, trừ khi họ đã chọn trả lời tin khác.
          setReplyTo((current) => current ?? replying);
        },
      }
    );
    // Xoá nháp ngay khi gửi (không chờ phản hồi): chờ thì nháp cũ còn trong storage nếu khung chat unmount giữa chừng
    // và lần mở sau sẽ hiện lại tin đã gửi. Gửi lỗi thì onError ở trên trả lại. (Chuỗi rỗng = xoá khỏi storage.)
    setMessageInput("");
    setReplyTo(null);
  };

  const handleSearchSelect = (messageId: string) => {
    if (!scrollToMessage(messageId)) toast.info("Tin nhắn này cũ hơn các tin đang hiển thị nên chưa cuộn tới được.");
  };

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <ConversationChatMenu conversationId={conversationId} isDirect={isDirect} onSearch={() => setSearchOpen(true)} />
      {searchOpen && (
        <MessageSearchPanel
          conversationId={conversationId}
          onSelect={handleSearchSelect}
          onClose={() => setSearchOpen(false)}
        />
      )}
      {status === "reconnecting" && (
        <div
          role="status"
          className="flex items-center gap-2 border-b bg-amber-50 px-4 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Đang kết nối lại… tin nhắn vẫn được cập nhật định kỳ.
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading || awaitingAuth ? (
          <SectionSkeleton kind="list" count={4} label="Đang tải tin nhắn" />
        ) : showError ? (
          // Lỗi tải tin nhắn không được hiển thị như khung chat trống (Phase 0).
          <QueryState isError error={error} onRetry={() => refetch()} className="border-none bg-transparent py-6">
            {null}
          </QueryState>
        ) : (
          <>
            {showBanner && (
              // L-5: role="alert" đặt trên thẻ bao ngoài, không đặt lên <button> (sẽ mất role button).
              <Badge
                role="alert"
                className="mb-3 block w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-normal text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                <Button variant="ghost" onClick={() => refetch()} className="h-auto w-full justify-start whitespace-normal p-0 text-left text-xs font-normal text-inherit hover:bg-transparent hover:text-inherit">
                  Không làm mới được tin nhắn — bấm để thử lại.
                </Button>
              </Badge>
            )}
            {messages.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên.
              </p>
            )}
            {(() => {
              const ordered = [...messages].reverse();
              const dividers = dayDividerLabels(ordered.map((m) => m.created_at));
              return ordered.map((msg, i) => (
                <Fragment key={msg.id}>
                  {dividers[i] && <MessageDayDivider label={dividers[i]} />}
                  <MessageBubble
                    message={msg}
                    isOwn={msg.sender_id === currentUserId}
                    onAttachmentExpired={() => qc.invalidateQueries({ queryKey: conversationKeys.messagesOf(conversationId) })}
                    actions={messageActions}
                  />
                </Fragment>
              ));
            })()}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {blocked && (
        <div
          role="alert"
          className="space-y-0.5 border-t bg-muted/50 px-4 py-2 text-sm text-muted-foreground"
        >
          {/* Câu cố định (không suy ra ai chặn ai) + giải thích rõ lý do và khi nào gửi lại được. */}
          <p className="font-medium text-foreground">{CONVERSATION_BLOCKED_MESSAGE}</p>
          <p className="text-xs">Cuộc trò chuyện này đang bị chặn. Ô nhập sẽ tự mở lại khi không còn bị chặn.</p>
        </div>
      )}
      {replyTo && <ComposerReplyPreview preview={replyTo} onCancel={() => setReplyTo(null)} />}
      <ComposerAttachments items={uploads.items} onRemove={uploads.remove} />
      {/* Chừa chỗ bên phải cho nút nổi trợ lý AI (fixed, góc dưới phải, 48px) để nó không che nút Gửi. */}
      <div className={cn("flex gap-2 py-3 pl-3 pr-[4.75rem] lg:pr-[5.5rem]", uploads.items.length === 0 && !replyTo && "border-t")}>
        {/* eslint-disable-next-line react/forbid-elements -- ô chọn tệp ẩn, được nút Đính kèm (Button) kích hoạt */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={CHAT_ATTACHMENT_ACCEPT}
          className="hidden"
          data-testid="chat-attachment-input"
          onChange={(e) => {
            if (e.target.files) uploads.add(e.target.files);
            // Cho phép chọn lại đúng tệp vừa gỡ.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => fileInputRef.current?.click()}
          disabled={blocked}
          aria-label="Đính kèm tệp"
          title="Đính kèm ảnh hoặc tệp (tối đa 4 MB mỗi tệp)"
        >
          <Paperclip className="h-4 w-4" />
        </Button>
        <Input
          ref={composerRef}
          placeholder={blocked ? "Không thể gửi tin nhắn" : "Nhập tin nhắn..."}
          disabled={blocked}
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
          onKeyDown={(e) => {
            // Bộ gõ (IME, vd gõ tiếng Việt trên macOS) đang ghép chữ thì Enter là chốt chữ, không phải gửi.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter" && !e.shiftKey) handleSend();
          }}
          className="flex-1"
          aria-label="Nhập tin nhắn"
        />
        <Button
          size="icon"
          onClick={handleSend}
          disabled={!canSend}
          aria-label="Gửi tin nhắn"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
