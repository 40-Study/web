"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  MessageSquare,
  Search,
  Loader2,
  Plus,
  Check,
  CheckCheck,
  Pin,
  MoreVertical,
  Smile,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useConversations } from "@/hooks/queries/use-conversations";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { QueryState } from "@/components/common/query-state";
import { AuthError } from "@/lib/errors";
import type { Conversation } from "@/services/conversation.service";
import { ConversationChat } from "@/components/chat/conversation-chat";
import {
  conversationDisplayName,
  conversationMatchesQuery,
  conversationSubtitle,
  directOtherUserId,
} from "@/lib/conversation-display";
import {
  BASE_TEACHER_CONTACTS_PARAMS,
  useTeacherMessagingContacts,
} from "@/hooks/queries/use-teacher-messaging-contacts";
import { NewConversationDialog } from "./new-conversation-dialog";
import { conversationPreviewText, conversationTimeLabel } from "./conversation-preview";
import { buildRoleLabelMap } from "./teacher-contact-groups";

/** Query `?conversation=<id>` — nút "Nhắn giảng viên" ở trang chi tiết con mở thẳng hội thoại vừa tạo. */
const CONVERSATION_PARAM = "conversation";

function ConversationItem({
  conversation,
  isSelected,
  onClick,
  currentUserId,
  roleLabel,
}: {
  conversation: Conversation;
  isSelected: boolean;
  onClick: () => void;
  currentUserId: string;
  /** Chỉ hộp thư giáo viên: "Học viên · 10A1" / "Phụ huynh của An". */
  roleLabel?: string;
}) {
  const otherParticipant = conversation.participants?.find(
    (p) => p.user_id !== currentUserId
  );
  const displayName = conversationDisplayName(conversation, currentUserId);
  // S5-13: "người kia" của nhóm chỉ là thành viên đầu tiên tìm thấy; chấm trực tuyến và ảnh của họ không phải của nhóm.
  const isDirect = conversation.type === "DIRECT";
  const isOnline = isDirect && (otherParticipant?.is_online ?? false);
  const timeLabel = conversationTimeLabel(conversation.last_message_at);

  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className={cn(
        "h-auto w-full justify-start gap-3 whitespace-normal p-3 text-left font-normal",
        isSelected ? "bg-primary/10 hover:bg-primary/10" : "hover:bg-muted/50"
      )}
    >
      <div className="relative">
        <Avatar
          src={isDirect ? (otherParticipant?.avatar_url ?? undefined) : undefined}
          fallback={displayName}
          size="md"
          status={isOnline ? "online" : undefined}
        />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm truncate">{displayName}</span>
          {timeLabel && <span className="text-xs text-muted-foreground shrink-0">{timeLabel}</span>}
        </div>
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1">
            {/* Nhãn vai trò xuống dòng riêng và được bẻ dòng: người vừa là học viên vừa là phụ huynh có nhãn dài, cắt một dòng sẽ mất vai thứ hai. */}
            {roleLabel && (
              <p className="break-words text-xs font-medium text-foreground/80" title={roleLabel}>
                {roleLabel}
              </p>
            )}
            <p className="truncate text-xs text-muted-foreground">{conversationPreviewText(conversation)}</p>
          </div>
          {conversation.unread_count > 0 && (
            <Badge className="ml-1 h-5 min-w-[20px] px-1.5 text-[10px] bg-primary text-primary-foreground">
              {conversation.unread_count}
            </Badge>
          )}
        </div>
      </div>
    </Button>
  );
}

/** Khung chứa danh sách + hội thoại: thẻ bo góc trong trang thường, hoặc mặt phẳng sát mép ở không gian làm việc của giảng viên. */
function MessagesSurface({ workspace, children }: { workspace: boolean; children: React.ReactNode }) {
  if (workspace) return <div className="flex min-h-0 flex-1 overflow-hidden bg-card">{children}</div>;
  return <Card className="flex min-h-0 flex-1 overflow-hidden">{children}</Card>;
}

function MessagesContent() {
  const { user, activeRole } = useAuthStore();
  const role = normalizeRole(activeRole);
  // E2: phụ huynh cũng có nút "Tin nhắn mới" (giáo viên các khoá của con).
  const newConvAudience =
    role === "STUDENT" ? "student" : role === "PARENT" ? "parent" : role === "TEACHER" ? "teacher" : null;
  const isTeacher = role === "TEACHER";
  // Giảng viên: không gian làm việc tràn khung (danh sách + hội thoại sát mép, cao hết vùng nội dung) như AI Studio; học viên và phụ huynh giữ thẻ trong khung trang.
  const workspace = isTeacher;
  // Màn hiển thị theo `?conversation=`: lần render đầu lấy luôn từ query (đọc trong effect thì lần vẽ đầu còn là danh
  // sách rồi mới nhảy sang khung chat, nháy trên điện thoại). Phải đọc qua useSearchParams chứ không phải
  // `window.location`: khi điều hướng phía client (router.push từ nút "Nhắn giảng viên"/"Nhắn tin") trang được render
  // TRƯỚC khi URL của trình duyệt đổi, nên `window.location.search` lúc đó còn là URL cũ và khung chat không mở.
  const searchParams = useSearchParams();
  const router = useRouter();
  const conversationParam = searchParams.get(CONVERSATION_PARAM);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(conversationParam);
  // Query đổi sau khi trang đã mount (vd đang ở /messages rồi bấm nhắn một người khác) thì mở hội thoại mới.
  // Chỉ phản ứng khi query CÓ giá trị: bỏ param ở handleBackToList không được kéo người dùng về lại khung chat.
  useEffect(() => {
    if (conversationParam) setSelectedConvId(conversationParam);
  }, [conversationParam]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isNewConvOpen, setIsNewConvOpen] = useState(false);

  const {
    data: convData,
    isLoading: convLoading,
    isError: convError,
    error: convErr,
    refetch: refetchConversations,
  } = useConversations();
  const conversations = useMemo(() => convData?.conversations ?? [], [convData?.conversations]);
  const visibleConversations = useMemo(
    () => conversations.filter((c) => conversationMatchesQuery(c, searchQuery)),
    [conversations, searchQuery],
  );
  const currentUserId = user?.id ?? "";
  // Nhãn vai trò chỉ lấy từ danh bạ đã cache và chỉ gọi khi vai đang dùng là TEACHER (vai khác nhận 403).
  const teacherContacts = useTeacherMessagingContacts(BASE_TEACHER_CONTACTS_PARAMS, isTeacher);
  const roleLabels = useMemo(
    // Query tắt vẫn trả dữ liệu cache cũ (đổi vai không xoá cache): chỉ dựng nhãn khi vai đang dùng là TEACHER.
    () => buildRoleLabelMap(isTeacher ? (teacherContacts.data?.contacts ?? []) : []),
    [isTeacher, teacherContacts.data?.contacts]
  );

  // MEDIUM (Phase 0 review #5): React Query v5 vẫn bật `isError` khi refetch nền
  // thất bại trong khi `data` cũ còn trong cache — chỉ hiện màn lỗi khi không còn gì để hiển thị.
  // MEDIUM #10: 401 (AuthError) là nhịp đăng xuất — bỏ qua để không nháy khung đỏ.
  // (Phần lỗi/tải của tin nhắn nằm trong components/chat/conversation-chat.tsx.)
  const showConvError = convError && conversations.length === 0 && !(convErr instanceof AuthError);
  const showConvBanner = convError && conversations.length > 0 && !(convErr instanceof AuthError);

  // L-2: 401 khi chưa có cache. Nhánh lỗi bị loại ở trên nên trước đây hộp thư rơi
  // xuống "Chưa có cuộc trò chuyện" / khung chat trống trong nhịp chờ điều hướng —
  // đọc thành "không có ai nhắn" thay vì "phiên đã hết hạn". Giữ spinner, để
  // RoleGuard/redirect xử lý điều hướng.
  const awaitingConvAuth = convError && conversations.length === 0 && convErr instanceof AuthError;

  const selectedConv = conversations.find((c) => c.id === selectedConvId);
  const headerName = conversationDisplayName(selectedConv, currentUserId);
  const roleLabelFor = (conv: Conversation | undefined) => {
    const otherId = directOtherUserId(conv, currentUserId);
    return otherId ? roleLabels.get(otherId) : undefined;
  };
  const headerSubtitle = conversationSubtitle(selectedConv, { roleLabel: roleLabelFor(selectedConv) });

  // Quay lại danh sách (điện thoại). Bỏ luôn `?conversation=` khỏi URL: nếu để lại, tải lại trang hay
  // đóng/mở tab sẽ đọc lại tham số ở effect trên và đẩy người dùng vào đúng khung chat vừa rời.
  const handleBackToList = () => {
    setSelectedConvId(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has(CONVERSATION_PARAM)) {
      url.searchParams.delete(CONVERSATION_PARAM);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  };

  return (
    <div
      data-testid="messages-page"
      className={workspace ? "flex h-app-main flex-col" : "container mx-auto flex h-app-main max-w-6xl flex-col px-4 py-6"}
    >
      <div className={cn("flex shrink-0 items-center justify-between", workspace ? "h-14 border-b bg-card px-4" : "mb-4")}>
        <h1 className={cn("flex items-center gap-2 font-bold", workspace ? "text-lg" : "text-2xl")}>
          <MessageSquare className={cn("text-primary", workspace ? "h-5 w-5" : "h-7 w-7")} />
          Tin nhắn
        </h1>
        {/* Nút "+ Tin nhắn mới" — học sinh, phụ huynh và giáo viên (xem new-conversation-dialog.tsx). */}
        {newConvAudience && (
          <Button size="sm" onClick={() => setIsNewConvOpen(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            Tin nhắn mới
          </Button>
        )}
      </div>

      {newConvAudience && (
        <NewConversationDialog
          audience={newConvAudience}
          currentUserId={currentUserId}
          open={isNewConvOpen}
          onOpenChange={setIsNewConvOpen}
          onCreated={(id) => {
            setSelectedConvId(id);
            // Đưa hội thoại lên URL để tải lại trang vẫn giữ đúng khung chat (giống các nút nhắn ở trang khác).
            router.replace(`/messages?${CONVERSATION_PARAM}=${encodeURIComponent(id)}`);
          }}
        />
      )}

      {/* Chiều cao do khung ứng dụng quyết định (--app-main-h, đã trừ header và thanh tab dưới); Card chỉ lấp phần còn lại. */}
      <MessagesSurface workspace={workspace}>
        {/*
          Bố cục theo màn hình: dưới md chỉ hiện MỘT trong hai khung (chưa chọn => danh sách, đã chọn
          => khung chat) vì cạnh nhau ở 390px khung chat bị bóp còn ~70px. Từ md trở lên luôn hai cột.
          Dùng `hidden` + `md:flex` thay vì render có điều kiện để ConversationChat không bị mount/unmount
          khi đổi kích thước cửa sổ.
        */}
        {/* Conversation list */}
        <div
          data-testid="conversation-list-panel"
          className={cn(
            "w-full md:w-80 xl:w-96 border-r flex-col shrink-0",
            selectedConvId ? "hidden md:flex" : "flex"
          )}
        >
          <div className="p-3 border-b">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Tìm cuộc trò chuyện..."
                aria-label="Tìm cuộc trò chuyện"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {convLoading || awaitingConvAuth ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : showConvError ? (
              // Phase 0: trước đây lỗi API rơi vào nhánh "Chưa có cuộc trò chuyện",
              // khiến người dùng tưởng hộp thư rỗng thay vì lỗi tải.
              <QueryState
                isError
                error={convErr}
                onRetry={() => refetchConversations()}
                className="border-none bg-transparent py-6"
              >
                {null}
              </QueryState>
            ) : conversations.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">
                Chưa có cuộc trò chuyện
              </p>
            ) : (
              <>
                {showConvBanner && (
                  /*
                    L-5: `role="alert"` phải nằm trên thẻ BAO NGOÀI, không đặt
                    thẳng lên `<button>` — đặt lên nút sẽ thay thế role ngầm định
                    `button` và trình đọc màn hình không còn đọc nó là nút bấm
                    (cart làm đúng như vậy).
                  */
                  <Badge
                    role="alert"
                    className="mb-1 block w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-normal text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  >
                    <Button
                      variant="ghost"
                      onClick={() => refetchConversations()}
                      className="h-auto w-full justify-start whitespace-normal p-0 text-left text-xs font-normal text-inherit hover:bg-transparent"
                    >
                      Không làm mới được danh sách — bấm để thử lại.
                    </Button>
                  </Badge>
                )}
                {visibleConversations.map((conv) => (
                  <ConversationItem
                    key={conv.id}
                    conversation={conv}
                    isSelected={conv.id === selectedConvId}
                    onClick={() => setSelectedConvId(conv.id)}
                    currentUserId={currentUserId}
                    roleLabel={roleLabelFor(conv)}
                  />
                ))}
                {/* Q5-T04: gõ từ khoá không khớp cuộc trò chuyện nào từng ra danh sách trắng. */}
                {conversations.length > 0 && visibleConversations.length === 0 && (
                  <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">
                    Không tìm thấy cuộc trò chuyện
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Chat area */}
        <div
          data-testid="conversation-chat-panel"
          className={cn("flex-1 min-w-0 flex-col", selectedConvId ? "flex" : "hidden md:flex")}
        >
          {!selectedConvId ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>Chọn một cuộc trò chuyện để bắt đầu</p>
              </div>
            </div>
          ) : (
            <>
              {/* Chat header */}
              <div className="h-14 border-b flex items-center px-4 gap-3">
                {/* Chỉ có ở điện thoại: từ md danh sách luôn hiện bên trái nên không cần nút này. */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden -ml-2 shrink-0"
                  aria-label="Quay lại danh sách hội thoại"
                  onClick={handleBackToList}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <Avatar
                  fallback={headerName}
                  size="sm"
                />
                <div>
                  <p className="font-medium text-sm">{headerName}</p>
                  {headerSubtitle && (
                    <p className="text-xs text-muted-foreground">{headerSubtitle}</p>
                  )}
                </div>
              </div>

              <ConversationChat
                conversationId={selectedConvId}
                currentUserId={currentUserId}
                isDirect={selectedConv?.type === "DIRECT"}
              />
            </>
          )}
        </div>
      </MessagesSurface>
    </div>
  );
}

/**
 * useSearchParams cần Suspense để build tĩnh không báo lỗi. QA-A-06: fallback từng là `null` nên lúc chờ chỉ có
 * khoảng trắng; nay giữ tiêu đề + spinner trong khung trang.
 */
function MessagesFallback() {
  const { activeRole } = useAuthStore();
  const workspace = normalizeRole(activeRole) === "TEACHER";
  return (
    <div
      className={workspace ? "flex h-app-main flex-col" : "container mx-auto flex h-app-main max-w-6xl flex-col px-4 py-6"}
      role="status"
      aria-label="Đang tải tin nhắn"
    >
      <h1 className={cn("flex shrink-0 items-center gap-2 font-bold", workspace ? "h-14 border-b bg-card px-4 text-lg" : "mb-4 text-2xl")}>
        <MessageSquare className={cn("text-primary", workspace ? "h-5 w-5" : "h-7 w-7")} />
        Tin nhắn
      </h1>
      <MessagesSurface workspace={workspace}>
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </MessagesSurface>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<MessagesFallback />}>
      <MessagesContent />
    </Suspense>
  );
}
